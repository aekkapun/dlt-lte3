import { loginSchema } from '#shared/schemas/auth'
import type { AuthUser } from '#shared/types'

/**
 * POST /api/auth/login — ยืนยันตัวตนกับ DLT Auth MDM Gateway
 *
 * ผลลัพธ์มี 2 แบบ:
 *  - `{ user }`                         เข้าสู่ระบบสมบูรณ์ (ไม่ต้องใช้ MFA)
 *  - `{ mfaRequired: true, setup }`     ผ่านรหัสผ่านแล้ว ต้องไปหน้า /mfa/verify หรือ /mfa/setup ต่อ
 *                                       ระหว่างนี้ **ยังไม่ถือว่าเข้าสู่ระบบ** — เรียก API อื่นไม่ได้
 */

type LoginResponse = { user: AuthUser } | { mfaRequired: true; setup: boolean }

export default defineApiHandler(async (event): Promise<LoginResponse> => {
  const ip = getClientIp(event)

  // 5 ครั้ง/นาที/IP — ป้องกันการเดารหัสผ่านผ่านระบบนี้
  consumeRateLimit(`login:${ip}`, { limit: 5, windowMs: 60_000 })

  const input = await readValidatedBodyOrThrow(event, loginSchema)

  let outcome: AuthOutcome

  try {
    outcome = await authenticate(input.username, input.password)
  } catch (err) {
    const isConfig = err instanceof GatewayUnavailableError && err.kind === 'config'

    logAuthEvent('error', {
      ip,
      event: isConfig ? 'login_config_error' : 'login_upstream_failure',
      message: (err as Error)?.message ?? String(err),
    })

    throw createError({
      statusCode: isConfig ? 500 : 502,
      statusMessage: isConfig ? 'Internal Server Error' : 'Bad Gateway',
      message: 'ไม่สามารถติดต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง',
    })
  }

  if (!outcome.ok) {
    logAuthEvent('warn', { ip, event: 'login_rejected', reason: outcome.reason, username: input.username })

    if (outcome.reason === 'account_disabled') {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message: 'บัญชีนี้ถูกระงับการใช้งานในระบบนี้ กรุณาติดต่อผู้ดูแลระบบ',
      })
    }

    // ข้อความเดียวกันทุกกรณี — ไม่บอกว่า username หรือ password ผิด
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง',
    })
  }

  resetRateLimit(`login:${ip}`)

  const { user, gatewayToken } = outcome
  const challenge = mfaChallengeFor(user.role, await hasEnabledMfa(user.id), mfaPolicy())

  // เริ่มใหม่ทุกครั้ง — ไม่ให้ session เดิม (ถ้ามี) ปนกับการเข้าสู่ระบบครั้งนี้
  const previous = await useAppSession(event)
  if (previous.data.gatewayToken || previous.data.pending) {
    await gatewayLogout(previous.data.gatewayToken ?? previous.data.pending?.gatewayToken)
  }
  await previous.clear()

  if (challenge.required) {
    try {
      assertMfaConfigured()
    } catch (err) {
      await gatewayLogout(gatewayToken)
      throw err
    }

    const session = await useAppSession(event)
    await session.update({
      pending: { uid: user.id, gatewayToken, setup: challenge.setup, at: Date.now(), attempts: 0 },
    })

    logAuthEvent('info', {
      ip,
      event: 'login_password_ok_mfa_pending',
      userId: user.id,
      username: user.username,
      setup: challenge.setup,
    })

    return { mfaRequired: true, setup: challenge.setup }
  }

  await promoteSession(event, { uid: user.id, gatewayToken, mfaVerified: false })

  logAuthEvent('info', { ip, event: 'login_success', userId: user.id, username: user.username })

  return { user }
})
