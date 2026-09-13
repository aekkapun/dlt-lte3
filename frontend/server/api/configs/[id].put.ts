import { PERMISSIONS } from '#shared/rbac'
import { configInputSchema } from '#shared/schemas/config'
import { masterCodeIdSchema } from '#shared/schemas/master-code'

/** M-7 — PUT /api/configs/:id · แทน `ConfigController::actionUpdate($id)` */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.CONFIG_MANAGE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const input = await readValidatedBodyOrThrow(event, configInputSchema)

  return await withTransaction(async (conn) => {
    const before = await findConfig(id, conn)

    if (!before) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบการตั้งค่าที่ต้องการ',
      })
    }

    // ตรวจทั้งรหัสเดิมและรหัสใหม่ — กันการเปลี่ยนรหัสหนีการตรวจ
    assertAuthConfigChangeAllowed(event, input, before.code)

    if (input.code && input.code !== before.code) {
      const duplicate = await findConfigByCode(input.code, conn)

      if (duplicate && duplicate.id !== id) {
        throw createError({
          statusCode: 409,
          statusMessage: 'Conflict',
          message: `มีการตั้งค่ารหัส ${input.code} อยู่แล้ว`,
        })
      }
    }

    const after = await updateConfig(id, input, conn)

    await writeAudit(conn, event, user, {
      action: 'update',
      resource: 'config',
      resourceId: String(id),
      before,
      after,
    })

    logAuthConfigChange(event, user.username, after.code ?? before.code, before.value, after.value)

    return after
  })
})
