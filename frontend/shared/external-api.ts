import { z } from 'zod'
import { provinceLabel } from './province'

/**
 * API สำหรับระบบภายนอก (เช่น DLT One App) — /api/v1/*
 *
 * แทน route เดิมของ Express: `GET /inspection/:lat/:lng`
 * ความต่างที่ตั้งใจ:
 *  - ไม่ใช้ `SELECT *` — ไม่ส่ง `permit_idno` (เลขประจำตัวผู้ได้รับใบอนุญาต) และ `permit_name` ออกไป
 *  - ใช้สูตร haversine แทน `acos(...)` ซึ่งคืน NULL เมื่อพิกัดตรงกับร้านพอดี (ปัดเศษแล้วเกิน 1)
 *  - กรองด้วยกรอบสี่เหลี่ยมก่อน เพื่อใช้ index `idx_vi_coords` แทนการคำนวณระยะทุกแถว
 *  - ตรวจค่าพารามิเตอร์ และไม่นับจุดที่ใช้พิกัดค่าเริ่มต้นของระบบเดิม (กลางกรุงเทพฯ)
 */

/** สถานะที่ถือว่ายังเปิดให้บริการ — เหมือน route เดิม */
export const ACTIVE_INSPECTION_STATUS = 'ปกติ'

export const NEARBY_DEFAULT_RADIUS_KM = 50
export const NEARBY_MAX_RADIUS_KM = 100
export const NEARBY_DEFAULT_LIMIT = 20
export const NEARBY_MAX_LIMIT = 50

const latSchema = z.coerce
  .number({ invalid_type_error: 'lat ต้องเป็นตัวเลข' })
  .min(-90, 'lat ต้องอยู่ระหว่าง -90 ถึง 90')
  .max(90, 'lat ต้องอยู่ระหว่าง -90 ถึง 90')

const lngSchema = z.coerce
  .number({ invalid_type_error: 'lng ต้องเป็นตัวเลข' })
  .min(-180, 'lng ต้องอยู่ระหว่าง -180 ถึง 180')
  .max(180, 'lng ต้องอยู่ระหว่าง -180 ถึง 180')

/**
 * z.coerce แปลง '' เป็น 0 — แปลงค่าว่างเป็น undefined ก่อน
 * ไม่งั้น `?lat=` จะกลายเป็นพิกัด 0 แทนที่จะแจ้งว่าไม่ถูกต้อง
 */
const emptyToUndefined = (value: unknown) =>
  value === undefined || value === null || String(value).trim() === '' ? undefined : value

const required = <S extends z.ZodTypeAny>(schema: S) => z.preprocess(emptyToUndefined, schema)

const optionalNumber = <S extends z.ZodTypeAny>(schema: S) =>
  z.preprocess(emptyToUndefined, schema.optional())

export const nearbyQuerySchema = z.object({
  lat: required(latSchema),
  lng: required(lngSchema),
  radius_km: optionalNumber(
    z.coerce
      .number({ invalid_type_error: 'radius_km ต้องเป็นตัวเลข' })
      .positive('radius_km ต้องมากกว่า 0')
      .max(NEARBY_MAX_RADIUS_KM, `radius_km ต้องไม่เกิน ${NEARBY_MAX_RADIUS_KM}`),
  ).transform((v) => v ?? NEARBY_DEFAULT_RADIUS_KM),
  limit: optionalNumber(
    z.coerce
      .number({ invalid_type_error: 'limit ต้องเป็นตัวเลข' })
      .int('limit ต้องเป็นจำนวนเต็ม')
      .min(1, 'limit ต้องอย่างน้อย 1')
      .max(NEARBY_MAX_LIMIT, `limit ต้องไม่เกิน ${NEARBY_MAX_LIMIT}`),
  ).transform((v) => v ?? NEARBY_DEFAULT_LIMIT),
})

export type NearbyQuery = z.infer<typeof nearbyQuerySchema>

export const legacyLatSchema = required(latSchema)
export const legacyLngSchema = required(lngSchema)

/** แถวจากตาราง `vehicle_inspection` เฉพาะคอลัมน์ที่เปิดเผยได้ */
export interface PublicInspectionRow {
  id: number
  name: string | null
  lic_no: string | null
  exp_date: string | null
  type_check: string | null
  addr: string | null
  tambon: string | null
  amphur: string | null
  province: string | null
  province_ab: string | null
  tel: string | null
  open_time: string | null
  status: string | null
  lat: string | number | null
  lng: string | number | null
  distance_km?: string | number | null
}

