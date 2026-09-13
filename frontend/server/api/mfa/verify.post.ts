import { mfaCodeSchema } from '#shared/schemas/mfa'

/**
 * POST /api/mfa/verify — กรอกรหัสจากแอป (หรือรหัสสำรอง) เพื่อเข้าสู่ระบบให้สมบูรณ์
 *
 * กรอกผิดได้ไม่เกิน 5 ครั้งต่อการเข้าสู่ระบบหนึ่งครั้ง และภายใน 5 นาที
 * เกินกำหนด → เพิกถอน token ที่ Gateway และต้องเริ่มใหม่ตั้งแต่รหัสผ่าน
 */
export default defineApiHandler(async (event) => {
  const { code } = await readValidatedBodyOrThrow(event, mfaCodeSchema)

  const pending = await requirePending(event)

  if (pending.setup) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'บัญชีนี้ต้องตั้งค่าการยืนยันตัวตนสองขั้นตอนก่อน',
    })
  }

  consumeMfaAttempt(event, pending.uid)

  const session = await useAppSession(event)
  const attempts = pending.attempts + 1
  await session.update({ pending: { ...pending, attempts } })

  const result = await checkMfaCode(pending.uid, code, { allowBackup: true, requireEnabled: true })

  if (!result.ok) {
    logAuthEvent('warn', { event: 'mfa_verify_failed', userId: pending.uid, reason: result.reason, attempts })

    if (attempts >= PENDING_MFA_MAX_ATTEMPTS) {
      await gatewayLogout(pending.gatewayToken)
      await session.clear()
      throw createError({
        statusCode: 401,
        statusMessage: 'Unauthorized',
        message: 'กรอกรหัสผิดเกินกำหนด กรุณาเข้าสู่ระบบใหม่',
        data: { restart: true },
      })
    }

    throw mfaCodeError(result.reason)
  }

  resetMfaAttempts(pending.uid)

  const user = await findActiveAuthUser(pending.uid)

  if (!user) {
    await gatewayLogout(pending.gatewayToken)
    await session.clear()
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'กรุณาเข้าสู่ระบบใหม่' })
  }

  await promoteSession(event, { uid: user.id, gatewayToken: pending.gatewayToken, mfaVerified: true })

  logAuthEvent(result.method === 'backup' ? 'warn' : 'info', {
    ip: getClientIp(event),
    event: 'login_success',
    method: `mfa_${result.method}`,
    userId: user.id,
    username: user.username,
    ...(result.method === 'backup' ? { backupCodesRemaining: result.backupCodesRemaining } : {}),
  })

  return {
    user,
    method: result.method,
    backupCodesRemaining: result.backupCodesRemaining,
  }
})
