import { z } from 'zod'
import { paginationQuerySchema } from './pagination'

/**
 * Schema ของตาราง `vehicle_inspection` และ `tabt_location`
 *
 * แปลงตรงจาก Yii2:
 *   - models/VehicleInspection.php:40-49       (rules)
 *   - models/VehicleInspectionSearch.php:18-25 (filter)
 *   - controllers/LocationController.php:173-194 (actionSearch)
 */

/** คอลัมน์ที่ VehicleInspectionSearch ใช้เป็น LIKE filter (`safe` ทั้งหมด) */
export const INSPECTION_LIKE_FILTERS = [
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
  'tel',
  'type_check',
  'permit_name',
] as const

export type InspectionLikeFilter = (typeof INSPECTION_LIKE_FILTERS)[number]

const likeFilterShape = Object.fromEntries(
  INSPECTION_LIKE_FILTERS.map((key) => [key, z.string().optional()]),
) as Record<InspectionLikeFilter, z.ZodOptional<z.ZodString>>

export const inspectionFilterSchema = z.object({
  /**
   * Yii2: [['id'], 'integer'] และ [['lat','lng'], 'number']
   * ถ้า validate ไม่ผ่าน `search()` จะคืนข้อมูลทั้งหมดโดยไม่กรองเลย
   * (models/VehicleInspectionSearch.php:53-57) จึงรับเป็น string ดิบไว้ก่อน
   */
  id: z.string().trim().optional(),
  lat: z.string().trim().optional(),
  lng: z.string().trim().optional(),
  ...likeFilterShape,
})

export const inspectionListQuerySchema = paginationQuerySchema.merge(inspectionFilterSchema)

export const inspectionSchema = z.object({
  id: z.number().int(),
  lic_no: z.string().nullable(),
  exp_date: z.string().nullable(),
  exp_year: z.string().nullable(),
  exp_re: z.string().nullable(),
  name: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  addr: z.string().nullable(),
  tambon: z.string().nullable(),
  amphur: z.string().nullable(),
  province: z.string().nullable(),
  province_ab: z.string().nullable(),
  tel: z.string().nullable(),
  type_check: z.string().nullable(),
  permit_name: z.string().nullable(),
})

/** จุดบนแผนที่ — ส่งเฉพาะฟิลด์ที่หน้าแผนที่ใช้จริง ไม่ส่งข้อมูลผู้รับใบอนุญาตออกไป */
export const inspectionMapPointSchema = z.object({
  id: z.number().int(),
  name: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  address: z.string(),
  tel: z.string().nullable(),
  type_check: z.string().nullable(),
  province: z.string().nullable(),
  /** วัน-เวลาทำการ (ข้อความจากข้อมูลนำเข้า) */
  open_time: z.string().nullable(),
})

/** รูปของสถานตรวจสภาพรถที่แสดงบนแผนที่สาธารณะ */
export interface InspectionPublicPhoto {
  id: number
  thumbnailUrl: string
  url: string
}

export interface InspectionPhotosResponse {
  photos: InspectionPublicPhoto[]
  /** id ของข้อมูลที่เจ้าหน้าที่บันทึก — ใช้ลิงก์ไปหน้าแก้ไขสำหรับผู้มีสิทธิ์ */
  locationId: number | null
  match: 'name' | null
}

/** query ของหน้าแผนที่ */
export const inspectionMapQuerySchema = z.object({
  province: z.string().trim().optional(),
  type_check: z.string().trim().optional(),
  /** ค้นจากชื่อหรือที่อยู่ */
  q: z.string().trim().optional(),
})

/** ค้นตำบล/อำเภอ/จังหวัด จาก tabt_location */
export const tabtLocationSearchSchema = z.object({
  q: z.string().trim().min(1, 'กรุณาระบุคำค้น').max(100),
})

export const tabtLocationOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
})

export type Inspection = z.infer<typeof inspectionSchema>
export type InspectionMapPoint = z.infer<typeof inspectionMapPointSchema>
export type InspectionListQuery = z.infer<typeof inspectionListQuerySchema>
export type InspectionMapQuery = z.infer<typeof inspectionMapQuerySchema>
export type TabtLocationOption = z.infer<typeof tabtLocationOptionSchema>
