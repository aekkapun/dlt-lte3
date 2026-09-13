import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { z } from 'zod'
import { isPublicImageFile, uploadIdSchema } from '#shared/schemas/upload'

/**
 * GET /api/public/photos/:uploadId[?size=thumb] — รูปสถานตรวจสภาพรถสำหรับแผนที่สาธารณะ
 *
 * ระบบ Yii2 เดิมเสิร์ฟรูปทุกไฟล์เป็น static file สาธารณะ (`web/photo/`)
 * ที่นี่เปิดสาธารณะเฉพาะ **รูปภาพ** ที่ผูกกับข้อมูล ตรอ. ที่มีอยู่จริง และอ่านผ่าน path ที่ตรวจแล้วเท่านั้น
 * (PDF / HEIC / ไฟล์ที่ไม่ผูกกับ ตรอ. → 404)
 */
const querySchema = z.object({ size: z.enum(['thumb', 'full']).default('full') })

export default defineApiHandler(async (event) => {
  consumeRateLimit(`public-photo:${getClientIp(event)}`, { limit: 600, windowMs: 60_000 })

  const id = getValidatedRouteParamOrThrow(event, 'id', uploadIdSchema)
  const { size } = getValidatedQueryOrThrow(event, querySchema)

  const notFound = () =>
    createError({ statusCode: 404, statusMessage: 'Not Found', message: 'ไม่พบรูปที่ต้องการ' })

  const upload = await findUpload(id)

  if (!upload || !isPublicImageFile(upload.real_filename)) throw notFound()

  // ต้องผูกกับ ตรอ. ที่มีอยู่จริง — ไม่จำกัดขอบเขตสำนักงานเพราะเป็นข้อมูลสาธารณะ
  try {
    await assertRefInScope(upload.ref, null)
  } catch {
    throw notFound()
  }

  const wantThumb = size === 'thumb'
  let path = resolveStoredFile(upload.ref, upload.real_filename, wantThumb)
  let isThumb = wantThumb

  // ภาพย่อสร้างไม่สำเร็จในบางไฟล์ — ใช้ต้นฉบับแทน
  if (wantThumb && !(await fileExists(path))) {
    path = resolveStoredFile(upload.ref, upload.real_filename, false)
    isThumb = false
  }

  if (!(await fileExists(path))) throw notFound()

  setResponseHeaders(event, {
    'Content-Type': isThumb ? 'image/jpeg' : contentTypeFor(extname(upload.real_filename).slice(1)),
    'Content-Disposition': 'inline',
    'X-Content-Type-Options': 'nosniff',
    // รูปไม่เปลี่ยน (ชื่อไฟล์สุ่มใหม่ทุกครั้งที่อัปโหลด) — ให้ proxy กลางแคชได้
    'Cache-Control': 'public, max-age=86400',
  })

  return await readFile(path)
})
