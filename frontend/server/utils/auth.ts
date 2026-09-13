import type { H3Event } from 'h3'
import { ROLES, can, isOfficeScoped, type Permission } from '#shared/rbac'
import type { AuthUser } from '#shared/types'

/**
 * Authorization ฝั่ง server — **ต้องเรียกทุก endpoint เสมอ**
 *
 * กฎข้อ 8: ห้ามพึ่ง middleware ฝั่ง client อย่างเดียว
 * middleware ใน app/middleware/ ทำหน้าที่แค่ redirect ให้ UX ดี ไม่ใช่ security boundary
 *
 * ผู้ใช้ยืนยันตัวตนกับ Auth MDM Gateway (+ MFA) แล้วได้ session ที่เข้ารหัส (`server/utils/session.ts`)
 * ทุกคำขออ่านข้อมูลผู้ใช้จากฐานข้อมูลใหม่ — การเปลี่ยนสิทธิ์หรือปิดบัญชีจึงมีผลทันที
 * ไม่ต้องรอให้ token เดิมหมดอายุเหมือนระบบ JWT ก่อนหน้า
 */

/**
 * ผู้ใช้ที่เข้าสู่ระบบสมบูรณ์แล้ว (ผ่าน MFA ถ้าจำเป็น) — คืน null ถ้าไม่ใช่
 * ผลถูกเก็บไว้ใน `event.context` เพื่อไม่ query ซ้ำในคำขอเดียวกัน
 */
export async function getAuthUser(event: H3Event): Promise<AuthUser | null> {
  if (event.context.authUser !== undefined) return event.context.authUser as AuthUser | null

  const session = await useAppSession(event)
  const uid = activeLogin(session.data)

  let user: AuthUser | null = null

  if (uid !== null) {
    user = await findActiveAuthUser(uid)

    // บัญชีถูกปิดหรือถูกลบระหว่างใช้งาน — ตัด session ทันที
    if (!user) {
      await session.clear()
    } else if (
      !session.data.mfaVerified &&
      isMfaRequiredForRole(user.role, readMfaPolicy(useRuntimeConfig()))
    ) {
      // ถูกยกระดับเป็นสิทธิ์ที่บังคับ MFA ระหว่างใช้งาน — ต้องเข้าสู่ระบบใหม่เพื่อตั้งค่า MFA
      await gatewayLogout(session.data.gatewayToken)
      await session.clear()
      user = null
    }
  }

  event.context.authUser = user
  return user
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
