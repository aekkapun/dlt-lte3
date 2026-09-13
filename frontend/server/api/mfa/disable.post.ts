import { mfaCodeSchema } from '#shared/schemas/mfa'

/**
 * POST /api/mfa/disable — ผู้ใช้ปิด MFA ของตนเอง (ต้องกรอกรหัสปัจจุบัน)
 * ระดับสิทธิ์ที่บังคับใช้ MFA ปิดเองไม่ได้
 */
export default defineApiHandler(async (event) => {
  const user = await requireAuth(event)
  const { code } = await readValidatedBodyOrThrow(event, mfaCodeSchema)

  if (isMfaRequiredForRole(user.role, mfaPolicy())) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Conflict',
      message: 'ระดับสิทธิ์ของคุณบังคับใช้การยืนยันตัวตนสองขั้นตอน จึงปิดเองไม่ได้',
    })
  }

  consumeMfaAttempt(event, user.id)

  const result = await checkMfaCode(user.id, code, { allowBackup: true, requireEnabled: true })

  if (!result.ok) throw mfaCodeError(result.reason)

  resetMfaAttempts(user.id)

  await withTransaction(async (conn) => {
    await deleteMfa(user.id, conn)
    await writeAudit(conn, event, user, {
      action: 'mfa_disable',
      resource: 'user_mfa',
      resourceId: String(user.id),
      before: { enabled: true },
      after: null,
    })
  })

  logAuthEvent('warn', { event: 'mfa_disabled', userId: user.id, username: user.username })

  return { success: true }
})
