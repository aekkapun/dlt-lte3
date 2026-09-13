import type { RowDataPacket } from 'mysql2/promise'
import type { AuthUser } from '#shared/types'
import type { SsoProfile } from '../utils/sso-auth'

/**
 * บริการยืนยันตัวตน — ย้ายมาจาก Yii2 `models/AuthService.php` + `modules/api`
 *
 * **Nuxt เรียก SSO เองโดยตรง** ไม่ต้องผ่าน Yii2 อีกต่อไป
 * ลำดับการทำงานเหมือนระบบเดิม:
 *   1. อ่าน `config.A001` — ถ้าเป็น `'N'` ตรวจรหัสผ่านจาก `password_hash` ในเครื่อง
 *   2. มิฉะนั้นส่ง `{ username, password }` ไปที่ URL ใน `config.A002`
 *   3. SSO ตอบ `status = 1` → upsert ตาราง `user` โดยใช้ `data.id` เป็น `username`
 *
 * ═══ ความต่างจากระบบเดิม (แก้ Phase 0 SEC-8) ═══
 *
 * | ข้อ | ระบบเดิม | ที่นี่ | เหตุผล |
 * |---|---|---|---|
 * | 3 | บังคับ `status = 10` ทุกครั้งที่ login | **บัญชีที่ถูกปิดจะ login ไม่ได้** | ทำให้การปิดบัญชีในหน้าจัดการผู้ใช้มีผลจริง |
 * | 2 | เขียน `accessToken` ของ SSO ลง `password_reset_token` | ไม่เขียน | ไม่มีโค้ดใดอ่านค่านี้ การเก็บ token ของระบบอื่นเป็นความเสี่ยงโดยไม่มีประโยชน์ |
 * | 4 | ไม่ตรวจผล `$user->save()` → ตอบว่ารหัสผ่านผิด | ตรวจข้อมูลก่อนบันทึก และแจ้งว่าข้อมูลบุคลากรไม่ครบ | ผู้ใช้และผู้ดูแลได้ข้อความที่ตรงกับปัญหา |
 * | — | ส่งรหัสผ่านไปที่ URL ใดก็ได้ใน A002 | ต้องเป็น https และโดเมน `dlt.go.th` | ป้องกันการแก้ config เพื่อดักรหัสผ่าน |
 *
 * ข้อ 1 (re-hash รหัสผ่านทุกครั้ง) **คงไว้** เพราะเป็นสิ่งที่ทำให้โหมด `A001 = 'N'`
 * ใช้งานได้เมื่อ SSO ล่ม — ผู้ใช้จะ login ด้วยรหัสผ่านล่าสุดที่เคยผ่าน SSO ได้
 */

export type AuthOutcome =
  | { ok: true; user: AuthUser; method: 'sso' | 'local' }
  | { ok: false; reason: 'invalid_credentials' | 'account_disabled' }
  | { ok: false; reason: 'invalid_profile'; fields: string[] }

interface ConfigValueRow extends RowDataPacket {
  value: string | null
}

interface UserAuthRow extends RowDataPacket {
  id: number
  username: string
  password_hash: string | null
  role: number
  status: number
  title: string | null
  name: string | null
  surname: string | null
  offLocCode: string | null
  offLocDesc: string | null
}

const USER_AUTH_COLUMNS =
  '`id`, `username`, `password_hash`, `role`, `status`, `title`, `name`, `surname`, `offLocCode`, `offLocDesc`'

async function readConfigValue(code: string): Promise<string | null> {
  const rows = await query<ConfigValueRow>(
    'SELECT `value` FROM `config` WHERE `code` = ? LIMIT 1',
    [code],
  )

  return rows.length === 0 ? null : (rows[0]!.value ?? '')
}

async function findUserByUsername(username: string): Promise<UserAuthRow | null> {
  const rows = await query<UserAuthRow>(
    `SELECT ${USER_AUTH_COLUMNS} FROM \`user\` WHERE \`username\` = ? LIMIT 1`,
    [username],
  )

  return rows[0] ?? null
}

/** เทียบเท่า `User::getFullname()` — `title . name . ' ' . surname` */
function toAuthUser(row: UserAuthRow): AuthUser {
  return {
    id: Number(row.id),
    username: row.username,
    role: Number(row.role),
    fullName: `${row.title ?? ''}${row.name ?? ''} ${row.surname ?? ''}`.trim(),
    offLocCode: row.offLocCode,
    offLocDesc: row.offLocDesc,
  }
}

