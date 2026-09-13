import { userListQuerySchema } from '#shared/schemas/user'
import { PERMISSIONS } from '#shared/rbac'

/** M-11 — GET /api/users · รายชื่อผู้ใช้พร้อมระดับสิทธิ์ */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.USER_MANAGE)

  const params = getValidatedQueryOrThrow(event, userListQuerySchema)

  return await listUsers(params)
})
