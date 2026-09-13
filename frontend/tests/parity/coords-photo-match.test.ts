import { describe, expect, it } from 'vitest'
import {
  LEGACY_DEFAULT_COORDS,
  distanceMeters,
  hasUsableCoords,
  isInThailand,
  parseCoordinates,
} from '#shared/coords'
import { nameSimilarity, normalizeShopName, pickPhotoMatch } from '#shared/photo-match'

describe('parseCoordinates — วางพิกัดหรือลิงก์ Google Maps', () => {
  it.each([
    ['13.7563309, 100.5017651', 13.7563309, 100.5017651],
    ['13.7563309,100.5017651', 13.7563309, 100.5017651],
    ['  16.15368519   100.619162 ', 16.15368519, 100.619162],
    ['https://www.google.com/maps/@15.911134,99.420894,17z', 15.911134, 99.420894],
    ['https://www.google.com/maps/place/x/@15.9,99.4,17z/data=!3d15.91113431!4d99.42089476', 15.91113431, 99.42089476],
    ['https://maps.google.com/?q=13.704303,100.613024', 13.704303, 100.613024],
    ['https://www.google.com/maps/dir/?api=1&destination=13.70%2C100.61', 13.7, 100.61],
  ])('อ่าน "%s"', (input, lat, lng) => {
    expect(parseCoordinates(input)).toEqual({ lat, lng })
  })

  it.each(['', 'กรุงเทพ', '13.75', '999, 100', '13.75, 500', 'abc, def'])('อ่านไม่ได้ "%s" → null', (input) => {
    expect(parseCoordinates(input)).toBeNull()
  })
})

describe('คุณภาพพิกัด', () => {
  it('พิกัดค่าเริ่มต้นของระบบเดิมถือว่ายังไม่ได้ปักหมุด', () => {
    expect(hasUsableCoords(LEGACY_DEFAULT_COORDS.lat, LEGACY_DEFAULT_COORDS.lng)).toBe(false)
    expect(hasUsableCoords(null, 100)).toBe(false)
    expect(hasUsableCoords(0, 0)).toBe(false)
    expect(hasUsableCoords(16.15368519, 100.619162)).toBe(true)
  })

  it('กรอบประเทศไทย', () => {
    expect(isInThailand(13.75, 100.5)).toBe(true)
    expect(isInThailand(35.6, 139.7)).toBe(false)
  })

  it('ระยะทาง Haversine ใกล้เคียงค่าจริง', () => {
    // 0.001 องศาละติจูด ≈ 111 เมตร
    expect(distanceMeters({ lat: 13.75, lng: 100.5 }, { lat: 13.751, lng: 100.5 })).toBeCloseTo(111, 0)
  })
})

describe('ความคล้ายของชื่อร้าน', () => {
  it('ตัดคำนำหน้าที่ไม่ใช่ชื่อร้าน', () => {
    expect(normalizeShopName('ตรอ.ตลิ่งสูงเซอร์วิส')).toBe(normalizeShopName('ตลิ่งสูง เซอร์วิส'))
    expect(normalizeShopName('ห้างหุ้นส่วนจำกัด เอซี ตรอ.')).toBe('เอซี')
  })

  it('ตัวอย่างจริงจากฐานข้อมูล', () => {
    expect(nameSimilarity('ตลิ่งสูง เซอร์วิส', 'ตรอ.ตลิ่งสูงเซอร์วิส')).toBe(1)
    expect(nameSimilarity('อินเตอร์หนองบัว', 'อินเตอร์หนองบัว')).toBe(1)
    expect(nameSimilarity('แสงเจริญทรัพย์', 'ห้างหุ้นส่วนจำกัด เอซี ตรอ.')).toBeLessThan(0.3)
  })

  it('ชื่อหนึ่งอยู่ในอีกชื่อ', () => {
    expect(nameSimilarity('ช.ชุติรัตน์', 'สถานตรวจสภาพรถ ช.ชุติรัตน์ สาขา 2')).toBeGreaterThanOrEqual(0.85)
  })
})

