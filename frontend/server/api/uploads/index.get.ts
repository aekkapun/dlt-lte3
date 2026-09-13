import { refSchema } from '#shared/schemas/upload'
import { PERMISSIONS } from '#shared/rbac'
import { z } from 'zod'

/** M-9 — GET /api/uploads?ref=... · แทน `getInitialPreview()` ของระบบเดิม */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_VIEW)

  const { ref } = getValidatedQueryOrThrow(event, z.object({ ref: refSchema }))

  // ตรวจว่า ref นี้ผูกกับ ตรอ. ที่อยู่ในขอบเขตของผู้ใช้ (โยน 404 ถ้าไม่ใช่)
  await assertRefInScope(ref, officeScopeOf(event, user))

  return { uploads: await listUploads(ref) }
})
