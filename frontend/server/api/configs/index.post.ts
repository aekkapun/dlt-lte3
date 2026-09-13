import { PERMISSIONS } from '#shared/rbac'
import { configInputSchema } from '#shared/schemas/config'

/** M-7 — POST /api/configs · แทน `ConfigController::actionCreate()` */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.CONFIG_MANAGE)
  const input = await readValidatedBodyOrThrow(event, configInputSchema)

  assertAuthConfigChangeAllowed(event, input)

  return await withTransaction(async (conn) => {
    if (input.code) {
      const duplicate = await findConfigByCode(input.code, conn)

      if (duplicate) {
        throw createError({
          statusCode: 409,
          statusMessage: 'Conflict',
          message: `มีการตั้งค่ารหัส ${input.code} อยู่แล้ว`,
        })
      }
    }

    const created = await createConfig(input, conn)

    await writeAudit(conn, event, user, {
      action: 'create',
      resource: 'config',
      resourceId: String(created.id),
      before: null,
      after: created,
    })

    logAuthConfigChange(event, user.username, created.code, null, created.value)

    setResponseStatus(event, 201)

    return created
  })
})
