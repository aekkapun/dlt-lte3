import { z } from 'zod'
import { paginationQuerySchema } from './pagination'

/**
 * Schema ของตาราง `inspection_location` — ข้อมูล ตรอ. ที่เจ้าหน้าที่บันทึกเอง
 *
 * แปลงตรงจาก Yii2 `models/InspectionLocation.php:44-55`:
 *
 *   [['lat', 'lng'], 'number'],
 *   [['name','addr','loc_code','type_check','opentime','opentime_etc','google_place'], 'required'],
 *   [['permit_name'], 'string'],
 *   [['lic_no','exp_date','tambon','amphur','province','province_ab','tel','type_check'], 'string', 'max' => 120],
 *   [['exp_year','exp_re'], 'string', 'max' => 50],
 *   [['name','addr','photos','ref','google_place'], 'string', 'max' => 255],
 *   [['loc_code'], 'string', 'max' => 10],
 *
 * ข้อสังเกตที่ต้องรักษาไว้:
 *  - `type_check` ปรากฏทั้งใน required และ max 120 → บังคับกรอกและยาวไม่เกิน 120
 *  - `opentime` และ `opentime_etc` เป็น required แต่ **ไม่มี rule ชนิดหรือความยาว** ใน Yii2
 *    จึงอ้างอิงความยาวจากคอลัมน์จริงแทน (char(10) และ varchar(120))
 *    ข้อมูลจริงยาวสูงสุด 2 และ 104 ตัวอักษรตามลำดับ
 *  - `coordinates` มีอยู่ในฟอร์มเดิมแต่ **ไม่อยู่ใน rules()** จึงไม่ใช่ safe attribute
 *    `load()` ของ Yii2 ไม่เคยรับค่านี้ — ที่นี่จึงไม่รับเช่นกัน (ค่า lat/lng มาจาก MapPicker โดยตรง)
 *  - `ref` ถูกสร้างฝั่ง server เสมอ ไม่รับจาก client
 */

/** ข้อความที่บังคับกรอก พร้อมความยาวสูงสุด */
function requiredText(max: number, label: string) {
  return z
    .string({ required_error: `กรุณากรอก${label}`, invalid_type_error: `${label}ต้องเป็นข้อความ` })
    .trim()
    .min(1, `กรุณากรอก${label}`)
    .max(max, `${label}ต้องยาวไม่เกิน ${max} ตัวอักษร`)
}

/** ข้อความที่ไม่บังคับ — '' และ null เก็บเป็น NULL เหมือน Yii2 */
function optionalText(max: number | null, label: string) {
  const base = z.string({ invalid_type_error: `${label}ต้องเป็นข้อความ` })
  const withMax = max === null ? base : base.max(max, `${label}ต้องยาวไม่เกิน ${max} ตัวอักษร`)

  return z
    .union([withMax, z.null()])
    .optional()
    .transform((v) => {
      if (v === null || v === undefined) return null
      const trimmed = v.trim()
      return trimmed === '' ? null : v
    })
}

/** พิกัด — Yii2 `number` validator, ไม่บังคับกรอก */
function coordinate(label: string, min: number, max: number) {
  return z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((value, ctx): number | null => {
      if (value === null || value === undefined) return null
      if (typeof value === 'string' && value.trim() === '') return null

      const n = typeof value === 'number' ? value : Number(value.trim())

      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label}ต้องเป็นตัวเลข` })
        return z.NEVER
      }

      if (n < min || n > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label}ต้องอยู่ระหว่าง ${min} ถึง ${max}`,
        })
        return z.NEVER
      }

      return n
    })
}

