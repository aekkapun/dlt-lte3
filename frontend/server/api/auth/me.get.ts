import { ROLES, permissionsOf, roleLabel } from '#shared/rbac'

/**
 * คืนข้อมูลผู้ใช้ปัจจุบันจาก JWT — ใช้ hydrate Pinia store ตอนโหลดหน้า
 *
 * ส่ง permission ที่คำนวณแล้วไปด้วย เพื่อให้ client ซ่อน/แสดงเมนูได้ถูกต้อง
 * โดยไม่ต้องมี matrix สองชุดที่หลุดจากกัน — **แต่การบังคับใช้จริงยังอยู่ฝั่ง server เท่านั้น**
 */
export default defineApiHandler(async (event) => {
  const user = await getAuthUser(event)
  const role = user?.role ?? ROLES.GUEST

  return {
    user,
    role,
    roleLabel: user ? roleLabel(role) : 'ผู้เยี่ยมชม',
    permissions: permissionsOf(role),
  }
})
