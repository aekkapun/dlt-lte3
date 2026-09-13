import { ROLES, permissionsOf, roleLabel } from '#shared/rbac'
import type { MfaStatus, PendingMfaState } from '#shared/schemas/mfa'

/**
 * คืนข้อมูลผู้ใช้ปัจจุบัน — ใช้ hydrate Pinia store ตอนโหลดหน้า
 *
 * ส่ง permission ที่คำนวณแล้วไปด้วย เพื่อให้ client ซ่อน/แสดงเมนูได้ถูกต้อง
 * โดยไม่ต้องมี matrix สองชุดที่หลุดจากกัน — **แต่การบังคับใช้จริงยังอยู่ฝั่ง server เท่านั้น**
 */
export default defineApiHandler(async (event) => {
  const user = await getAuthUser(event)
  const role = user?.role ?? ROLES.GUEST

  let pendingMfa: PendingMfaState | null = null
  let mfa: MfaStatus | null = null

  if (user) {
    mfa = mfaStatusOf(await findMfa(user.id), user.role)
  } else {
    const session = await useAppSession(event)
    const pending = activePending(session.data)
    if (pending) {
      pendingMfa = {
        setup: pending.setup,
        expiresInMs: Math.max(0, PENDING_MFA_TTL_MS - (Date.now() - pending.at)),
      }
    }
  }

  return {
    user,
    role,
    roleLabel: user ? roleLabel(role) : 'ผู้เยี่ยมชม',
    permissions: permissionsOf(role),
    mfa,
    pendingMfa,
  }
})
