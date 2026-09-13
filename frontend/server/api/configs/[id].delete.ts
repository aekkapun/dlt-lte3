import { PERMISSIONS } from '#shared/rbac'
import { isAuthCriticalCode } from '#shared/schemas/config'
import { masterCodeIdSchema } from '#shared/schemas/master-code'

/**
 * M-7 — DELETE /api/configs/:id · แทน `ConfigController::actionDelete($id)`
 *
 * ⚠️ ห้ามลบ `A001` และ `A002` เด็ดขาด
 *    `AuthService::authenticate()` อ่านสองแถวนี้ก่อนทุกครั้งที่มีคน login
 *    ถ้าหายไประบบจะ login ไม่ได้ทั้งระบบทันที (models/AuthService.php:52-73)
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.CONFIG_MANAGE)

  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

  return await withTransaction(async (conn) => {
    const before = await findConfig(id, conn)

    if (!before) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found',
        message: 'ไม่พบการตั้งค่าที่ต้องการ',
      })
    }

    if (isAuthCriticalCode(before.code)) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Conflict',
        message: `ลบ ${before.code} ไม่ได้ เพราะระบบยืนยันตัวตนต้องใช้ค่านี้ — แก้ไขค่าแทนการลบ`,
      })
    }

    await deleteConfig(id, conn)

    await writeAudit(conn, event, user, {
      action: 'delete',
      resource: 'config',
      resourceId: String(id),
      before,
      after: null,
    })

    return { deleted: 1 }
  })
})
