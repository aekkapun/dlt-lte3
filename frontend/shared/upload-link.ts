import { z } from 'zod'

/**
 * ลิงก์ให้ ตรอ. อัปโหลดรูปเอง — ค่าคงที่ ชนิดข้อมูล และตรรกะที่ใช้ทั้งฝั่ง server และหน้าเว็บ
 */

/** ระยะเวลาเปิดลิงก์ที่เจ้าหน้าที่เลือกได้ (วัน) */
export const UPLOAD_LINK_DAY_OPTIONS = [1, 3, 7, 14, 30] as const
export type UploadLinkDays = (typeof UPLOAD_LINK_DAY_OPTIONS)[number]
export const UPLOAD_LINK_DEFAULT_DAYS: UploadLinkDays = 7

/** จำนวนรูปสูงสุดต่อการสร้างลิงก์หนึ่งครั้ง — กันการใช้ลิงก์อัปโหลดไม่จำกัด */
export const UPLOAD_LINK_MAX_UPLOADS = 30

/** รูปแบบลิงก์: <id>.<nonce 22 ตัว>.<ลายเซ็น 32 ตัว> */
export const UPLOAD_LINK_TOKEN_PATTERN = /^([1-9]\d{0,9})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{32})$/

export type UploadLinkStatus = 'active' | 'disabled' | 'expired' | 'full'

export const UPLOAD_LINK_STATUS_LABEL: Record<UploadLinkStatus, string> = {
  active: 'เปิดรับรูป',
  disabled: 'ปิดอยู่',
  expired: 'หมดอายุ',
  full: 'ครบจำนวนแล้ว',
}

/** ลำดับความสำคัญ: ปิด > หมดอายุ > ครบจำนวน > เปิด */
export function uploadLinkStatus(link: {
  enabled: boolean
  expired: boolean
  uploadCount: number
  maxUploads: number
}): UploadLinkStatus {
  if (!link.enabled) return 'disabled'
  if (link.expired) return 'expired'
  if (link.uploadCount >= link.maxUploads) return 'full'
  return 'active'
}

const daysSchema = z.coerce
  .number({ invalid_type_error: 'ระยะเวลาไม่ถูกต้อง' })
  .int('ระยะเวลาไม่ถูกต้อง')
  .refine((d) => (UPLOAD_LINK_DAY_OPTIONS as readonly number[]).includes(d), {
    message: `เลือกได้ ${UPLOAD_LINK_DAY_OPTIONS.join(', ')} วัน`,
  })

/** สร้างลิงก์ หรือสร้างลิงก์ใหม่แทนลิงก์เดิม */
export const createUploadLinkSchema = z.object({
  days: daysSchema.default(UPLOAD_LINK_DEFAULT_DAYS),
})

/** เปิด/ปิด หรือต่ออายุลิงก์ */
export const updateUploadLinkSchema = z
  .object({
    enabled: z.boolean().optional(),
    days: daysSchema.optional(),
  })
  .refine((v) => v.enabled !== undefined || v.days !== undefined, {
    message: 'ต้องระบุ enabled หรือ days',
  })

export type CreateUploadLinkInput = z.infer<typeof createUploadLinkSchema>
export type UpdateUploadLinkInput = z.infer<typeof updateUploadLinkSchema>

/** ข้อมูลลิงก์ที่เจ้าหน้าที่เห็น */
export interface UploadLinkInfo {
  id: number
  url: string
  status: UploadLinkStatus
  enabled: boolean
  /** วินาทีจนหมดอายุ — ติดลบเมื่อหมดอายุแล้ว (คำนวณในฐานข้อมูล ไม่ขึ้นกับ timezone) */
  expiresInSeconds: number
  uploadCount: number
  maxUploads: number
  /** วินาทีนับจากรูปล่าสุดที่ ตรอ. อัปโหลด — null เมื่อยังไม่มี */
  lastUploadSecondsAgo: number | null
  /** รูปทั้งหมดที่เคยอัปโหลดผ่านลิงก์ของ ตรอ. นี้ รวมลิงก์ก่อนหน้า */
  totalLinkUploads: number
}

export interface PublicLinkPhoto {
  id: number
  thumbnailUrl: string
  url: string
  /** อัปโหลดผ่านลิงก์ — ลบได้ */
  mine: boolean
}

/** ข้อมูลที่หน้าอัปโหลดของ ตรอ. เห็น */
export interface PublicUploadLinkView {
  status: UploadLinkStatus
  location: { name: string | null; address: string | null } | null
  expiresInSeconds: number
  remaining: number
  maxUploads: number
  photos: PublicLinkPhoto[]
}
