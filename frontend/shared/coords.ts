/**
 * พิกัดสถานตรวจสภาพรถ — ใช้ร่วมกันทั้งฝั่ง client และ server
 */

/**
 * ค่าเริ่มต้นของตัวเลือกพิกัดในระบบ Yii2 เดิม (views/location/_form.php:103-104)
 * แถวที่มีพิกัดนี้ส่วนใหญ่ **ยังไม่เคยปักหมุดจริง** — ตรวจพบ 401 จุดที่ใช้พิกัดซ้ำกัน
 */
export const LEGACY_DEFAULT_COORDS = { lat: 13.7563309, lng: 100.5017651 } as const

export function isLegacyDefaultCoords(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null) return false
  return (
    Math.abs(lat - LEGACY_DEFAULT_COORDS.lat) < 1e-6 && Math.abs(lng - LEGACY_DEFAULT_COORDS.lng) < 1e-6
  )
}

/** ยังไม่มีพิกัดที่ใช้ได้จริง — ว่าง, 0, หรือเป็นค่าเริ่มต้นของระบบเดิม */
export function hasUsableCoords(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null || lat === 0 || lng === 0) return false
  return !isLegacyDefaultCoords(lat, lng)
}

/** อยู่ในกรอบประเทศไทยโดยประมาณ — ใช้เตือน ไม่ใช้ปฏิเสธ */
export function isInThailand(lat: number, lng: number): boolean {
  return lat >= 5.5 && lat <= 20.6 && lng >= 97.3 && lng <= 105.7
}

function toPair(a: string, b: string): { lat: number; lng: number } | null {
  const lat = Number(a)
  const lng = Number(b)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/**
 * แปลงข้อความที่ผู้ใช้วางเป็นพิกัด — รองรับ
 *  - `13.7563, 100.5018` / `13.7563 100.5018`
 *  - ลิงก์ Google Maps: `@13.75,100.50,17z` · `?q=13.75,100.50` · `ll=` · `!3d13.75!4d100.50`
 *
 * คืน null ถ้าอ่านไม่ได้
 */
export function parseCoordinates(input: string): { lat: number; lng: number } | null {
  const text = decodeURIComponent(input.trim()).replace(/\s+/g, ' ')
  if (!text) return null

  const num = String.raw`(-?\d{1,3}(?:\.\d+)?)`

  const patterns = [
    new RegExp(String.raw`!3d${num}!4d${num}`),
    new RegExp(String.raw`@${num},${num}`),
    new RegExp(String.raw`[?&](?:q|query|ll|destination|center)=${num},\s?${num}`),
    new RegExp(String.raw`^${num}\s*[, ]\s*${num}$`),
  ]

  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) {
      const pair = toPair(match[1]!, match[2]!)
      if (pair) return pair
    }
  }

  return null
}

/** ระยะทางบนผิวโลก (เมตร) — Haversine */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
