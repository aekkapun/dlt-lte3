import type { RowDataPacket } from 'mysql2/promise'
import { LEGACY_DEFAULT_COORDS } from '#shared/coords'
import {
  ACTIVE_INSPECTION_STATUS,
  COLUMNS_FOR_PUBLIC,
  boundingBox,
  toNearbyInspection,
  toPublicInspection,
  type NearbyInspection,
  type NearbyQuery,
  type PublicInspectionDetail,
  type PublicInspectionRow,
} from '#shared/external-api'

/**
 * Service ของ API ระบบภายนอก (/api/v1/*) — อ่านอย่างเดียว
 * กฎข้อ 5: SQL อยู่ที่นี่ · กฎข้อ 6: parameterized ทั้งหมด
 */

const TABLE = 'vehicle_inspection'
const SELECT_COLUMNS = COLUMNS_FOR_PUBLIC.map((c) => `\`${c}\``).join(', ')

interface Row extends RowDataPacket, PublicInspectionRow {}

/**
 * ตรอ. ที่เปิดให้บริการใกล้พิกัดที่ระบุ เรียงจากใกล้ไปไกล
 *
 * ขั้นตอน: กรองด้วยกรอบสี่เหลี่ยม (ใช้ index) → คำนวณระยะด้วย haversine → ตัดที่รัศมีจริง
 */
export async function findNearbyInspections(input: NearbyQuery): Promise<NearbyInspection[]> {
  const box = boundingBox(input.lat, input.lng, input.radius_km)
  // limit ผ่าน Zod แล้วเป็นจำนวนเต็ม 1-50 จึงฝังใน SQL ได้ (mysql2 execute ไม่รับ LIMIT แบบ placeholder)
  const limit = Math.trunc(input.limit)

  const rows = await query<Row>(
    `SELECT * FROM (
       SELECT ${SELECT_COLUMNS},
              6371 * 2 * ASIN(SQRT(
                POWER(SIN(RADIANS(\`lat\` - ?) / 2), 2)
                + COS(RADIANS(?)) * COS(RADIANS(\`lat\`)) * POWER(SIN(RADIANS(\`lng\` - ?) / 2), 2)
              )) AS distance_km
         FROM \`${TABLE}\`
        WHERE \`status\` = ?
          AND \`lat\` BETWEEN ? AND ?
          AND \`lng\` BETWEEN ? AND ?
          AND NOT (\`lat\` = ? AND \`lng\` = ?)
     ) nearby
     WHERE distance_km <= ?
     ORDER BY distance_km ASC, id ASC
     LIMIT ${limit}`,
    [
      input.lat,
      input.lat,
      input.lng,
      ACTIVE_INSPECTION_STATUS,
      box.minLat,
      box.maxLat,
      box.minLng,
      box.maxLng,
      LEGACY_DEFAULT_COORDS.lat,
      LEGACY_DEFAULT_COORDS.lng,
      input.radius_km,
    ],
  )

  return rows.map(toNearbyInspection)
}

/** รายละเอียด ตรอ. หนึ่งแห่ง พร้อมรูป (URL เต็ม) — ไม่กรองสถานะ แต่ส่ง `status` ให้ผู้เรียกตัดสินเอง */
export async function findPublicInspectionDetail(
  id: number,
  baseUrl: string,
): Promise<PublicInspectionDetail | null> {
  const rows = await query<Row>(`SELECT ${SELECT_COLUMNS} FROM \`${TABLE}\` WHERE \`id\` = ? LIMIT 1`, [id])
  const row = rows[0]
  if (!row) return null

  const { photos } = await findInspectionPhotos(id)

  return {
    ...toPublicInspection(row),
    photos: photos.map((photo) => ({
      id: photo.id,
      thumbnail_url: `${baseUrl}${photo.thumbnailUrl}`,
      url: `${baseUrl}${photo.url}`,
    })),
  }
}
