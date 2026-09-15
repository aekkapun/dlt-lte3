import { uploadIdSchema } from '#shared/schemas/upload'

/**
 * DELETE /api/upload-links/:token/photos/:uploadId
 *
 * **เปิดสาธารณะ** ให้ ตรอ. ลบรูปที่อัปโหลดผิด — ลบได้เฉพาะรูปที่อัปโหลดผ่านลิงก์ของ ตรอ. นี้
 * รูปที่เจ้าหน้าที่อัปโหลดลบผ่านลิงก์ไม่ได้ · ลิงก์ที่ปิดหรือหมดอายุลบไม่ได้
 * การลบไม่คืนโควตาจำนวนรูป เพื่อไม่ให้ใช้ลิงก์อัปโหลดวนได้ไม่จำกัด
 */
export default defineApiHandler(async (event) => {
  consumeRateLimit(`upload-link-delete:${getClientIp(event)}`, { limit: 40, windowMs: 10 * 60_000 })

  setUploadLinkHeaders(event)

  const token = getRouterParam(event, 'token') ?? ''
  const uploadId = getValidatedRouteParamOrThrow(event, 'uploadId', uploadIdSchema)

  return await withTransaction(async (conn) => {
    const link = await resolveUploadLink(token, conn, true)
    if (!link) throw uploadLinkNotFound()

    assertLinkStatus(statusOfLink(link), ['full'])

    const upload = await findUpload(uploadId, conn)

    if (!upload || upload.ref !== link.location_ref || !(await isLinkUpload(Number(link.id), uploadId, conn))) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบรูปที่อัปโหลดผ่านลิงก์นี้',
      })
    }

    await deleteUpload(upload, conn)

    await writeAudit(conn, event, linkActor(link), {
      action: 'delete',
      resource: 'uploads',
      resourceId: String(upload.upload_id),
      before: { ...upload, via: 'upload-link', link_id: Number(link.id), location_id: Number(link.location_id) },
      after: null,
    })

    return { deleted: 1 }
  })
})
