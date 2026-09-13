import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/**
 * POST /api/users/:id/mfa-reset — ผู้ดูแลระบบรีเซ็ต MFA ให้ผู้ใช้ที่ทำมือถือหายและไม่มีรหัสสำรอง
 *
 * หลังรีเซ็ต ถ้าระดับสิทธิ์ของผู้ใช้บังคับ MFA จะต้องตั้งค่าใหม่ในการเข้าสู่ระบบครั้งถัดไป
 * บันทึก audit log ว่าใครรีเซ็ตให้ใครเสมอ
 */
export default defineApiHandler(async (event) => {
  const actor = await requirePermission(event, PERMISSIONS.USER_MANAGE)
  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

  const target = await findUser(id)

  if (!target) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบผู้ใช้ที่ต้องการ' })
  }

  const before = await findMfa(id)

  if (!before) {
    return { success: true, changed: false }
  }

  await withTransaction(async (conn) => {
    await deleteMfa(id, conn)
    await writeAudit(conn, event, actor, {
      action: 'mfa_reset',
      resource: 'user_mfa',
      resourceId: String(id),
      before: { enabled: before.enabled, username: target.username },
      after: null,
    })
  })

  logAuthEvent('warn', {
    ip: getClientIp(event),
    event: 'mfa_reset_by_admin',
    actorId: actor.id,
    actor: actor.username,
    targetId: id,
    target: target.username,
  })

  return { success: true, changed: true }
})
