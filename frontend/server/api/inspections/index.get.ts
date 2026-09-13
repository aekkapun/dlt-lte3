import { inspectionListQuerySchema } from '#shared/schemas/inspection'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-5 — GET /api/inspections
 * แทน `InspectionController::actionIndex()` + `VehicleInspectionSearch::search()`
 */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.INSPECTION_VIEW)

  const params = getValidatedQueryOrThrow(event, inspectionListQuerySchema)

  return await listInspections(params)
})
