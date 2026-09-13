import { z } from 'zod'

/**
 * Zod schema สำหรับตาราง master code ที่มีโครงสร้าง (id, code, desc)
 * ใช้ร่วมกับ `type_check` และ `open_time`
 *
 * แปลงตรงจาก Yii2 rules() — models/TypeCheck.php:29-33 และ models/OpenTime.php:29-33
 *
 *   [['code'], 'integer'],
 *   [['desc'], 'string', 'max' => 255],
 *
 * ข้อสังเกตที่ต้องรักษาไว้ 100%:
 *  - ไม่มี rule `required` เลย → บันทึกเรคอร์ดที่ code และ desc ว่างทั้งคู่ได้
 *  - Yii2 validator ข้ามค่าว่าง (skipOnEmpty = true) → '' และ null ผ่าน validation เสมอ
 *  - `desc` นับความยาวด้วย mb_strlen (UTF-8) → อักษรไทย 1 ตัว = 1 หน่วย เท่ากับ String.length ใน JS
 *    (ต่างกันเฉพาะอักขระนอก BMP เช่น emoji ซึ่งคอลัมน์ charset utf8 3-byte เก็บไม่ได้อยู่แล้ว)
 */

/** ค่าที่ Yii2 ถือว่า "ว่าง" และข้าม validator ไป */
function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '')
}

/**
 * `code` — Yii2 `integer` validator
 * รับ integer, รับ numeric string ที่เป็นจำนวนเต็ม, ปฏิเสธทศนิยมและตัวอักษร
 */
export const masterCodeCodeSchema = z.unknown().transform((value, ctx): number | null => {
  if (isEmptyValue(value)) return null

  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Code ต้องเป็นจำนวนเต็ม' })
      return z.NEVER
    }
    return value
  }

  // Yii2 IntegerValidator ใช้ pattern /^\s*[+-]?\d+\s*$/
  if (typeof value !== 'string' || !/^\s*[+-]?\d+\s*$/.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Code ต้องเป็นจำนวนเต็ม' })
    return z.NEVER
  }

  return Number.parseInt(value.trim(), 10)
})

/** `desc` — Yii2 `string` validator, max 255 */
export const masterCodeDescSchema = z.unknown().transform((value, ctx): string | null => {
  if (isEmptyValue(value)) return null

  if (typeof value !== 'string') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Desc ต้องเป็นข้อความ' })
    return z.NEVER
  }

  // Yii2 นับความยาวด้วย mb_strlen (UTF-8) — เทียบเท่า String.length สำหรับอักขระใน BMP
  if (value.length > 255) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Desc ต้องยาวไม่เกิน 255 ตัวอักษร' })
    return z.NEVER
  }

  return value
})

/** payload สำหรับ create / update (เหมือนกันทั้งคู่ เพราะ Yii2 ไม่มี scenario แยก) */
export const masterCodeInputSchema = z.object({
  code: masterCodeCodeSchema,
  desc: masterCodeDescSchema,
})

/** รูปแบบข้อมูลที่คืนออกจาก API */
export const masterCodeSchema = z.object({
  id: z.number().int(),
  code: z.number().int().nullable(),
  desc: z.string().nullable(),
})

/** id ที่มาจาก path param */
export const masterCodeIdSchema = z.coerce
  .number({ invalid_type_error: 'id ต้องเป็นตัวเลข' })
  .int('id ต้องเป็นจำนวนเต็ม')
  .positive('id ต้องมากกว่า 0')

/** payload ของ bulk delete — Yii2 ส่งมาเป็น string คั่นด้วยจุลภาค (`pks`) */
export const masterCodeBulkDeleteSchema = z.object({
  ids: z
    .array(masterCodeIdSchema)
    .min(1, 'ต้องเลือกอย่างน้อย 1 รายการ')
    .max(500, 'ลบได้สูงสุด 500 รายการต่อครั้ง'),
})

export type MasterCodeInput = z.infer<typeof masterCodeInputSchema>
export type MasterCode = z.infer<typeof masterCodeSchema>
export type MasterCodeBulkDelete = z.infer<typeof masterCodeBulkDeleteSchema>
