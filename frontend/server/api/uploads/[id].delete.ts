import { uploadIdSchema } from '#shared/schemas/upload'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-9 — DELETE /api/uploads/:id
 * แทน `LocationController::actionDeletefileAjax()`
 *
 * แก้ Phase 0 SEC-6 — ระบบเดิมรับ `key` จาก POST แล้วลบทันทีโดยไม่ตรวจอะไรเลย
 * ไล่เลข key ก็ลบรูปของ ตรอ. รายอื่นได้ทั้งระบบ
 *
 * ที่นี่ต้อง: มีสิทธิ์ `upload:delete` · ไฟล์ต้องผูกกับ ตรอ. ที่มีอยู่จริง ·
 * และ ตรอ. นั้นต้องอยู่ในขอบเขตสำนักงานของผู้ใช้
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.UPLOAD_DELETE)

  const id = getValidatedRouteParamOrThrow(event, 'id', uploadIdSchema)

  return await withTransaction(async (conn) => {
    const upload = await findUpload(id, conn)

    if (!upload) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบไฟล์ที่ต้องการลบ',
      })
    }

    // ตรวจข้อมูลจริงแล้วพบไฟล์กำพร้า 80 แถว (ref ไม่ตรงกับ ตรอ. ใดเลย)
    // กรณีนั้น assertRefInScope จะโยน 404 — ต้องใช้สคริปต์เก็บกวาดที่ผู้ดูแลระบบรันเอง
    await assertRefInScope(upload.ref, officeScopeOf(event, user), conn)

    await deleteUpload(upload, conn)

    await writeAudit(conn, event, user, {
      action: 'delete',
      resource: 'uploads',
      resourceId: String(upload.upload_id),
      before: upload,
      after: null,
    })

    return { deleted: 1 }
  })
})
