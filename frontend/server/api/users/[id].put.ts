import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { USER_STATUS, userUpdateSchema } from '#shared/schemas/user'
import { PERMISSIONS, ROLES } from '#shared/rbac'

/**
 * M-11 — PUT /api/users/:id · กำหนดระดับสิทธิ์และสถานะของผู้ใช้
 *
 * แก้ได้เฉพาะ `role` และ `status` — ฟิลด์อื่นถูกเขียนทับจาก SSO ทุกครั้งที่ login
 */
export default defineApiHandler(async (event) => {
  const actor = await requirePermission(event, PERMISSIONS.USER_MANAGE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const input = await readValidatedBodyOrThrow(event, userUpdateSchema)

  return await withTransaction(async (conn) => {
    const before = await findUser(id, conn)

    if (!before) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบผู้ใช้ที่ต้องการ',
      })
    }

    const losesAdmin =
      before.role >= ROLES.ADMIN &&
      (input.role < ROLES.ADMIN || input.status !== USER_STATUS.ACTIVE)

    if (losesAdmin) {
      const remaining = await countActiveAdmins(ROLES.ADMIN, conn)

      // กันไม่ให้ระบบเหลือผู้ดูแลระบบเป็นศูนย์ ซึ่งจะเข้าไปแก้คืนไม่ได้อีกเลย
      if (remaining <= 1) {
        throw createError({
          statusCode: 409,
          statusMessage: 'Conflict',
          message: 'ต้องมีผู้ดูแลระบบที่ใช้งานได้อย่างน้อย 1 บัญชีเสมอ',
        })
      }

      // ป้องกันการลดสิทธิ์ตัวเองโดยไม่ตั้งใจระหว่างแก้ข้อมูลคนอื่น
      if (actor.id === id) {
        throw createError({
          statusCode: 409,
          statusMessage: 'Conflict',
          message: 'ไม่สามารถลดสิทธิ์หรือปิดใช้งานบัญชีของตนเองได้ กรุณาให้ผู้ดูแลระบบคนอื่นดำเนินการ',
        })
      }
    }

    await updateUserAccess(id, input, conn)

    const after = await findUser(id, conn)

    await writeAudit(conn, event, actor, {
      action: 'update',
      resource: 'user',
      resourceId: String(id),
      before: { role: before.role, status: before.status },
      after: { role: input.role, status: input.status },
    })

    // การเปลี่ยนสิทธิ์เป็นเหตุการณ์ที่ต้องตรวจสอบย้อนหลังได้เสมอ
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        ip: getClientIp(event),
        event: 'user_access_changed',
        actor: actor.username,
        targetUserId: id,
        targetUsername: before.username,
        roleFrom: before.role,
        roleTo: input.role,
        statusFrom: before.status,
        statusTo: input.status,
      }),
    )

    return after
  })
})
