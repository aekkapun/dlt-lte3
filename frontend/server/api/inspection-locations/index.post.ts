import { inspectionLocationInputSchema } from '#shared/schemas/inspection-location'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-6 — POST /api/inspection-locations
 *
 * แทน `LocationController::actionCreate()` ซึ่งในระบบเดิม **ใช้งานไม่ได้**
 * เพราะโค้ดถูก comment ทิ้งทั้งบล็อกแล้ว `return $this->render('line')`
 * ไปยัง view ที่ไม่มีอยู่จริง (Phase 0 ภาคผนวก A)
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_CREATE)
  const input = await readValidatedBodyOrThrow(event, inspectionLocationInputSchema)

  const scope = officeScopeOf(event, user)

  // M-11 — เจ้าหน้าที่สร้างข้อมูลได้เฉพาะในพื้นที่ที่สำนักงานของตนรับผิดชอบ
  if (scope !== null) {
    const office = await resolveResponsibleOffice(input.loc_code)

    if (office !== scope) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message: 'พื้นที่ที่เลือกไม่ได้อยู่ในความรับผิดชอบของสำนักงานคุณ',
      })
    }
  }

  return await withTransaction(async (conn) => {
    const created = await createInspectionLocation(input, conn)

    await writeAudit(conn, event, user, {
      action: 'create',
      resource: 'inspection_location',
      resourceId: String(created.id),
      before: null,
      after: created,
    })

    setResponseStatus(event, 201)

    return created
  })
})
