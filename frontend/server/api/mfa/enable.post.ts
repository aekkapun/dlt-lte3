import { mfaCodeSchema } from '#shared/schemas/mfa'

/**
 * POST /api/mfa/enable — ยืนยันรหัสแรกจากแอป แล้วเปิดใช้ MFA
 *
 * คืนรหัสสำรอง 8 ชุด **ครั้งเดียว** — ในฐานข้อมูลเก็บเฉพาะ hash
 * ถ้าอยู่ในขั้นเข้าสู่ระบบ จะเข้าสู่ระบบสมบูรณ์ทันทีหลังเปิดใช้
 */
export default defineApiHandler(async (event) => {
  const { code } = await readValidatedBodyOrThrow(event, mfaCodeSchema)

  const loggedIn = await getAuthUser(event)
  const session = await useAppSession(event)
  const pending = loggedIn ? null : await requirePending(event)

  if (pending && !pending.setup) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'ไม่อยู่ในขั้นตอนตั้งค่า' })
  }

  const actor = loggedIn ?? (await findActiveAuthUser(pending!.uid))

  if (!actor) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'กรุณาเข้าสู่ระบบใหม่' })
  }

  consumeMfaAttempt(event, actor.id)

  if (pending) {
    await session.update({ pending: { ...pending, attempts: pending.attempts + 1 } })
  }

  // รหัสแรกต้องมาจากแอป Authenticator เท่านั้น เพื่อยืนยันว่าสแกน QR สำเร็จจริง
  const result = await checkMfaCode(actor.id, code, { allowBackup: false, requireEnabled: false })

  if (!result.ok) {
    logAuthEvent('warn', { event: 'mfa_enable_failed', userId: actor.id, reason: result.reason })
    throw mfaCodeError(result.reason)
  }

  resetMfaAttempts(actor.id)

  const backupCodes = generateBackupCodes()
  const hashes = await hashBackupCodes(backupCodes)

  await withTransaction(async (conn) => {
    await enableMfa(actor.id, hashes, result.step!, conn)
    await writeAudit(conn, event, actor, {
      action: 'mfa_enable',
      resource: 'user_mfa',
      resourceId: String(actor.id),
      before: null,
      after: { enabled: true, backupCodes: backupCodes.length },
    })
  })

  if (pending) {
    await promoteSession(event, { uid: actor.id, gatewayToken: pending.gatewayToken, mfaVerified: true })
  } else {
    await session.update({ mfaVerified: true })
  }

  logAuthEvent('info', { event: 'mfa_enabled', userId: actor.id, username: actor.username })

  return { user: actor, backupCodes }
})
