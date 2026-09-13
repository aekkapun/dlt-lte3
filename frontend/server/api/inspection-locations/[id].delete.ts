import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-6 — DELETE /api/inspection-locations/:id
 * แทน `LocationController::actionDelete($id)`
 *
 * ลบข้อมูล + แถวใน `uploads` + ไฟล์บนดิสก์ ภายใน transaction เดียว
 * ระบบเดิมทำสามขั้นแยกกันโดยไม่มี transaction จึงเหลือข้อมูลค้างได้เมื่อขั้นใดล้มเหลว
 *
 * M-11 — สิทธิ์ `location:delete` มีเฉพาะหัวหน้างานขึ้นไป
 * เจ้าหน้าที่ระดับปฏิบัติลบไม่ได้ เพราะการลบพา รูปภาพทั้งหมดไปด้วยและย้อนกลับไม่ได้
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_DELETE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

  return await withTransaction(async (conn) => {
    const before = await findInspectionLocation(id, conn)

    if (!before) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ',
      })
    }

    await assertLocationInScope(before, officeScopeOf(event, user), conn)

    const uploads = before.ref ? await listUploads(before.ref, conn) : []

    await deleteInspectionLocation(before, conn)

    await writeAudit(conn, event, user, {
      action: 'delete',
      resource: 'inspection_location',
      resourceId: String(id),
      before: { ...before, uploads },
      after: null,
    })

    return { deleted: 1, deletedFiles: uploads.length }
  })
})
