import { z } from 'zod'

/**
 * GET /api/inspections/:id/photos — รูปของจุดบนแผนที่สาธารณะ
 *
 * **เปิดสาธารณะ** เช่นเดียวกับ /api/inspections/map
 * รูปมาจากข้อมูลที่เจ้าหน้าที่บันทึก จับคู่ด้วยพิกัดและชื่อ — ไม่มั่นใจจะคืนรายการว่าง
 */
const idSchema = z.coerce.number().int().positive()

export default defineApiHandler(async (event) => {
  consumeRateLimit(`inspection-photos:${getClientIp(event)}`, { limit: 120, windowMs: 60_000 })

  const id = getValidatedRouteParamOrThrow(event, 'id', idSchema)

  setHeader(event, 'Cache-Control', 'public, max-age=300')

  return findInspectionPhotos(id)
})
