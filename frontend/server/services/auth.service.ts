import { randomBytes } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import type { AuthUser } from '#shared/types'
import type { GatewayUser } from '../utils/auth-gateway'

/**
 * บริการยืนยันตัวตน — Auth MDM Gateway ของกรม
 *
 * ลำดับ:
 *   1. `gatewayLogin()` ตรวจชื่อผู้ใช้/รหัสผ่านกับ MDM
 *   2. upsert ตาราง `user` จากข้อมูลบุคลากรที่ Gateway ส่งมา (username = MDM username)
 *   3. ผู้เรียก (login.post.ts) ตัดสินใจเรื่อง MFA แล้วสร้าง session
 *
 * ═══ ความต่างจากการเชื่อม SSO เดิม (tpms.dlt.go.th/mdm-auth) ═══
 *  - ไม่เก็บ hash รหัสผ่านในเครื่องอีกต่อไป → **ไม่มีโหมดสำรอง `config.A001 = 'N'`**
 *    รหัสผ่านจริงอยู่ที่ MDM ที่เดียว ลดความเสี่ยงหาก DB รั่ว
 *  - URL และ app credentials มาจาก env (`NUXT_AUTH_GATEWAY_URL`, `NUXT_AUTH_APP_ID/SECRET`)
 *    ไม่ได้อ่านจาก `config.A002` อีกแล้ว
 *  - ผู้ใช้เดิมถูกจับคู่ด้วย `username` — ถ้า MDM username ตรงกับที่เก็บไว้ สิทธิ์เดิมคงอยู่
 *    ถ้าไม่ตรง จะได้บัญชีใหม่ระดับเจ้าหน้าที่ แล้วผู้ดูแลระบบกำหนดสิทธิ์ภายหลัง
 */

export type AuthOutcome =
  | { ok: true; user: AuthUser; gatewayToken: string }
  | { ok: false; reason: 'invalid_credentials' | 'account_disabled' }

export const USER_STATUS_ACTIVE = 10

/** password_hash เป็น NOT NULL — ค่านี้ไม่ใช่ bcrypt จึงใช้ยืนยันรหัสผ่านไม่ได้ในทุกกรณี */
const NO_LOCAL_PASSWORD = '!mdm-gateway'

interface UserAuthRow extends RowDataPacket {
  id: number
  username: string
  role: number
  status: number
  title: string | null
  name: string | null
  surname: string | null
  offLocCode: string | null
  offLocDesc: string | null
}

const USER_AUTH_COLUMNS =
  '`id`, `username`, `role`, `status`, `title`, `name`, `surname`, `offLocCode`, `offLocDesc`'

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

async function findUserRow(where: 'id' | 'username', value: number | string): Promise<UserAuthRow | null> {
  const rows = await query<UserAuthRow>(
    `SELECT ${USER_AUTH_COLUMNS} FROM \`user\` WHERE \`${where}\` = ? LIMIT 1`,
    [value],
  )
  return rows[0] ?? null
}

/** ผู้ใช้ที่ยังใช้งานได้ — ใช้ตรวจ session ทุกคำขอ */
export async function findActiveAuthUser(id: number): Promise<AuthUser | null> {
  const row = await findUserRow('id', id)
  if (!row || Number(row.status) !== USER_STATUS_ACTIVE) return null
  return toAuthUser(row)
}

function clip(value: string | number | null | undefined, max: number): string {
  return String(value ?? '').trim().slice(0, max)
}

/**
 * แปลงข้อมูลบุคลากรจาก Gateway เป็นคอลัมน์ของตาราง `user` — ตัดความยาวตามขนาดคอลัมน์
 * Gateway ส่งชื่อเต็มมาในช่องเดียว จึงเก็บที่ `name` และล้าง `title`/`surname`
 */
export function mapGatewayProfile(user: GatewayUser) {
  const organization = clip(user.organization, 150)

  return {
    username: clip(user.username, 255),
    name: clip(user.fullname, 100) || null,
    positionDesc: clip(user.position, 120),
    orgFullNameDes: organization || null,
    offLocDesc: clip(user.organization, 100) || null,
    offLocCode: clip(user.off_loc_code, 20),
  }
}

export async function authenticate(username: string, password: string): Promise<AuthOutcome> {
  const result = await gatewayLogin(username, password)

  if (result.kind === 'rejected') return { ok: false, reason: 'invalid_credentials' }

  const user = await upsertFromGateway(result.user)

  if (!user) {
    // บัญชีในระบบนี้ถูกปิด — เพิกถอน token ที่ Gateway เพิ่งออกให้ทันที
    await gatewayLogout(result.token)
    return { ok: false, reason: 'account_disabled' }
  }

  return { ok: true, user, gatewayToken: result.token }
}

/** คืน null ถ้าบัญชีถูกปิดใช้งาน */
async function upsertFromGateway(gatewayUser: GatewayUser): Promise<AuthUser | null> {
  const profile = mapGatewayProfile(gatewayUser)
  const now = Math.floor(Date.now() / 1000)

  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await findUserRow('username', profile.username)

    if (existing) {
      if (Number(existing.status) !== USER_STATUS_ACTIVE) return null

      // ข้อมูลบุคลากรเป็นของ MDM — เขียนทับทุกครั้ง แต่ role/status เป็นของระบบนี้ ไม่แตะ
      // offLocDesc เดิมอาจละเอียดกว่า organization จึงคงไว้ถ้ามีอยู่แล้ว
      await execute(
        `UPDATE \`user\` SET
           \`title\` = NULL, \`name\` = ?, \`surname\` = NULL, \`positionDesc\` = ?,
           \`orgFullNameDes\` = ?, \`offLocDesc\` = COALESCE(NULLIF(\`offLocDesc\`, ''), ?),
           \`offLocCode\` = ?, \`updated_at\` = ?
         WHERE \`id\` = ?`,
        [
          profile.name,
          profile.positionDesc,
          profile.orgFullNameDes,
          profile.offLocDesc,
          profile.offLocCode,
          now,
          existing.id,
        ],
      )

      return findActiveAuthUser(Number(existing.id))
    }

    try {
      // role ใช้ค่าเริ่มต้นของตาราง (10 = เจ้าหน้าที่)
      const result = await execute(
        `INSERT INTO \`user\`
           (\`username\`, \`password_hash\`, \`auth_key\`, \`name\`, \`positionDesc\`,
            \`orgFullNameDes\`, \`offLocDesc\`, \`offLocCode\`, \`status\`, \`created_at\`, \`updated_at\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          profile.username,
          NO_LOCAL_PASSWORD,
          randomBytes(24).toString('base64url'),
          profile.name,
          profile.positionDesc,
          profile.orgFullNameDes,
          profile.offLocDesc,
          profile.offLocCode,
          USER_STATUS_ACTIVE,
          now,
          now,
        ],
      )

      return findActiveAuthUser(Number(result.insertId))
    } catch (err) {
      // เข้าสู่ระบบครั้งแรกพร้อมกันสองคำขอ → ชน unique username แล้ววนไปอัปเดตแทน
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY' && attempt === 0) continue
      throw err
    }
  }

  throw new Error('upsert ผู้ใช้จาก Auth Gateway ไม่สำเร็จหลังลองซ้ำ')
}
