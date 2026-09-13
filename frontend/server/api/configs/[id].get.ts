import { PERMISSIONS } from '#shared/rbac'
import { masterCodeIdSchema } from '#shared/schemas/master-code'

/** M-7 — GET /api/configs/:id · แทน `ConfigController::actionView($id)` */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.CONFIG_MANAGE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const item = await findConfig(id)

  if (!item) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบการตั้งค่าที่ต้องการ',
    })
  }

  return item
})
