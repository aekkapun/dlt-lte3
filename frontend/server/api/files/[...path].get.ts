import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { PHOTO_DIR, THUMBNAIL_DIR } from '~~/server/utils/storage'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-9 — GET /api/files/photo/:ref/:file  และ  /api/files/photo/:ref/thumbnail/:file
 *
 * เป็นทางเดียวที่เข้าถึงไฟล์แนบได้ — ไฟล์จริงอยู่นอก document root
 * ต่างจากระบบเดิมที่วางไว้ใน `web/photo/` แล้วให้ web server เสิร์ฟตรง
 * ซึ่งแปลว่าไฟล์ทุกไฟล์เข้าถึงได้โดยไม่ต้อง login และ .php ที่หลุดเข้าไปจะถูกรัน
 *
 * ⚠️ ขณะนี้ต้องเข้าสู่ระบบก่อนดูรูป
 *    ระบบเดิมเปิดให้ทุกคนเข้าถึง (เพราะเป็น static file) แต่หน้าที่ใช้รูปเหล่านี้
 *    (`location/view`) ต้อง login อยู่แล้ว จึงถือว่าไม่กระทบผู้ใช้จริง
 *    ถ้าต้องการให้รูปแสดงบนแผนที่สาธารณะ ให้ผ่อนเงื่อนไขที่บรรทัด requirePermission บรรทัดเดียว
 */
export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_VIEW)

  const segments = getRouterParam(event, 'path')?.split('/').filter(Boolean) ?? []

  // รองรับสองรูปแบบ: photo/<ref>/<file> และ photo/<ref>/thumbnail/<file>
  const isThumbnail = segments.length === 4 && segments[2] === THUMBNAIL_DIR
  const isOriginal = segments.length === 3

  if (segments[0] !== PHOTO_DIR || (!isOriginal && !isThumbnail)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบไฟล์ที่ต้องการ',
    })
  }

  const ref = segments[1]!
  const fileName = isThumbnail ? segments[3]! : segments[2]!

  // M-11 — ไฟล์ต้องผูกกับ ตรอ. ที่อยู่ในขอบเขตของผู้ใช้
  // ถ้าไม่ตรวจ เจ้าหน้าที่ที่รู้ ref ของสำนักงานอื่นจะเปิดดูรูปได้
  await assertRefInScope(ref, officeScopeOf(event, user))

  // ทั้งสองฟังก์ชันตรวจรูปแบบ ref/ชื่อไฟล์ และยืนยันว่า path ยังอยู่ใต้ราก storage
  const absolutePath = resolveStoredFile(ref, fileName, isThumbnail)

  if (!(await fileExists(absolutePath))) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบไฟล์ที่ต้องการ',
    })
  }

  const extension = extname(fileName).replace('.', '')

  setResponseHeaders(event, {
    // ภาพย่อที่สร้างเองเป็น JPEG เสมอ ส่วนต้นฉบับใช้ชนิดตามนามสกุลจริง
    'Content-Type': isThumbnail ? 'image/jpeg' : contentTypeFor(extension),
    'Content-Disposition': 'inline',
    // ห้ามเบราว์เซอร์เดาชนิดไฟล์เอง
    'X-Content-Type-Options': 'nosniff',
    // ไฟล์ผูกกับสิทธิ์ผู้ใช้ จึงแคชได้เฉพาะในเครื่องผู้ใช้ ไม่ใช่ที่ proxy กลาง
    'Cache-Control': 'private, max-age=3600',
  })

  return await readFile(absolutePath)
})
