/**
 * POST /api/auth/logout — ออกจากระบบ
 * เพิกถอน token ที่ Auth MDM Gateway ก่อน แล้วล้าง session
 */
export default defineApiHandler(async (event) => {
  const session = await useAppSession(event)
  const { uid, gatewayToken, pending } = session.data

  await gatewayLogout(gatewayToken ?? pending?.gatewayToken)
  await session.clear()

  if (uid || pending) {
    logAuthEvent('info', {
      ip: getClientIp(event),
      event: 'logout',
      userId: uid ?? pending?.uid,
    })
  }

  return { success: true }
})
