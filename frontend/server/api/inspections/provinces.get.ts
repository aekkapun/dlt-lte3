/**
 * M-4 — GET /api/inspections/provinces
 * รายชื่อจังหวัดที่มีข้อมูล ตรอ. สำหรับตัวกรองบนแผนที่
 *
 * เปิดสาธารณะเช่นเดียวกับ /api/inspections/map (ดูหมายเหตุในไฟล์นั้น)
 */
export default defineApiHandler(async (event) => {
  consumeRateLimit(`provinces:${getClientIp(event)}`, { limit: 60, windowMs: 60_000 })

  return { provinces: await listProvinces() }
})
