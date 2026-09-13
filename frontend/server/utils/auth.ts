import { SignJWT, jwtVerify, type JWTPayload } from 'jose'
import type { H3Event } from 'h3'
import { ROLES, can, isOfficeScoped, type Permission } from '#shared/rbac'
import type { AuthUser } from '#shared/types'

/**
 * Authorization ฝั่ง server — **ต้องเรียกทุก endpoint เสมอ**
 *
 * กฎข้อ 8: ห้ามพึ่ง middleware ฝั่ง client อย่างเดียว
 * middleware ใน app/middleware/ ทำหน้าที่แค่ redirect ให้ UX ดี ไม่ใช่ security boundary
 *
 * Token ออกโดย Nuxt เอง (`issueAuthToken`) หลังยืนยันตัวตนผ่าน SSO — ไม่ต้องพึ่ง Yii2 แล้ว
 * รูปแบบ claim / อายุ / issuer ตรงกับ Yii2 `modules/api/Jwt.php` ทุกประการ
 * จึงยังใช้ secret ร่วมกับ Yii2 ได้ระหว่างเปิดสองระบบคู่ขนาน
 * เก็บใน httpOnly cookie — กฎข้อ 3: ห้ามใช้ localStorage เก็บ token
 */

/** อายุ token (วินาที) — 8 ชั่วโมงเท่ากับหนึ่งวันทำการ ค่าเดียวกับ `Jwt::TTL_SECONDS` */
export const AUTH_TOKEN_TTL_SECONDS = 28_800

let cachedSecret: Uint8Array | null = null

function getSecret(): Uint8Array {
  if (cachedSecret) return cachedSecret
  const { authSecret } = useRuntimeConfig()
  if (!authSecret || authSecret.length < 32) {
    throw new Error('NUXT_AUTH_SECRET ต้องถูกกำหนดและยาวอย่างน้อย 32 ตัวอักษร')
  }
  cachedSecret = new TextEncoder().encode(authSecret)
  return cachedSecret
}

interface DltJwtPayload extends JWTPayload {
  uid: number
  username: string
  role: number
  fullName: string
  offLocCode: string | null
  offLocDesc: string | null
}

/** ออก JWT (HS256) ให้ผู้ใช้ที่ยืนยันตัวตนแล้ว */
export async function issueAuthToken(
  user: AuthUser,
): Promise<{ token: string; expiresIn: number }> {
  const { authIssuer } = useRuntimeConfig()
  const now = Math.floor(Date.now() / 1000)

  const token = await new SignJWT({
    uid: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName,
    offLocCode: user.offLocCode,
    offLocDesc: user.offLocDesc,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(authIssuer)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + AUTH_TOKEN_TTL_SECONDS)
    .sign(getSecret())

  return { token, expiresIn: AUTH_TOKEN_TTL_SECONDS }
}

/**
 * อ่านและตรวจสอบ token จาก cookie
 * คืน null ถ้าไม่มี token หรือ token ใช้ไม่ได้ (ไม่โยน error — ให้ผู้เรียกตัดสินใจ)
 */
export async function getAuthUser(event: H3Event): Promise<AuthUser | null> {
  const config = useRuntimeConfig()
  const token = getCookie(event, config.authCookieName)
  if (!token) return null

  try {
    const { payload } = await jwtVerify<DltJwtPayload>(token, getSecret(), {
      issuer: config.authIssuer,
      algorithms: ['HS256'],
      clockTolerance: 5,
    })

    if (typeof payload.uid !== 'number' || typeof payload.role !== 'number') return null

    return {
      id: payload.uid,
      username: payload.username,
      role: payload.role,
      fullName: payload.fullName,
      offLocCode: payload.offLocCode ?? null,
      offLocDesc: payload.offLocDesc ?? null,
    }
  } catch {
    // token หมดอายุ / ลายเซ็นไม่ถูกต้อง / issuer ไม่ตรง
    return null
  }
}

/** บังคับว่าต้อง login — โยน 401 ถ้าไม่ผ่าน */
export async function requireAuth(event: H3Event): Promise<AuthUser> {
  const user = await getAuthUser(event)
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'กรุณาเข้าสู่ระบบ',
    })
  }
  return user
}

/**
 * บังคับสิทธิ์ตาม permission matrix ใน `shared/rbac.ts`
 *
 * นี่คือวิธีที่ควรใช้ — `requireRole()` ด้านล่างเก็บไว้เพื่อความเข้ากันได้เท่านั้น
 */
export async function requirePermission(
  event: H3Event,
  permission: Permission,
): Promise<AuthUser> {
  const user = await requireAuth(event)

  if (!can(user.role, permission)) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        ip: getClientIp(event),
        event: 'permission_denied',
        userId: user.id,
        username: user.username,
        role: user.role,
        permission,
        path: event.path,
      }),
    )

    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'คุณไม่มีสิทธิ์ดำเนินการนี้',
    })
  }

  return user
}

/** บังคับระดับสิทธิ์ขั้นต่ำแบบตัวเลข — ใช้เมื่อยังไม่มี permission ที่ตรงกับงานนั้น */
export async function requireRole(event: H3Event, minRole: number): Promise<AuthUser> {
  const user = await requireAuth(event)

  if (user.role < minRole) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'คุณไม่มีสิทธิ์ดำเนินการนี้',
    })
  }

  return user
}

/** ทางลัดสำหรับ endpoint ที่ต้องเป็นผู้ดูแลระบบ */
export function requireAdmin(event: H3Event): Promise<AuthUser> {
  return requireRole(event, ROLES.ADMIN)
}

/**
 * รหัสสำนักงานที่ใช้จำกัดขอบเขตข้อมูล
 *
 * คืน null เมื่อผู้ใช้เห็นได้ทั้งประเทศ (หัวหน้างานขึ้นไป)
 * โยน 403 เมื่อผู้ใช้ถูกจำกัดขอบเขตแต่ไม่มี `offLocCode` ในโปรไฟล์
 * — กรณีนี้ต้องกันไว้ ไม่งั้นจะกลายเป็น "ไม่มีสังกัด = เห็นทุกอย่าง"
 */
export function officeScopeOf(event: H3Event, user: AuthUser): string | null {
  if (!isOfficeScoped(user.role)) return null

  const office = user.offLocCode?.trim()

  if (!office) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        ip: getClientIp(event),
        event: 'missing_office_scope',
        userId: user.id,
        username: user.username,
      }),
    )

    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'บัญชีของคุณไม่มีสังกัดสำนักงาน กรุณาติดต่อผู้ดูแลระบบ',
    })
  }

  return office
}
