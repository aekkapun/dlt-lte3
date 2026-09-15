import { PERMISSIONS, type Permission } from '#shared/rbac'

/**
 * Route guard ฝั่ง client — ทำหน้าที่ redirect ให้ UX ดีเท่านั้น
 *
 * ⚠️ **ไม่ใช่ security boundary** — กฎข้อ 8 กำหนดว่าทุก API ต้องตรวจสิทธิ์ซ้ำฝั่ง server
 * ซึ่งทำที่ `server/utils/auth.ts` (`requirePermission`) ในทุก endpoint แล้ว
 *
 * แทนตรรกะ if/else ที่กระจายอยู่ใน SiteController::actionIndex() และ actionAdmin()
 * (Phase 0 DUP-6)
 */

/**
 * route ที่เข้าได้โดยไม่ต้อง login
 *
 * `/map` เปิดสาธารณะเพราะระบบ Yii2 เดิม `inspection/all-map` และ `inspection/find`
 * ไม่มี AccessControl จึงเข้าถึงได้อยู่แล้ว — รอคำตอบคำถามข้อ 11.5
 * ถ้าต้องปิด ให้ลบ '/map' ออกจากชุดนี้ และเพิ่ม requirePermission ใน map.get.ts
 */
const PUBLIC_ROUTES = new Set(['/login', '/map'])

/**
 * กลุ่มเส้นทางสาธารณะแบบ prefix
 * `/u/<token>` หน้าให้ ตรอ. อัปโหลดรูปผ่านลิงก์ที่เจ้าหน้าที่ส่งให้ — สิทธิ์ตรวจจาก token ฝั่ง server
 */
const PUBLIC_PREFIXES = ['/u/']

function isPublicRoute(path: string): boolean {
  return PUBLIC_ROUTES.has(path) || PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix))
}

/** หน้ายืนยันตัวตนขั้นที่สอง — เข้าได้เฉพาะตอนมี pending MFA */
const MFA_ROUTES = new Set(['/mfa/verify', '/mfa/setup'])

/**
 * สิทธิ์ที่แต่ละกลุ่มเส้นทางต้องการ
 *
 * เทียบตามลำดับ — เส้นทางที่เจาะจงกว่าต้องอยู่ก่อน
 */
const ROUTE_PERMISSIONS: Array<{ prefix: string; permission: Permission }> = [
  { prefix: '/master/config', permission: PERMISSIONS.CONFIG_MANAGE },
  { prefix: '/master/users', permission: PERMISSIONS.USER_MANAGE },
  { prefix: '/master', permission: PERMISSIONS.MASTER_MANAGE },
  { prefix: '/locations', permission: PERMISSIONS.LOCATION_VIEW },
  { prefix: '/inspections', permission: PERMISSIONS.INSPECTION_VIEW },
]

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()

  // middleware อยู่ใน Nuxt context ที่ถูกต้อง จึงอ่าน header ที่นี่แล้วส่งต่อให้ store
  // ตอน SSR ต้องส่ง cookie ต่อไปให้ /api/auth/me มิฉะนั้นจะเห็นผู้ใช้เป็น guest เสมอ
  await auth.fetchUser({
    headers: import.meta.server ? useRequestHeaders(['cookie']) : undefined,
  })

  // ผ่านรหัสผ่านแล้วแต่ยังไม่ผ่าน MFA — อยู่ได้เฉพาะหน้ายืนยัน MFA และหน้าสาธารณะ
  const mfaPage = auth.pendingMfa?.setup ? '/mfa/setup' : '/mfa/verify'

  if (MFA_ROUTES.has(to.path)) {
    if (auth.isLoggedIn) return navigateTo('/')
    if (!auth.pendingMfa) return navigateTo('/login')
    if (to.path !== mfaPage) return navigateTo(mfaPage)
    return
  }

  if (auth.pendingMfa && !isPublicRoute(to.path)) {
    return navigateTo(mfaPage)
  }

  if (isPublicRoute(to.path)) {
    // login แล้วไม่ต้องกลับมาหน้า login อีก — เทียบเท่า `if (!Yii::$app->user->isGuest) goHome()`
    if (to.path === '/login' && auth.isLoggedIn) return navigateTo('/')
    return
  }

  if (!auth.isLoggedIn) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }

  const rule = ROUTE_PERMISSIONS.find((entry) => to.path.startsWith(entry.prefix))

  if (rule && !auth.can(rule.permission)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้',
      fatal: true,
    })
  }
})
