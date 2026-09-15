/**
 * GET /api/upload-links/:token — ข้อมูลหน้าอัปโหลดรูปของ ตรอ.
 *
 * **เปิดสาธารณะ** ผู้ถือลิงก์ที่ถูกต้องเท่านั้นที่เห็นข้อมูล
 * ลิงก์ผิด ถูกแทนที่ หรือไม่มีอยู่ ตอบ 404 เหมือนกันทุกกรณี — ไม่บอกว่ามีลิงก์ id นี้หรือไม่
 */
export default defineApiHandler(async (event) => {
  consumeRateLimit(`upload-link-view:${getClientIp(event)}`, { limit: 60, windowMs: 60_000 })

  setUploadLinkHeaders(event)

  const token = getRouterParam(event, 'token') ?? ''
  const link = await resolveUploadLink(token)

  if (!link) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ลิงก์ไม่ถูกต้อง หรือถูกยกเลิกแล้ว กรุณาติดต่อเจ้าหน้าที่ขนส่ง',
    })
  }

  return buildPublicUploadLinkView(link)
})
