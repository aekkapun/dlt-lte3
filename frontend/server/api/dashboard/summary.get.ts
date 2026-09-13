import { PERMISSIONS } from '#shared/rbac'

/**
 * M-8 — GET /api/dashboard/summary
 * แทน `SiteController::actionAdmin()` ซึ่ง render `views/site/index-admin.php`
 * พร้อม ArrayDataProvider ของสถิติแยกตามประเภทรถ
 */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.DASHBOARD_VIEW)

  const [byTypeCheck, stats] = await Promise.all([countByTypeCheck(), getInspectionStats()])

  return { byTypeCheck, stats }
})
