/**
 * POST /api/mfa/setup — เริ่มตั้งค่า MFA: สร้าง secret ใหม่และ QR code
 *
 * ใช้ได้ 2 กรณี:
 *  - ขั้นเข้าสู่ระบบที่ **ต้องตั้งค่าครั้งแรก** (`pending.setup = true`)
 *  - ผู้ใช้ที่เข้าสู่ระบบแล้วและยังไม่เปิดใช้ MFA (จากหน้าความปลอดภัยของบัญชี)
 *
 * ⚠️ ห้ามให้ขั้น pending ที่ `setup = false` เรียกได้ — ไม่งั้นผู้ที่รู้แค่รหัสผ่าน
 *    จะตั้ง MFA ใหม่ทับของเจ้าของบัญชีได้ (`beginMfaSetup` ปฏิเสธบัญชีที่เปิดใช้อยู่แล้วอีกชั้น)
 */
export default defineApiHandler(async (event) => {
  const user = await getAuthUser(event)

  if (user) {
    return beginMfaSetup(user.id, user.username)
  }

  const pending = await requirePending(event)

  if (!pending.setup) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'บัญชีนี้ตั้งค่าการยืนยันตัวตนสองขั้นตอนไว้แล้ว กรุณากรอกรหัสจากแอป',
    })
  }

  const pendingUser = await findActiveAuthUser(pending.uid)

  if (!pendingUser) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'กรุณาเข้าสู่ระบบใหม่' })
  }

  return beginMfaSetup(pendingUser.id, pendingUser.username)
})
