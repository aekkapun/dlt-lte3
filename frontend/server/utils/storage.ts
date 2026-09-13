import { mkdir, rm, stat } from 'node:fs/promises'
import { resolve, sep, join } from 'node:path'
import { ALLOWED_IMAGE_EXTENSIONS, REF_PATTERN } from '#shared/schemas/upload'

/**
 * จัดการ path ของไฟล์แนบ
 *
 * **ไฟล์อยู่นอก public directory** — ต่างจากระบบ Yii2 เดิมที่เก็บไว้ใน `web/photo/`
 * ซึ่งอยู่ใน document root ทำให้อัปโหลด .php ได้แล้วเรียกรันทันที (Phase 0 SEC-2)
 *
 * การเข้าถึงไฟล์ต้องผ่าน `server/api/files/[...path].get.ts` ซึ่งตรวจสิทธิ์ก่อนเสมอ
 *
 * ทุกฟังก์ชันที่รับค่าจากภายนอกจะตรวจว่า path ที่ได้ยังอยู่ใต้ราก storage จริง
 * เพื่อกัน path traversal แม้จะมีการตรวจ pattern มาก่อนหน้าแล้วก็ตาม
 */

/** โฟลเดอร์ย่อยของรูปภาพ ตรอ. — ชื่อเดียวกับ `InspectionLocation::UPLOAD_FOLDER` เดิม */
export const PHOTO_DIR = 'photo'

/** โฟลเดอร์ภาพย่อภายในแต่ละ ref */
export const THUMBNAIL_DIR = 'thumbnail'

/** รากของ storage — ตั้งผ่าน NUXT_STORAGE_ROOT */
export function getStorageRoot(): string {
  const { storageRoot } = useRuntimeConfig()
  return resolve(storageRoot || './storage')
}

/**
 * ประกอบ path แล้วยืนยันว่าผลลัพธ์ยังอยู่ใต้ base จริง
 * โยน error ถ้าหลุดออกไป (เช่นมี `..` แทรกเข้ามา)
 */
export function safeJoin(base: string, ...segments: string[]): string {
  const target = resolve(base, ...segments)
  const normalizedBase = base.endsWith(sep) ? base : base + sep

  if (target !== resolve(base) && !target.startsWith(normalizedBase)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'เส้นทางไฟล์ไม่ถูกต้อง',
    })
  }

  return target
}

/** ตรวจรูปแบบ ref ก่อนนำไปใช้เป็นชื่อโฟลเดอร์ */
export function assertValidRef(ref: string): string {
  if (!REF_PATTERN.test(ref)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'รหัสอ้างอิงไฟล์ไม่ถูกต้อง',
    })
  }
  return ref
}

/** โฟลเดอร์ของ ref หนึ่ง ๆ */
export function photoDirFor(ref: string): string {
  assertValidRef(ref)
  return safeJoin(getStorageRoot(), PHOTO_DIR, ref)
}

/** path ของไฟล์ต้นฉบับ */
export function photoPathFor(ref: string, fileName: string): string {
  return safeJoin(photoDirFor(ref), sanitizeFileName(fileName))
}

/** path ของภาพย่อ */
export function thumbnailPathFor(ref: string, fileName: string): string {
  return safeJoin(photoDirFor(ref), THUMBNAIL_DIR, sanitizeFileName(fileName))
}

/**
 * ชื่อไฟล์ที่ปลอดภัย — ยอมรับเฉพาะชื่อที่ระบบสร้างเอง
 * (hex 32 ตัว + จุด + นามสกุลภาพที่อยู่ใน whitelist)
 *
 * การจำกัดนามสกุลที่นี่เป็นการป้องกันซ้อนชั้น: ถึงแม้ไฟล์จะถูกเสิร์ฟผ่าน API
 * ที่กำหนด Content-Type เองอยู่แล้ว แต่ถ้าวันหนึ่งมีคนตั้ง web server
 * ให้ชี้ตรงมาที่โฟลเดอร์ storage ชื่อไฟล์อย่าง `<hex>.php` จะกลายเป็นสคริปต์ที่รันได้ทันที
 */
const SAFE_FILE_NAME = new RegExp(`^[a-f0-9]{32}\\.(?:${ALLOWED_IMAGE_EXTENSIONS.join('|')})$`)

export function sanitizeFileName(fileName: string): string {
  if (!SAFE_FILE_NAME.test(fileName)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'ชื่อไฟล์ไม่ถูกต้อง',
    })
  }
  return fileName
}

/** สร้างโฟลเดอร์ของ ref พร้อมโฟลเดอร์ภาพย่อ */
export async function ensurePhotoDir(ref: string): Promise<string> {
  const dir = photoDirFor(ref)
  // 0o755 — ไม่มีเหตุผลให้ผู้ใช้อื่นบนเครื่องเขียนไฟล์ในโฟลเดอร์นี้ (เดิมใช้ 0777)
  await mkdir(join(dir, THUMBNAIL_DIR), { recursive: true, mode: 0o755 })
  return dir
}

/** ลบทั้งโฟลเดอร์ของ ref */
export async function removePhotoDir(ref: string): Promise<void> {
  await rm(photoDirFor(ref), { recursive: true, force: true })
}

/** ตรวจว่าไฟล์มีอยู่จริงและอ่านได้ */
export async function fileExists(path: string): Promise<boolean> {
  try {
    const info = await stat(path)
    return info.isFile()
  } catch {
    return false
  }
}

/** สร้าง ref ใหม่ — base64url 32 ตัวอักษร เข้ากับ REF_PATTERN */
export function generateRef(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString('base64url')
}

/** สร้างชื่อไฟล์ใหม่จากค่าที่ระบบสุ่มเองทั้งหมด */
export function generateFileName(extension: string): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return `${Buffer.from(bytes).toString('hex')}.${extension.toLowerCase()}`
}
