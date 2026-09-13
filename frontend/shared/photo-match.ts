import { distanceMeters, isLegacyDefaultCoords } from './coords'

/**
 * จับคู่จุดบนแผนที่ (`vehicle_inspection`) กับข้อมูลที่เจ้าหน้าที่บันทึก (`inspection_location`) เพื่อหารูป
 *
 * ═══ ทำไมต้องจับคู่เอง ═══
 * สองตารางไม่มีคีย์เชื่อมกัน — ตรวจเมื่อ 13 ก.ย. 2569:
 *  - `lic_no` ตรงกัน 0 แถว
 *  - ชื่อตรงกัน 1,190 แถว แต่มีชื่อซ้ำหลายสาขา
 *  - พิกัดห่างไม่เกิน 30 ม. จับคู่ได้ 1,981 จุด แต่ **ผิดได้** เพราะ 401 แถวใช้พิกัดค่าเริ่มต้นเดียวกัน
 *    (เช่น "แสงเจริญทรัพย์" ไปตรงกับ "ห้างหุ้นส่วนจำกัด เอซี ตรอ.")
 *
 * จึงยอมรับเฉพาะกรณีที่มั่นใจ เพื่อไม่ให้ประชาชนเห็นรูปผิดร้าน:
 *  1. ตัดจุดที่เป็นพิกัดค่าเริ่มต้นของระบบเดิมทิ้งทั้งสองฝั่ง
 *  2. ห่างไม่เกิน 300 ม. **และ** ชื่อคล้ายกันตั้งแต่ 0.7 ขึ้นไป
 *
 * ไม่ใช้ "อยู่ใกล้กันมาก" อย่างเดียว — ทดสอบกับข้อมูลจริงแล้วผิดบ่อย เพราะ ตรอ. คู่แข่งมักตั้งติดกัน
 * (เช่น "ตีตี้" ห่าง 22 ม. จาก "มหานคร (พนัสนิคม)", "ราชบุรี-บายพาส" ห่าง 3 ม. จาก "เจจี-บายพาส")
 */

export const MATCH_RADIUS_METERS = 300
export const NAME_MATCH_MIN_SCORE = 0.7

/**
 * คำที่ไม่ใช่ชื่อร้าน — ตัดออกก่อนเทียบ (เรียงคำยาวก่อน)
 * รวมคำทั่วไปอย่าง "เซอร์วิส" ที่ทำให้ร้านต่างกันได้คะแนนสูง ("แอล-อัพ เซอร์วิส" กับ "รชต เซอร์วิส")
 */
const NOISE = [
  'สถานตรวจสภาพรถเอกชน',
  'สถานตรวจสภาพรถ',
  'ห้างหุ้นส่วนจำกัด',
  'ห้างหุ้นส่วนสามัญ',
  'ตรวจสภาพรถ',
  'ตรวจสภาพ',
  'เซอร์วิส',
  'เซอร์วิสส์',
  'service',
  'บริษัท',
  'จำกัด',
  '(มหาชน)',
  'มหาชน',
  'ตรอ.',
  'ตรอ',
  'หจก.',
  'หสม.',
  'บจก.',
  'บ.',
  'สาขา',
]

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'

/** วรรณยุกต์ ไม้ไต่คู้ การันต์ (U+0E47–U+0E4E) — พิมพ์ต่างกันบ่อย ("ช๊อพ" / "ช็อพ") */
const TONE_MARKS = /[็-๎]/g

const NOISE_WITHOUT_TONES = NOISE.map((word) => word.replace(TONE_MARKS, ''))

function removeWords(text: string, words: readonly string[]): string {
  let result = text
  for (const word of words) result = result.split(word).join(' ')
  return result
}

export function normalizeShopName(name: string | null | undefined): string {
  const lowered = String(name ?? '')
    .toLowerCase()
    // เลขไทย → อารบิก ("กรีนวิง ๑๙๘๕" = "กรีนวิง 1985")
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))

  // ตัดคำทั่วไปก่อน แล้วค่อยตัดวรรณยุกต์ แล้วตัดซ้ำด้วยคำที่ไม่มีวรรณยุกต์ (รองรับการสะกดผิด)
  const withoutTones = removeWords(lowered, NOISE).replace(TONE_MARKS, '')

  return removeWords(withoutTones, NOISE_WITHOUT_TONES).replace(/[\s.,\-_/()"'“”]+/g, '')
}

function bigrams(text: string): Map<string, number> {
  const result = new Map<string, number>()
  const chars = Array.from(text)
  for (let i = 0; i < chars.length - 1; i++) {
    const key = chars[i]! + chars[i + 1]!
    result.set(key, (result.get(key) ?? 0) + 1)
  }
  return result
}

/** ความคล้ายของชื่อ 0–1 — ตรงกัน 1 · อีกชื่ออยู่ในอีกชื่อ 0.85 · อื่น ๆ ใช้ Dice coefficient ของ bigram */
export function nameSimilarity(a: string | null | undefined, b: string | null | undefined): number {
  const x = normalizeShopName(a)
  const y = normalizeShopName(b)

  if (!x || !y) return 0
  if (x === y) return 1

  const shorter = x.length <= y.length ? x : y
  const longer = shorter === x ? y : x
  if (Array.from(shorter).length >= 3 && longer.includes(shorter)) return 0.85

  const bx = bigrams(x)
  const by = bigrams(y)
  let overlap = 0
  for (const [key, count] of bx) overlap += Math.min(count, by.get(key) ?? 0)

  const total = Array.from(x).length - 1 + (Array.from(y).length - 1)
  return total > 0 ? (2 * overlap) / total : 0
}

export interface MatchTarget {
  name: string | null
  lat: number
  lng: number
}

export interface MatchCandidate {
  id: number
  name: string | null
  lat: number
  lng: number
  photoCount: number
}

export interface PhotoMatch {
  candidate: MatchCandidate
  distance: number
  score: number
  reason: 'name'
}

/** เลือกข้อมูลที่ตรงกับจุดบนแผนที่มากที่สุด — คืน null ถ้าไม่มั่นใจพอ */
export function pickPhotoMatch(
  target: MatchTarget,
  candidates: readonly MatchCandidate[],
): PhotoMatch | null {
  if (isLegacyDefaultCoords(target.lat, target.lng)) return null

  const scored = candidates
    .filter((c) => c.photoCount > 0 && !isLegacyDefaultCoords(c.lat, c.lng))
    .map((candidate) => ({
      candidate,
      distance: distanceMeters(target, candidate),
      score: nameSimilarity(target.name, candidate.name),
    }))
    .filter((c) => c.distance <= MATCH_RADIUS_METERS)

  const byName = scored
    .filter((c) => c.score >= NAME_MATCH_MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.distance - b.distance)

  return byName[0] ? { ...byName[0], reason: 'name' } : null
}
