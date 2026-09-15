import { masterCodeIdSchema } from '#shared/schemas/master-code'
import { PERMISSIONS } from '#shared/rbac'
import { UPLOAD_LINK_DEFAULT_DAYS, updateUploadLinkSchema } from '#shared/upload-link'

/**
 * PATCH /api/inspection-locations/:id/upload-link — เปิด/ปิดลิงก์ หรือต่ออายุ
 *
 * เปิดลิงก์ที่หมดอายุแล้วโดยไม่ระบุ days → ต่ออายุตามค่าเริ่มต้นให้อัตโนมัติ
 * ไม่งั้นเจ้าหน้าที่กดเปิดแล้วลิงก์ยังใช้ไม่ได้
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_UPDATE)
  const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
  const input = await readValidatedBodyOrThrow(event, updateUploadLinkSchema)

  return await withTransaction(async (conn) => {
    const location = await findInspectionLocation(id, conn)

    if (!location) {
      throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ' })
    }

    await assertLocationInScope(location, officeScopeOf(event, user), conn)

    const before = await findUploadLinkByLocation(id, conn)

    if (!before) {
      throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ยังไม่ได้สร้างลิงก์สำหรับ ตรอ. นี้' })
    }

    const changes = { ...input }
    if (changes.enabled === true && changes.days === undefined && Number(before.expires_in_seconds) <= 0) {
      changes.days = UPLOAD_LINK_DEFAULT_DAYS
    }

    const after = (await updateUploadLink(id, changes, user.id, conn))!

    await writeAudit(conn, event, user, {
      action: 'update',
      resource: 'location_upload_link',
      resourceId: String(id),
      before: auditSnapshot(before),
      after: { ...auditSnapshot(after), changes },
    })

    setResponseHeader(event, 'Cache-Control', 'no-store')

    return { link: await toUploadLinkInfo(event, after, conn) }
  })
})
