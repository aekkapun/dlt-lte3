import { isPublicImageFile } from '#shared/schemas/upload'

/**
 * POST /api/upload-links/:token/photos (multipart/form-data, ไฟล์เดียวต่อคำขอ)
 *
 * **เปิดสาธารณะ** ให้ ตรอ. อัปโหลดรูปผ่านลิงก์ที่เจ้าหน้าที่ส่งให้
 *  - ลิงก์ต้องถูกต้อง เปิดอยู่ ยังไม่หมดอายุ และยังไม่ครบจำนวน (ล็อกแถวลิงก์เพื่อนับให้ถูก)
 *  - ตำแหน่งเก็บรูปมาจากลิงก์เท่านั้น ไม่รับ `ref` จากผู้ส่ง
 *  - ตรวจชนิดจากเนื้อไฟล์ และรับเฉพาะภาพที่แสดงบนเว็บได้ (JPG, PNG, WEBP, GIF)
 *  - จำกัดอัตราต่อ IP และต่อลิงก์ · บันทึก audit log อ้างอิงเจ้าหน้าที่ผู้สร้างลิงก์
 */
export default defineApiHandler(async (event) => {
  const ip = getClientIp(event)
  consumeRateLimit(`upload-link-post-ip:${ip}`, { limit: 40, windowMs: 10 * 60_000 })

  setUploadLinkHeaders(event)

  const token = getRouterParam(event, 'token') ?? ''
  const parsed = parseUploadLinkToken(token)
  if (!parsed) throw uploadLinkNotFound()

  consumeRateLimit(`upload-link-post:${parsed.id}`, { limit: 60, windowMs: 10 * 60_000 })

  // ตรวจลิงก์ก่อนอ่านไฟล์ — ลิงก์ผิดหรือปิดแล้วไม่ต้องรับไฟล์ขนาดใหญ่เข้ามา
  const precheck = await resolveUploadLink(token)
  if (!precheck) throw uploadLinkNotFound()
  assertLinkStatus(statusOfLink(precheck), [])

  const parts = await readMultipartFormData(event)
  const files = (parts ?? []).filter((p) => p.filename && p.data.length > 0)

  if (files.length !== 1) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'ส่งรูปได้ครั้งละ 1 รูป',
    })
  }

  const file = files[0]!
  const detected = detectImage(file.data, file.filename ?? 'image')

  if (!isPublicImageFile(`image.${detected.extension}`)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'รองรับเฉพาะรูป JPG, PNG, WEBP และ GIF',
    })
  }

  return await withTransaction(async (conn) => {
    const link = await resolveUploadLink(token, conn, true)
    if (!link) throw uploadLinkNotFound()

    assertLinkStatus(statusOfLink(link), [])

    if (!link.location_ref) throw uploadLinkNotFound()

    const upload = await saveUpload(
      link.location_ref,
      { originalName: file.filename ?? 'image', data: file.data },
      conn,
    )

    await recordLinkUpload(Number(link.id), upload.upload_id, conn)

    await writeAudit(conn, event, linkActor(link), {
      action: 'create',
      resource: 'uploads',
      resourceId: String(upload.upload_id),
      before: null,
      after: {
        upload_id: upload.upload_id,
        ref: upload.ref,
        file_name: upload.file_name,
        via: 'upload-link',
        link_id: Number(link.id),
        location_id: Number(link.location_id),
      },
    })

    const publicPhoto = toPublicLinkPhoto(upload.upload_id, true)

    setResponseStatus(event, 201)

    return {
      // รูปแบบเดียวกับ /api/uploads เพื่อใช้ usePhotoUpload ร่วมกัน แต่ URL เป็นแบบสาธารณะ
      uploads: [{ ...upload, url: publicPhoto.url, thumbnailUrl: publicPhoto.thumbnailUrl }],
      remaining: Math.max(0, Number(link.max_uploads) - Number(link.upload_count) - 1),
    }
  })
})
