import { MAX_UPLOAD_FILES, REF_PATTERN, type Upload } from '#shared/schemas/upload'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-9 — POST /api/uploads (multipart/form-data)
 *
 * แทน `LocationController::actionUploadAjax()` / `actionUploadimg()`
 *
 * แก้ Phase 0 SEC-2 ครบทั้งสามชั้น:
 *  1. ต้องเข้าสู่ระบบ (ระบบเดิมไม่ตรวจอะไรเลย)
 *  2. `ref` ต้องตรง pattern **และต้องมีข้อมูล ตรอ. ที่ใช้ ref นี้อยู่จริง**
 *     ระบบเดิมรับ ref อะไรก็ได้จาก POST แล้วต่อเป็น path ทันที → path traversal
 *  3. ตรวจชนิดไฟล์จาก magic bytes และเก็บไว้นอก document root
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.UPLOAD_CREATE)

  const parts = await readMultipartFormData(event)

  if (!parts || parts.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'ไม่พบข้อมูลที่ส่งมา',
    })
  }

  const refPart = parts.find((p) => p.name === 'ref' && !p.filename)
  const ref = refPart?.data.toString('utf8').trim() ?? ''

  if (!REF_PATTERN.test(ref)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'รหัสอ้างอิงไฟล์ไม่ถูกต้อง',
    })
  }

  // M-11 — ref ต้องผูกกับ ตรอ. ที่มีอยู่จริงและอยู่ในพื้นที่ที่สำนักงานของตนรับผิดชอบ
  await assertRefInScope(ref, officeScopeOf(event, user))

  const files = parts.filter((p) => p.filename && p.data.length > 0)

  if (files.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'ไม่พบไฟล์ที่อัปโหลด',
    })
  }

  if (files.length > MAX_UPLOAD_FILES) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: `อัปโหลดได้ครั้งละไม่เกิน ${MAX_UPLOAD_FILES} ไฟล์`,
    })
  }

  return await withTransaction(async (conn) => {
    const saved: Upload[] = []

    for (const file of files) {
      saved.push(
        await saveUpload(
          ref,
          { originalName: file.filename ?? 'image', data: file.data },
          conn,
        ),
      )
    }

    await writeAudit(conn, event, user, {
      action: 'create',
      resource: 'uploads',
      resourceId: saved.map((s) => s.upload_id).join(','),
      before: null,
      after: saved.map((s) => ({ upload_id: s.upload_id, ref: s.ref, file_name: s.file_name })),
    })

    setResponseStatus(event, 201)

    return { uploads: saved }
  })
})
