import { z } from 'zod'

/**
 * Schema ของตาราง `uploads` — metadata ของไฟล์แนบ
 *
 * แปลงจาก Yii2 `models/Uploads.php:29-38`:
 *   [['file_name'], 'required'],
 *   [['upload_id'], 'integer'],
 *   [['ref'], 'string', 'max' => 100],
 *   [['file_name', 'real_filename'], 'string', 'max' => 150],
 */

/**
 * รูปแบบของ `ref` ที่ยอมรับได้
 *
 * ระบบเดิมสร้างด้วย `substr(Yii::$app->security->generateRandomString(), 5)`
 * ซึ่งได้อักขระในชุด base64url (`A-Za-z0-9_-`) ยาวประมาณ 27 ตัว
 * ค่านี้ถูกนำไปต่อเป็น **ชื่อโฟลเดอร์** จึงต้องบังคับรูปแบบอย่างเข้มงวด
 * ไม่งั้นจะเกิด path traversal (Phase 0 SEC-2)
 */
export const REF_PATTERN = /^[A-Za-z0-9_-]{4,64}$/

export const refSchema = z
  .string()
  .trim()
  .regex(REF_PATTERN, 'รหัสอ้างอิงไฟล์ไม่ถูกต้อง')

export const uploadSchema = z.object({
  upload_id: z.number().int(),
  ref: z.string(),
  file_name: z.string(),
  real_filename: z.string(),
  create_date: z.string().nullable(),
  /** URL สำหรับเรียกดูไฟล์ผ่าน API (ไม่ใช่ path บนดิสก์) */
  url: z.string(),
  thumbnailUrl: z.string(),
})

export const uploadIdSchema = z.coerce.number().int().positive()

export type Upload = z.infer<typeof uploadSchema>

/** นามสกุลไฟล์ภาพที่อนุญาต — ตรงกับ controllers/UploadSecurityTrait.php ฝั่ง Yii2 */
export const ALLOWED_IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'jfif',
  'png',
  'gif',
  'webp',
  'heic',
  'heif',
] as const

/** MIME ที่อนุญาต — ตรวจจาก magic bytes ของไฟล์จริง ไม่เชื่อค่าที่ client ส่งมา */
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
] as const

/** ขนาดสูงสุดต่อไฟล์ (ไบต์) */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/** จำนวนไฟล์สูงสุดต่อการอัปโหลดหนึ่งครั้ง */
export const MAX_UPLOAD_FILES = 20

/** ความกว้างของภาพย่อ — ค่าเดียวกับ `$image->resize(250)` ของระบบเดิม */
export const THUMBNAIL_WIDTH = 250

/**
 * รูปที่เบราว์เซอร์ทั่วไปแสดงได้ — ใช้กับแผนที่สาธารณะ
 * HEIC/HEIF แสดงได้เฉพาะ Safari และภาพย่อสร้างไม่ได้บนเซิร์ฟเวอร์นี้ จึงไม่แสดง
 */
export const PUBLIC_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp'] as const

export function isPublicImageFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return (PUBLIC_IMAGE_EXTENSIONS as readonly string[]).includes(ext)
}
