/**
 * POST /api/mfa/cancel — ยกเลิกขั้นยืนยัน MFA แล้วกลับไปหน้าเข้าสู่ระบบ
 * เพิกถอน token ที่ Gateway ออกให้ตอนผ่านรหัสผ่าน เพื่อไม่ให้ค้างอยู่
 */
export default defineApiHandler(async (event) => {
  const session = await useAppSession(event)

  if (session.data.pending) {
    await gatewayLogout(session.data.pending.gatewayToken)
    await session.clear()
  }

  return { success: true }
})
