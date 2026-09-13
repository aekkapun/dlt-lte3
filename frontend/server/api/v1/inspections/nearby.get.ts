import { nearbyQuerySchema } from '#shared/external-api'

/**
 * GET /api/v1/inspections/nearby?lat=&lng=&radius_km=&limit=
 *
 * ตรอ. ที่เปิดให้บริการ (สถานะ "ปกติ") ใกล้พิกัดที่ระบุ สำหรับระบบภายนอก เช่น DLT One App
 * ต้องส่ง API key ใน header `X-API-Key` · ค่าเริ่มต้น รัศมี 50 กม. สูงสุด 20 แห่ง
 * แต่ละแห่งมี `photos` (URL เต็ม) — ว่างเมื่อไม่มีรูปหรือจับคู่ไม่ได้
 */
export default defineApiHandler(async (event) => {
  requireApiClient(event)

  const input = getValidatedQueryOrThrow(event, nearbyQuerySchema)
  const items = await findNearbyInspections(input, publicBaseUrl(event))

  setResponseHeader(event, 'Cache-Control', 'private, max-age=300')

  return {
    items,
    meta: {
      lat: input.lat,
      lng: input.lng,
      radius_km: input.radius_km,
      limit: input.limit,
      count: items.length,
    },
  }
})
