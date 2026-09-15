import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/**
 * GET /api/inspection-locations/:id/upload-link — สถานะลิงก์ให้ ตรอ. อัปโหลดรูปเอง
 * เจ้าหน้าที่ที่แก้ไข ตรอ. นี้ได้เท่านั้น (ตรวจขอบเขตสำนักงาน)
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_UPDATE)
  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

  const location = await findInspectionLocation(id)

  if (!location) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ' })
  }

  await assertLocationInScope(location, officeScopeOf(event, user))

  const row = await findUploadLinkByLocation(id)

  setResponseHeader(event, 'Cache-Control', 'no-store')

  return {
    canCreate: Boolean(location.ref),
    link: row ? await toUploadLinkInfo(event, row) : null,
  }
})