/** รายการ ตรอ. ที่ส่งให้ระบบภายนอก — ชื่อฟิลด์ตามคอลัมน์เดิม เพื่อให้ระบบที่ใช้ route เดิมย้ายมาได้ง่าย */
export interface PublicInspection {
  id: number
  name: string | null
  lic_no: string | null
  exp_date: string | null
  type_check: string | null
  addr: string | null
  tambon: string | null
  amphur: string | null
  /** ชื่อจังหวัด — คอลัมน์ province เดิมว่าง จึงสร้างจาก province_ab */
  province: string | null
  province_ab: string | null
  tel: string | null
  open_time: string | null
  status: string | null
  lat: number | null
  lng: number | null
  /** ลิงก์นำทางใน Google Maps */
  directions_url: string | null
}

export interface PublicInspectionPhoto {
  id: number
  thumbnail_url: string
  url: string
}

export interface PublicInspectionDetail extends PublicInspection {
  /** รูปของสถานที่ เรียงตามลำดับที่อัปโหลด รูปแรกเป็นหน้าปก — ว่างเมื่อไม่มีหรือจับคู่ไม่ได้ */
  photos: PublicInspectionPhoto[]
}

export interface NearbyInspection extends PublicInspectionDetail {
  distance_km: number
}

/**
 * แปลง path ของรูปเป็น URL เต็มสำหรับระบบภายนอก
 *
 * path ที่ได้จาก service รวม base path ของแอปแล้ว (เช่น `/qtb-map/api/public/photos/1`)
 * จึงใช้เฉพาะ origin ของ `baseUrl` — ตั้ง NUXT_SITE_URL เป็น `https://tss.dlt.go.th`
 * หรือ `https://tss.dlt.go.th/qtb-map` ก็ได้ผลเหมือนกัน ไม่เกิด path ซ้อน
 */
export function toPublicPhotos(
  photos: readonly { id: number; thumbnailUrl: string; url: string }[] | undefined,
  baseUrl: string,
): PublicInspectionPhoto[] {
  const absolute = (path: string) => new URL(path, baseUrl).toString()
  return (photos ?? []).map((photo) => ({
    id: photo.id,
    thumbnail_url: absolute(photo.thumbnailUrl),
    url: absolute(photo.url),
  }))
}

export const COLUMNS_FOR_PUBLIC = [
  'id',
  'name',
  'lic_no',
  'exp_date',
  'type_check',
  'addr',
  'tambon',
  'amphur',
  'province',
  'province_ab',
  'tel',
  'open_time',
  'status',
  'lat',
  'lng',
] as const

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number.parseFloat(value)
  return Number.isFinite(n) ? n : null
}

export function toPublicInspection(row: PublicInspectionRow): PublicInspection {
  const lat = toNumber(row.lat)
  const lng = toNumber(row.lng)
  const hasCoords = lat !== null && lng !== null && lat !== 0 && lng !== 0

  return {
    id: Number(row.id),
    name: row.name,
    lic_no: row.lic_no,
    exp_date: row.exp_date,
    type_check: row.type_check,
    addr: row.addr,
    tambon: row.tambon,
    amphur: row.amphur,
    province: row.province || (row.province_ab ? provinceLabel(row.province_ab) : null),
    province_ab: row.province_ab,
    tel: row.tel,
    open_time: row.open_time,
    status: row.status,
    lat,
    lng,
    directions_url: hasCoords
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`
      : null,
  }
}

export function toNearbyInspection(
  row: PublicInspectionRow,
  photos: PublicInspectionPhoto[] = [],
): NearbyInspection {
  return {
    ...toPublicInspection(row),
    photos,
    distance_km: Math.round((toNumber(row.distance_km) ?? 0) * 1000) / 1000,
  }
}

/** กรอบสี่เหลี่ยมที่ครอบวงกลมรัศมี `radiusKm` — ใช้กรองด้วย index ก่อนคำนวณระยะจริง */
export function boundingBox(lat: number, lng: number, radiusKm: number) {
  const KM_PER_DEGREE = 111.32
  const dLat = radiusKm / KM_PER_DEGREE
  const cos = Math.max(0.01, Math.cos((lat * Math.PI) / 180))
  const dLng = radiusKm / (KM_PER_DEGREE * cos)

  return {
    minLat: Math.max(-90, lat - dLat),
    maxLat: Math.min(90, lat + dLat),
    minLng: Math.max(-180, lng - dLng),
    maxLng: Math.min(180, lng + dLng),
  }
}
