import { z } from 'zod'
import { paginationQuerySchema } from './pagination'

/**
 * Schema ของตาราง `config` — คู่ key/value ของการตั้งค่าระบบ
 *
 * แปลงตรงจาก Yii2 `models/Config.php:28-35`:
 *   [['code'],  'string', 'max' => 5],
 *   [['desc'],  'string', 'max' => 120],
 *   [['value'], 'string', 'max' => 150],
 *
 * ไม่มี rule `required` เลย เช่นเดียวกับ master code อื่น ๆ
 *
 * ⚠️ ตารางนี้ควบคุมการยืนยันตัวตนของทั้งระบบ:
 *    - `A001` = เปิด/ปิด SSO ('N' = ใช้รหัสผ่านในเครื่อง, ค่าอื่นทั้งหมด = ใช้ SSO)
 *    - `A002` = URL ของ SSO API
 *    ผู้ที่แก้สองแถวนี้ได้ = ยึดระบบ login ได้ทั้งหมด (Phase 0 SEC-1)
 *    ทุก endpoint จึงจำกัดเฉพาะผู้ดูแลระบบ และบันทึก audit log ทุกครั้ง
 */

/** รหัสของการตั้งค่าที่กระทบระบบยืนยันตัวตน — ต้องยืนยันเพิ่มก่อนแก้ */
export const AUTH_CRITICAL_CONFIG_CODES = ['A001', 'A002'] as const

function optionalText(max: number, label: string) {
  return z
    .union([z.string({ invalid_type_error: `${label}ต้องเป็นข้อความ` }), z.null()])
    .optional()
    .transform((v, ctx): string | null => {
      if (v === null || v === undefined) return null
      if (v.trim() === '') return null
      if (v.length > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label}ต้องยาวไม่เกิน ${max} ตัวอักษร`,
        })
        return z.NEVER
      }
      return v
    })
}

export const configInputSchema = z.object({
  code: optionalText(5, 'รหัส'),
  desc: optionalText(120, 'คำอธิบาย'),
  value: optionalText(150, 'ค่า'),
})

export const configSchema = configInputSchema.extend({
  id: z.number().int(),
})

export const configFilterSchema = z.object({
  id: z.string().trim().optional(),
  code: z.string().optional(),
  desc: z.string().optional(),
  value: z.string().optional(),
})

export const configListQuerySchema = paginationQuerySchema.merge(configFilterSchema)

export type ConfigInput = z.infer<typeof configInputSchema>
export type ConfigItem = z.infer<typeof configSchema>
export type ConfigListQuery = z.infer<typeof configListQuerySchema>

/** ตรวจว่ารหัสนี้กระทบระบบยืนยันตัวตนหรือไม่ */
export function isAuthCriticalCode(code: string | null): boolean {
  if (!code) return false
  return (AUTH_CRITICAL_CONFIG_CODES as readonly string[]).includes(code.trim().toUpperCase())
}
