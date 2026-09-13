import { PERMISSIONS } from '#shared/rbac'
import { configListQuerySchema } from '#shared/schemas/config'

/** M-7 — GET /api/configs · แทน `ConfigController::actionIndex()` */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.CONFIG_MANAGE)

  const params = getValidatedQueryOrThrow(event, configListQuerySchema)

  return await listConfigs(params)
})