describe('pickPhotoMatch — ไม่ให้ประชาชนเห็นรูปผิดร้าน', () => {
  const target = { name: 'ตลิ่งสูง เซอร์วิส', lat: 15.91107684, lng: 99.42089648 }

  it('ชื่อตรงและอยู่ใกล้ → จับคู่', () => {
    const match = pickPhotoMatch(target, [
      { id: 1, name: 'ตรอ.ตลิ่งสูงเซอร์วิส', lat: 15.91113431, lng: 99.42089476, photoCount: 3 },
    ])
    expect(match?.candidate.id).toBe(1)
    expect(match?.reason).toBe('name')
  })

  it('ชื่อไม่ตรงแม้อยู่ติดกัน → ไม่จับคู่ (ตัวอย่างผิดร้านจริง: ร้านคู่แข่งห่าง 3 ม.)', () => {
    expect(
      pickPhotoMatch({ name: 'ราชบุรี-บายพาส', lat: 13.5, lng: 99.8 }, [
        { id: 2, name: 'เจจี-บายพาส', lat: 13.50002, lng: 99.80001, photoCount: 1 },
      ]),
    ).toBeNull()
    expect(
      pickPhotoMatch({ name: 'ตีตี้', lat: 13.45, lng: 101.1 }, [
        { id: 3, name: 'มหานคร (พนัสนิคม)', lat: 13.4501, lng: 101.1001, photoCount: 1 },
      ]),
    ).toBeNull()
  })

  it('คำทั่วไปอย่าง "เซอร์วิส" ไม่ทำให้ร้านต่างกันถูกจับคู่', () => {
    expect(nameSimilarity('แอล-อัพ เซอร์วิส', 'รชต เซอร์วิส')).toBeLessThan(0.7)
  })

  it('เลขไทย/อารบิก และวรรณยุกต์ที่พิมพ์ต่างกันถือว่าตรง', () => {
    expect(nameSimilarity('บจก.กรีนวิง ๑๙๘๕ จำกัด สาขาบ้านปิน', 'บ.กรีนวิง 1985 จำกัด สาขาบ้านปิน')).toBe(1)
    expect(nameSimilarity('ซี เค ช๊อพ', 'ซี เค ช็อพ')).toBe(1)
  })

  it('พิกัดค่าเริ่มต้นของระบบเดิม → ไม่จับคู่แม้อยู่ตำแหน่งเดียวกัน (ตัวอย่างผิดร้านจริง)', () => {
    const legacy = { ...LEGACY_DEFAULT_COORDS }
    expect(
      pickPhotoMatch({ name: 'แสงเจริญทรัพย์', ...legacy }, [
        { id: 4, name: 'ห้างหุ้นส่วนจำกัด เอซี ตรอ.', ...legacy, photoCount: 2 },
      ]),
    ).toBeNull()
  })

  it('ไม่มีรูป หรือไกลเกิน 300 ม. → ไม่จับคู่', () => {
    expect(
      pickPhotoMatch(target, [{ id: 5, name: 'ตลิ่งสูงเซอร์วิส', lat: 15.9111, lng: 99.4209, photoCount: 0 }]),
    ).toBeNull()
    expect(
      pickPhotoMatch(target, [{ id: 6, name: 'ตลิ่งสูงเซอร์วิส', lat: 15.92, lng: 99.43, photoCount: 2 }]),
    ).toBeNull()
  })

  it('หลายสาขาชื่อเดียวกัน → เลือกที่ใกล้ที่สุด', () => {
    const match = pickPhotoMatch(target, [
      { id: 7, name: 'ตลิ่งสูงเซอร์วิส', lat: 15.9125, lng: 99.4209, photoCount: 1 },
      { id: 8, name: 'ตลิ่งสูงเซอร์วิส', lat: 15.9111, lng: 99.4209, photoCount: 1 },
    ])
    expect(match?.candidate.id).toBe(8)
  })
})