export async function authenticate(username: string, password: string): Promise<AuthOutcome> {
  const ssoEnabled = await readConfigValue(CONFIG_SSO_ENABLED)

  if (ssoEnabled === null) {
    throw new AuthUnavailableError(`ไม่พบการตั้งค่า config ${CONFIG_SSO_ENABLED}`, 'config')
  }

  // ระบบเดิม: เฉพาะค่า 'N' เท่านั้นที่ใช้รหัสผ่านในเครื่อง ค่าอื่นทั้งหมดใช้ SSO
  if (ssoEnabled === 'N') {
    return authenticateLocal(username, password)
  }

  const ssoUrl = await readConfigValue(CONFIG_SSO_URL)

  if (!ssoUrl) {
    throw new AuthUnavailableError(`ไม่พบ URL ของ SSO (config ${CONFIG_SSO_URL})`, 'config')
  }

  const urlProblem = validateAuthEndpoint(ssoUrl)

  if (urlProblem) {
    // ค่าที่ถูกเขียนลงฐานข้อมูลตรง ๆ จะข้าม config-guard ไป จึงตรวจซ้ำก่อนส่งรหัสผ่านทุกครั้ง
    throw new AuthUnavailableError(`config ${CONFIG_SSO_URL} ไม่ปลอดภัย: ${urlProblem}`, 'config')
  }

  return authenticateSso(ssoUrl.trim(), username, password)
}

/** เทียบเท่า `LoginForm::validatePassword()` + `User::findByUsername()` (กรอง status = 10) */
async function authenticateLocal(username: string, password: string): Promise<AuthOutcome> {
  const user = await findUserByUsername(username)

  if (!user || Number(user.status) !== USER_STATUS_ACTIVE) {
    return { ok: false, reason: 'invalid_credentials' }
  }

  if (!(await verifyYiiPassword(password, user.password_hash))) {
    return { ok: false, reason: 'invalid_credentials' }
  }

  return { ok: true, user: toAuthUser(user), method: 'local' }
}

async function authenticateSso(url: string, username: string, password: string): Promise<AuthOutcome> {
  let raw: unknown

  try {
    const res = await dltFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ username, password }),
      timeoutMs: 15_000,
    })

    raw = await res.json()
  } catch (err) {
    throw new AuthUnavailableError(`SSO request failed: ${networkErrorCode(err)}`, 'upstream')
  }

  const result = parseSsoResponse(raw)

  if (result.kind === 'rejected') return { ok: false, reason: 'invalid_credentials' }
  if (result.kind === 'invalid_profile') {
    return { ok: false, reason: 'invalid_profile', fields: result.fields }
  }

  return upsertFromSso(result.profile, password)
}

/**
 * สร้างหรืออัปเดตผู้ใช้จากข้อมูล SSO
 *
 * `username` = `data.id` เสมอ (คำตอบข้อ 11.2) และมี unique index `uq_user_username`
 * ถ้า login ครั้งแรกพร้อมกันสองคำขอ คำขอที่สองจะชน unique แล้ววนมาอัปเดตแทน
 */
async function upsertFromSso(profile: SsoProfile, password: string): Promise<AuthOutcome> {
  const passwordHash = await hashPasswordForYii(password)

  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await findUserByUsername(profile.id)
    const now = Math.floor(Date.now() / 1000)

    const profileValues = [
      passwordHash,
      generateAuthKey(),
      profile.id,
      profile.title,
      profile.name,
      profile.surname,
      profile.positionDesc,
      profile.offLocDesc,
      profile.orgFullNameDes,
      profile.offLocCode,
    ]

    if (existing) {
      if (Number(existing.status) !== USER_STATUS_ACTIVE) {
        return { ok: false, reason: 'account_disabled' }
      }

      await execute(
        `UPDATE \`user\` SET
           \`password_hash\` = ?, \`auth_key\` = ?, \`id_no\` = ?, \`title\` = ?, \`name\` = ?,
           \`surname\` = ?, \`positionDesc\` = ?, \`offLocDesc\` = ?, \`orgFullNameDes\` = ?,
           \`offLocCode\` = ?, \`updated_at\` = ?
         WHERE \`id\` = ? AND \`status\` = ?`,
        [...profileValues, now, existing.id, USER_STATUS_ACTIVE],
      )

      const updated = await findUserByUsername(profile.id)

      // ถูกปิดบัญชีระหว่างที่กำลัง login พอดี
      if (!updated || Number(updated.status) !== USER_STATUS_ACTIVE) {
        return { ok: false, reason: 'account_disabled' }
      }

      return { ok: true, user: toAuthUser(updated), method: 'sso' }
    }

    try {
      // role ใช้ค่าเริ่มต้นของตาราง (10 = เจ้าหน้าที่) — ผู้ดูแลระบบยกระดับภายหลัง
      await execute(
        `INSERT INTO \`user\`
           (\`password_hash\`, \`auth_key\`, \`id_no\`, \`title\`, \`name\`, \`surname\`,
            \`positionDesc\`, \`offLocDesc\`, \`orgFullNameDes\`, \`offLocCode\`,
            \`username\`, \`status\`, \`created_at\`, \`updated_at\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...profileValues, profile.id, USER_STATUS_ACTIVE, now, now],
      )
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY' && attempt === 0) continue
      throw err
    }

    const created = await findUserByUsername(profile.id)

    if (!created) throw new Error('บันทึกผู้ใช้ใหม่แล้วแต่ค้นไม่พบ')

    return { ok: true, user: toAuthUser(created), method: 'sso' }
  }

  throw new Error('upsert ผู้ใช้จาก SSO ไม่สำเร็จหลังลองซ้ำ')
}
