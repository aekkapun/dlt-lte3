import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

/**
 * ตรรกะบริสุทธิ์ของการยืนยันตัวตนผ่าน SSO (MDM) — ไม่แตะเครือข่ายหรือฐานข้อมูล
 *
 * ย้ายมาจาก Yii2 `models/AuthService.php` ส่วนที่ I/O อยู่ใน `server/services/auth.service.ts`
 */

/** รหัส config: เปิด/ปิดการใช้ SSO — ระบบเดิมถือว่า **เฉพาะ 'N'** คือใช้รหัสผ่านในเครื่อง */
export const CONFIG_SSO_ENABLED = 'A001'

/** รหัส config: URL ของ SSO API */
export const CONFIG_SSO_URL = 'A002'

/** `User::STATUS_ACTIVE` ของ Yii2 */
export const USER_STATUS_ACTIVE = 10

/**
 * cost เดียวกับ `yii\base\Security::$passwordHashCost` (ค่าเริ่มต้น 13)
 * วัดแล้วใช้เวลาราว 0.4 วินาทีต่อครั้งบนเครื่องพัฒนา
 */
export const PASSWORD_HASH_COST = 13

/** ข้อผิดพลาดที่เกิดจากระบบ SSO หรือการตั้งค่า — ไม่ใช่ความผิดของผู้ใช้ (ตอบ 502/500) */
export class AuthUnavailableError extends Error {
  constructor(
    message: string,
    readonly kind: 'config' | 'upstream',
  ) {
    super(message)
    this.name = 'AuthUnavailableError'
  }
}

/**
 * Yii2 ตรวจ hash ด้วย regex `^\$2[axy]\$` — hash ขึ้นต้น `$2b$` จาก bcryptjs จะโยน
 * "Hash is invalid" ทำให้หน้า login ของ Yii2 พังถ้ายังเปิดใช้คู่ขนาน
 * `$2b$` กับ `$2y$` เป็นอัลกอริทึมเดียวกัน ต่างกันแค่ป้ายชื่อ จึงเปลี่ยนป้ายได้อย่างปลอดภัย
 */
export async function hashPasswordForYii(password: string): Promise<string> {
  const hash = await bcrypt.hash(password, PASSWORD_HASH_COST)
  return hash.replace(/^\$2[ab]\$/, '$2y$')
}

/** เทียบเท่า `yii\base\Security::validatePassword()` — hash ว่าง/ผิดรูปแบบถือว่าไม่ผ่าน */
export async function verifyYiiPassword(password: string, hash: string | null): Promise<boolean> {
  if (!password || !hash || !/^\$2[abxy]\$\d\d\$[./0-9A-Za-z]{53}$/.test(hash)) return false
  return bcrypt.compare(password, hash)
}

/** เทียบเท่า `Security::generateRandomString(32)` — อักขระ `[A-Za-z0-9_-]` ยาว 32 ตัว */
export function generateAuthKey(): string {
  return randomBytes(24).toString('base64url')
}

/** ค่าจาก SSO อาจเป็นตัวเลขหรือ null — แปลงเป็น string และถือว่า '' คือไม่มีค่า (ตรงกับ Yii `required`) */
const ssoText = (max: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined ? null : String(v)),
    z.string().max(max).nullable(),
  ).transform((v) => (v === '' ? null : v))

const ssoRequiredText = (max: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined ? '' : String(v)),
    z.string().min(1).max(max),
  )

/**
 * ข้อมูลบุคลากรจาก SSO — ข้อจำกัดความยาวตรงกับ `User::rules()` ของ Yii2
 * และ `NOT NULL` ของตาราง `user` (`positionDesc`, `offLocCode`)
 */
export const ssoProfileSchema = z.object({
  /** เลขประจำตัวประชาชน — ใช้เป็นทั้ง `username` และ `id_no` (คำตอบข้อ 11.2) */
  id: ssoRequiredText(15),
  title: ssoText(20),
  name: ssoText(100),
  surname: ssoText(255),
  positionDesc: ssoRequiredText(120),
  offLocDesc: ssoText(100),
  orgFullNameDes: ssoText(150),
  offLocCode: ssoRequiredText(20),
})

export type SsoProfile = z.infer<typeof ssoProfileSchema>

export type SsoParseResult =
  | { kind: 'accepted'; profile: SsoProfile }
  | { kind: 'rejected' }
  | { kind: 'invalid_profile'; fields: string[] }

/**
 * แปลผลตอบกลับของ `tpms.dlt.go.th/mdm-auth` — รูปแบบ `{ status, message, data }`
 *
 * ตรวจกับระบบจริงแล้ว: ส่ง body ว่างได้ `{"status":400,"message":"Need username and password.","data":""}`
 *
 * | กรณี | ระบบเดิม (Yii2) | ที่นี่ |
 * |---|---|---|
 * | `status != 1` | คืน null → 401 | `rejected` → 401 |
 * | ไม่มี `data` หรือ `data.id` | โยน Exception → 502 | โยน `AuthUnavailableError` → 502 |
 * | ข้อมูลไม่ผ่าน `User::rules()` | `save()` ล้มเหลวเงียบ → 401 "รหัสผ่านผิด" | `invalid_profile` → 403 พร้อมข้อความที่ถูกต้อง |
 */
export function parseSsoResponse(raw: unknown): SsoParseResult {
  const body = raw as { status?: unknown; data?: unknown } | null

  // Yii2 ใช้ `!=` (loose) — "1" กับ 1 ผ่านทั้งคู่
  if (!body || typeof body !== 'object' || String(body.status) !== '1') {
    return { kind: 'rejected' }
  }

  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    throw new AuthUnavailableError('SSO response missing data payload', 'upstream')
  }

  const data = body.data as Record<string, unknown>

  if (data.id === undefined || data.id === null || data.id === '') {
    throw new AuthUnavailableError('SSO response missing data.id', 'upstream')
  }

  const parsed = ssoProfileSchema.safeParse(data)

  if (!parsed.success) {
    return {
      kind: 'invalid_profile',
      fields: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))],
    }
  }

  return { kind: 'accepted', profile: parsed.data }
}
