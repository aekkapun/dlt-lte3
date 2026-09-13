import { inspectionMapQuerySchema } from '#shared/schemas/inspection'

/**
 * M-4 — GET /api/inspections/map
 * แทน `InspectionController::actionAllMap()`
 *
 * ⚠️ **endpoint นี้เปิดสาธารณะ ไม่ต้องเข้าสู่ระบบ**
 *
 * เหตุผล: ในระบบ Yii2 เดิม `inspection/all-map` และ `inspection/find` ไม่มี AccessControl
 * จึงเข้าถึงได้โดยไม่ต้อง login อยู่แล้ว การใส่ auth ตอนนี้จะเปลี่ยนพฤติกรรมที่ประชาชนใช้อยู่
 *
 * ยังรอคำตอบคำถามข้อ 11.5 ว่าตั้งใจให้เป็นเช่นนั้นหรือไม่
 * ถ้าคำตอบคือ "ต้อง login" → เพิ่มบรรทัดเดียว: `await requirePermission(event, PERMISSIONS.INSPECTION_VIEW)`
 *
 * มาตรการชดเชยระหว่างรอคำตอบ:
 *  - service คืนเฉพาะฟิลด์ที่หน้าแผนที่ใช้ ไม่ส่ง `permit_name` (ชื่อผู้ได้รับใบอนุญาต) ออกไป
 *  - จำกัดอัตราการเรียกต่อ IP กันการดูดข้อมูลทั้งชุด
 */
export default defineApiHandler(async (event) => {
  consumeRateLimit(`map:${getClientIp(event)}`, { limit: 60, windowMs: 60_000 })

  const filter = getValidatedQueryOrThrow(event, inspectionMapQuerySchema)

  const points = await listMapPoints(filter)

  return { points, count: points.length }
})
