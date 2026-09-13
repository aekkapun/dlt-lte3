import { inspectionLocationListQuerySchema } from '#shared/schemas/inspection-location'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-6 — GET /api/inspection-locations · แทน `LocationController::actionIndex()`
 * M-11 — เจ้าหน้าที่เห็นเฉพาะพื้นที่ที่สำนักงานของตนรับผิดชอบ
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_VIEW)

  const params = getValidatedQueryOrThrow(event, inspectionLocationListQuerySchema)

  return await listInspectionLocations(params, officeScopeOf(event, user))
})