export const inspectionLocationInputSchema = z.object({
  // required ตาม rules() เดิม
  name: requiredText(255, 'ชื่อสถานตรวจสภาพรถ'),
  addr: requiredText(255, 'รายละเอียดที่ตั้ง'),
  loc_code: requiredText(10, 'ตำบล อำเภอ จังหวัด'),
  type_check: requiredText(120, 'ประเภทรถที่รับตรวจสภาพ'),
  // ความยาวอ้างอิงจากคอลัมน์จริง: opentime = char(10), opentime_etc = varchar(120)
  // `sql_mode` ของเซิร์ฟเวอร์มี STRICT_TRANS_TABLES → ค่าที่ยาวเกินจะ **error** ไม่ใช่ตัดทิ้ง
  // จึงต้องกำหนดให้ตรงกับคอลัมน์ ไม่ใช่ปล่อยตามที่ `rules()` ของ Yii2 (ซึ่งไม่ได้ระบุไว้เลย)
  opentime: requiredText(10, 'วัน-เวลาทำการ'),
  opentime_etc: requiredText(120, 'รายละเอียดวัน-เวลาทำการเพิ่มเติม'),
  google_place: requiredText(255, 'ตำแหน่งสถานที่'),

  // ไม่บังคับ
  lic_no: optionalText(120, 'เลขที่ใบอนุญาต'),
  exp_date: optionalText(120, 'วันสิ้นอายุ'),
  exp_year: optionalText(50, 'ปีสิ้นอายุ'),
  exp_re: optionalText(50, 'การต่ออายุ'),
  tambon: optionalText(120, 'ตำบล'),
  amphur: optionalText(120, 'อำเภอ'),
  province: optionalText(120, 'จังหวัด'),
  province_ab: optionalText(120, 'เขตที่รับผิดชอบ'),
  tel: optionalText(120, 'เบอร์โทร'),
  permit_name: optionalText(null, 'ผู้ได้รับใบอนุญาต'),

  // ขอบเขตพิกัดครอบคลุมประเทศไทยแบบกว้าง เผื่อข้อมูลชายแดน
  lat: coordinate('ละติจูด', 5, 21),
  lng: coordinate('ลองจิจูด', 96, 106),
})

export const inspectionLocationSchema = inspectionLocationInputSchema.extend({
  id: z.number().int(),
  /** รหัสอ้างอิงโฟลเดอร์รูปภาพ — สร้างฝั่ง server */
  ref: z.string().nullable(),
  photos: z.string().nullable(),
})

/** ตัวกรอง — ตรงกับ `InspectionLocationSearch::rules()` */
export const INSPECTION_LOCATION_LIKE_FILTERS = [
  'lic_no',
  'exp_date',
  'exp_year',
  'exp_re',
  'name',
  'addr',
  'tambon',
  'amphur',
  'province',
  'province_ab',
  'loc_code',
  'tel',
  'type_check',
  'permit_name',
] as const

const likeShape = Object.fromEntries(
  INSPECTION_LOCATION_LIKE_FILTERS.map((key) => [key, z.string().optional()]),
) as Record<(typeof INSPECTION_LOCATION_LIKE_FILTERS)[number], z.ZodOptional<z.ZodString>>

export const inspectionLocationFilterSchema = z.object({
  id: z.string().trim().optional(),
  lat: z.string().trim().optional(),
  lng: z.string().trim().optional(),
  ...likeShape,
  /** ตัวกรองลัด — `coords` ยังไม่มีพิกัดที่ใช้ได้ · `photos` ยังไม่มีรูป */
  missing: z.enum(['coords', 'photos']).optional().catch(undefined),
})

export const inspectionLocationListQuerySchema = paginationQuerySchema.merge(
  inspectionLocationFilterSchema,
)

export type InspectionLocationInput = z.infer<typeof inspectionLocationInputSchema>
export type InspectionLocation = z.infer<typeof inspectionLocationSchema>
export type InspectionLocationListQuery = z.infer<typeof inspectionLocationListQuerySchema>

/** ข้อมูลประกอบที่ join มาให้เพื่อแสดงผล (ไม่ได้อยู่ในตารางเดียวกัน) */
export interface InspectionLocationWithRelations extends InspectionLocation {
  locFullDesc: string | null
  typeCheckDesc: string | null
  openTimeDesc: string | null
  photoCount: number
  coverThumbnailUrl: string | null
}
