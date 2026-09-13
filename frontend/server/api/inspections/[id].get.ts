import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-5 — GET /api/inspections/:id
 * แทน `InspectionController::actionView($id)`
 */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.INSPECTION_VIEW)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const item = await findInspection(id)

  if (!item) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ',
    })
  }

  return item
})
