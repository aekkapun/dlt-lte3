import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/** M-6 — GET /api/inspection-locations/:id · แทน `LocationController::actionView($id)` */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_VIEW)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const item = await findInspectionLocation(id)

  if (!item) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ',
    })
  }

  // M-11 — กัน IDOR: เจ้าหน้าที่เดา id เพื่อดูข้อมูลของสำนักงานอื่นไม่ได้
  await assertLocationInScope(item, officeScopeOf(event, user))

  const photos = item.ref ? await listUploads(item.ref) : []

  return { ...item, photos: undefined, uploads: photos }
})
