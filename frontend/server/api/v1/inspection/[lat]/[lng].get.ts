import { NEARBY_DEFAULT_LIMIT, NEARBY_DEFAULT_RADIUS_KM, legacyLatSchema, legacyLngSchema } from '#shared/external-api'

/**
 * GET /api/v1/inspection/:lat/:lng — รูปแบบเดียวกับ route เดิมของ Express
 *
 * คืน **array** ของ ตรอ. สถานะ "ปกติ" ในรัศมี 50 กม. ใกล้สุด 20 แห่ง พร้อม `distance_km`
 * เพื่อให้ระบบที่เรียก route เดิมย้ายมาได้โดยแก้แค่ URL และเพิ่ม header `X-API-Key`
 *
 * ต่างจากเดิม: ไม่มี `permit_idno` / `permit_name` / `coordinates` ในผลลัพธ์
 * และ `photos` เป็น array ของรูปที่มี URL เต็ม (คอลัมน์ photos เดิมว่างทุกแถว)
 * ระบบใหม่ควรใช้ /api/v1/inspections/nearby ที่กำหนดรัศมีและจำนวนได้
 */
export default defineApiHandler(async (event) => {
  requireApiClient(event)

  const lat = getValidatedRouteParamOrThrow(event, 'lat', legacyLatSchema)
  const lng = getValidatedRouteParamOrThrow(event, 'lng', legacyLngSchema)

  setResponseHeader(event, 'Cache-Control', 'private, max-age=300')

  return findNearbyInspections(
    { lat, lng, radius_km: NEARBY_DEFAULT_RADIUS_KM, limit: NEARBY_DEFAULT_LIMIT },
    publicBaseUrl(event),
  )
})
