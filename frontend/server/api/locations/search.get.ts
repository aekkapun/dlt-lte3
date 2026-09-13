import { tabtLocationSearchSchema } from '#shared/schemas/inspection'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-3 — GET /api/locations/search?q=...
 * แทน `LocationController::actionSearch()`
 *
 * ระบบเดิมไม่มีการตรวจสิทธิ์ ทำให้ใครก็ดึงรายชื่อพื้นที่ทั้งประเทศได้ (Phase 0 SEC-1)
 * ที่นี่จำกัดเฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบแล้ว เพราะใช้เป็น dropdown ในหน้าจัดการเท่านั้น
 */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.LOCATION_VIEW)

  const { q } = getValidatedQueryOrThrow(event, tabtLocationSearchSchema)

  return { results: await searchTabtLocations(q) }
})
