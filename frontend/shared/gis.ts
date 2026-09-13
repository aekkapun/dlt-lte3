/**
 * ค่าคงที่และฟังก์ชันบริสุทธิ์ของ DLT GIS Center — ใช้ได้ทั้งฝั่ง server และ client
 * (ไม่มี token หรือ URL ของ service อยู่ในไฟล์นี้)
 */

export const GIS_BASEMAP_SERVICE = 'nostra_basemap/MapServer'

/** layer 0 ไม่มีอยู่จริง — สถานที่สำคัญอยู่ที่ layer 1 */
export const GIS_LANDMARK_LAYER = 'nostra_landmark/MapServer/1'

/**
 * ระดับซูมสูงสุดที่มีภาพจริง — ตรวจกับ service เมื่อ 13 ก.ย. 2569
 * z20 ขึ้นไป service ตอบ 200 แต่เป็นภาพว่างขนาด 885 ไบต์
 * ฝั่ง Leaflet ซูมต่อได้อีก 1 ระดับโดยขยายภาพของ z19
 */
export const GIS_MAX_NATIVE_ZOOM = 19
export const GIS_MAX_ZOOM = 20

export const GIS_ATTRIBUTION = 'แผนที่ © DLT GIS Center · NOSTRA'

export const GIS_TILE_URL = '/api/gis/tile/{z}/{y}/{x}'

/** escape ค่า string สำหรับ where clause ของ ArcGIS (single quote → '') */
export function arcgisLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

/**
 * ตรวจพิกัด tile แบบ XYZ — คืน null ถ้าไม่ถูกต้อง
 * กันไม่ให้ใช้ proxy ยิงค่าสุ่มไปเผาโควตา
 */
export function parseTileCoords(
  zRaw: string | undefined,
  yRaw: string | undefined,
  xRaw: string | undefined,
): { z: number; y: number; x: number } | null {
  const pattern = /^\d{1,7}$/

  if (!pattern.test(zRaw ?? '') || !pattern.test(yRaw ?? '') || !pattern.test(xRaw ?? '')) {
    return null
  }

  const z = Number(zRaw)
  const y = Number(yRaw)
  const x = Number(xRaw)

  if (z > GIS_MAX_NATIVE_ZOOM) return null

  const size = 2 ** z
  if (x >= size || y >= size) return null

  return { z, y, x }
}

export interface LandmarkHit {
  name: string
  street: string | null
  label: string
  lat: number
  lng: number
}

export interface EsriFeature {
  attributes: Record<string, unknown>
  geometry?: { x: number; y: number }
}

export function buildLandmarkQuery(q: string, limit: number): Record<string, string> {
  const like = arcgisLiteral(`%${q}%`)

  return {
    where: `(name LIKE ${like} OR altname LIKE ${like} OR street LIKE ${like})`,
    outFields: 'name,altname,street,name_eng',
    returnGeometry: 'true',
    outSR: '4326',
    resultRecordCount: String(limit),
    f: 'json',
  }
}

export function mapLandmarkFeatures(features: EsriFeature[] | undefined): LandmarkHit[] {
  return (features ?? [])
    .filter((f) => f.geometry && Number.isFinite(f.geometry.x) && Number.isFinite(f.geometry.y))
    .map((f) => {
      const a = f.attributes
      const name = String(a.name || a.altname || a.name_eng || '').trim()
      const street = a.street ? String(a.street).trim() : null

      return {
        name,
        street,
        label: [name, street].filter(Boolean).join(' · '),
        // ขอ outSR=4326 ไว้แล้ว → x = ลองจิจูด, y = ละติจูด
        lat: f.geometry!.y,
        lng: f.geometry!.x,
      }
    })
    .filter((hit) => hit.name !== '')
}
