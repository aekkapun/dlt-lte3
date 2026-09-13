import { PERMISSIONS } from '#shared/rbac'

/** M-11 — GET /api/users/offices · ตัวเลือกสำนักงานสำหรับตัวกรองหน้าจัดการผู้ใช้ */
export default defineApiHandler(async (event) => {
  await requirePermission(event, PERMISSIONS.USER_MANAGE)

  return { offices: await listUserOffices() }
})
