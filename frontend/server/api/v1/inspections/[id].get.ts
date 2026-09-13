import { z } from 'zod'

/**
 * GET /api/v1/inspections/:id — รายละเอียด ตรอ. หนึ่งแห่ง พร้อมรูป
 *
 * รูปมาจากข้อมูลที่เจ้าหน้าที่บันทึกและจับคู่ได้ด้วยชื่อกับพิกัด ถ้าไม่มั่นใจจะเป็นรายการว่าง
 * URL ของรูปเป็นแบบเต็มและเปิดได้โดยไม่ต้องใช้ API key
 */
const idSchema = z.coerce.number().int().positive()

export default defineApiHandler(async (event) => {
  requireApiClient(event)

  const id = getValidatedRouteParamOrThrow(event, 'id', idSchema)
  const detail = await findPublicInspectionDetail(id, publicBaseUrl(event))

  if (!detail) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบสถานตรวจสภาพรถที่ต้องการ' })
  }

  setResponseHeader(event, 'Cache-Control', 'private, max-age=300')

  return detail
})
