import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'
import { createUploadLinkSchema } from '#shared/upload-link'

/**
 * POST /api/inspection-locations/:id/upload-link — สร้างลิงก์ หรือสร้างลิงก์ใหม่แทนลิงก์เดิม
 * ลิงก์เดิมใช้ไม่ได้ทันที · เปิดใช้งานและนับจำนวนรูปใหม่
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_UPDATE)
  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const input = await readValidatedBodyOrThrow(event, createUploadLinkSchema)

  return await withTransaction(async (conn) => {
    const location = await findInspectionLocation(id, conn)

    if (!location) {
      throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ' })
    }

    await assertLocationInScope(location, officeScopeOf(event, user), conn)

    if (!location.ref) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Conflict',
        message: 'ตรอ. นี้ยังไม่มีรหัสอ้างอิงรูปภาพ กรุณาบันทึกข้อมูลก่อน',
      })
    }

    const before = await findUploadLinkByLocation(id, conn)
    const after = await saveUploadLink(id, input.days, user.id, conn)

    await writeAudit(conn, event, user, {
      action: before ? 'update' : 'create',
      resource: 'location_upload_link',
      resourceId: String(id),
      before: auditSnapshot(before),
      after: { ...auditSnapshot(after), regenerated: Boolean(before), days: input.days },
    })

    setResponseStatus(event, before ? 200 : 201)
    setResponseHeader(event, 'Cache-Control', 'no-store')

    return { link: await toUploadLinkInfo(event, after, conn) }
  })
})
