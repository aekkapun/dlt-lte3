import { loginSchema } from '#shared/schemas/auth'
import type { AuthOutcome } from '../../services/auth.service'

/**
 * POST /api/auth/login — ยืนยันตัวตนผ่าน SSO ของกรมโดยตรง
 *
 * แทน Yii2 `SiteController::actionLogin()` และ `modules/api/controllers/AuthController.php`
 * **ไม่ต้องเปิด Yii2 อีกต่อไป** — ตรรกะทั้งหมดอยู่ใน `server/services/auth.service.ts`
 *
 * กฎข้อ 3: token เก็บใน httpOnly cookie เท่านั้น ห้ามใช้ localStorage
 */

const INVALID_CREDENTIALS = 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง'

function logAuthEvent(level: 'info' | 'warn' | 'error', fields: Record<string, unknown>) {
  const line = JSON.stringify({ level, ts: new Date().toISOString(), ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.info(line)
}

export default defineApiHandler(async (event) => {
  const config = useRuntimeConfig()
  const ip = getClientIp(event)

  // SEC-8: ระบบเดิมไม่มี rate limit — 5 ครั้ง/นาที/IP
  consumeRateLimit(`login:${ip}`, { limit: 5, windowMs: 60_000 })

  const input = await readValidatedBodyOrThrow(event, loginSchema)

  let outcome: AuthOutcome

  try {
    outcome = await authenticate(input.username, input.password)
  } catch (err) {
    const isConfig = err instanceof AuthUnavailableError && err.kind === 'config'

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
    logAuthEvent('warn', {
      ip,
      event: 'login_rejected',
      reason: outcome.reason,
      username: input.username,
      ...(outcome.reason === 'invalid_profile' ? { fields: outcome.fields } : {}),
    })

    if (outcome.reason === 'account_disabled') {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      })
    }

    if (outcome.reason === 'invalid_profile') {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message:
          'ข้อมูลบุคลากรจากระบบ MDM ไม่ครบถ้วน (เช่น ตำแหน่งหรือสำนักงานต้นสังกัด) กรุณาติดต่อผู้ดูแลระบบ',
      })
    }

    // ข้อความเดียวกันทุกกรณี — ไม่บอกว่า username หรือ password ผิด
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: INVALID_CREDENTIALS,
    })
  }

  const { token, expiresIn } = await issueAuthToken(outcome.user)

  setCookie(event, config.authCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: expiresIn,
  })

  resetRateLimit(`login:${ip}`)

  logAuthEvent('info', {
    ip,
    event: 'login_success',
    method: outcome.method,
    userId: outcome.user.id,
    username: outcome.user.username,
  })

  return { user: outcome.user }
})
