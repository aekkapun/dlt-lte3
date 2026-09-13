import { inspectionLocationInputSchema } from '#shared/schemas/inspection-location'
import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'

/** M-6 — PUT /api/inspection-locations/:id · แทน `LocationController::actionUpdate($id)` */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_UPDATE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const input = await readValidatedBodyOrThrow(event, inspectionLocationInputSchema)

  const scope = officeScopeOf(event, user)

  return await withTransaction(async (conn) => {
    const before = await findInspectionLocation(id, conn)

    if (!before) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ',
      })
    }

    // ต้องอยู่ในขอบเขตทั้งค่าเดิมและค่าใหม่
    // ถ้าตรวจแค่ค่าเดิม เจ้าหน้าที่จะย้ายข้อมูลออกไปสำนักงานอื่นแล้วเข้าไม่ถึงอีก
    // ถ้าตรวจแค่ค่าใหม่ ก็จะแก้ข้อมูลของสำนักงานอื่นแล้วดึงเข้ามาเป็นของตนได้
    await assertLocationInScope(before, scope, conn)
    await assertLocationInScope({ loc_code: input.loc_code }, scope, conn)

    await updateInspectionLocation(id, input, conn)

    const after = await findInspectionLocation(id, conn)

    await writeAudit(conn, event, user, {
      action: 'update',
      resource: 'inspection_location',
      resourceId: String(id),
      before,
      after,
    })

    return after
  })
})
