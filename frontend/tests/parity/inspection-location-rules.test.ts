import { describe, expect, it } from 'vitest'
import { inspectionLocationInputSchema } from '#shared/schemas/inspection-location'

/**
 * Parity test — validation rules ของ `inspection_location`
 *
 * เทียบกับ Yii2 `models/InspectionLocation.php:44-55`
 */

/** ค่าที่ผ่านทุกกฎ ใช้เป็นฐานของแต่ละเคส */
function validInput(overrides: Record<string, unknown> = {}) {
  return {
    name: 'ตรอ. คลองหลวง',
    addr: '123 หมู่ 4 ถนนพหลโยธิน',
    loc_code: '1301010',
    type_check: '1',
    opentime: '1',
    opentime_etc: '08.00-17.00 น.',
    google_place: 'ตรอ. คลองหลวง ปทุมธานี',
    lat: 14.0678,
    lng: 100.6234,
    ...overrides,
  }
}

describe('parity: ฟิลด์ที่บังคับกรอก (rules() บรรทัด 48)', () => {
  const requiredFields = [
    'name',
    'addr',
    'loc_code',
    'type_check',
    'opentime',
    'opentime_etc',
    'google_place',
  ] as const

  for (const field of requiredFields) {
    it(`${field} ว่างต้องไม่ผ่าน`, () => {
      const result = inspectionLocationInputSchema.safeParse(validInput({ [field]: '' }))
      expect(result.success).toBe(false)
    })

    it(`${field} เป็นช่องว่างล้วนต้องไม่ผ่าน`, () => {
      const result = inspectionLocationInputSchema.safeParse(validInput({ [field]: '   ' }))
      expect(result.success).toBe(false)
    })
  }

  it('ค่าครบทุกฟิลด์ต้องผ่าน', () => {
    const result = inspectionLocationInputSchema.safeParse(validInput())
    expect(result.success).toBe(true)
  })
})

describe('parity: ความยาวสูงสุด', () => {
  const cases: Array<[string, number]> = [
    ['name', 255],
    ['addr', 255],
    ['google_place', 255],
    ['loc_code', 10],
    ['type_check', 120],
  ]

  for (const [field, max] of cases) {
    it(`${field} ยาว ${max} ตัวอักษรพอดี ผ่าน`, () => {
      const result = inspectionLocationInputSchema.safeParse(
        validInput({ [field]: 'ก'.repeat(max) }),
      )
      expect(result.success).toBe(true)
    })

    it(`${field} ยาว ${max + 1} ตัวอักษร ไม่ผ่าน`, () => {
      const result = inspectionLocationInputSchema.safeParse(
        validInput({ [field]: 'ก'.repeat(max + 1) }),
      )
      expect(result.success).toBe(false)
    })
  }

  it('lic_no ยาวเกิน 120 ไม่ผ่าน (ฟิลด์ไม่บังคับก็ยังตรวจความยาว)', () => {
    const result = inspectionLocationInputSchema.safeParse(
      validInput({ lic_no: 'x'.repeat(121) }),
    )
    expect(result.success).toBe(false)
  })

  it('permit_name ไม่มีขีดจำกัดความยาว (Yii2 ใช้ rule string เปล่า)', () => {
    const result = inspectionLocationInputSchema.safeParse(
      validInput({ permit_name: 'x'.repeat(5000) }),
    )
    expect(result.success).toBe(true)
  })
})

describe('parity: ฟิลด์ไม่บังคับ — ค่าว่างเก็บเป็น NULL เหมือน Yii2', () => {
  it("'' กลายเป็น null", () => {
    const result = inspectionLocationInputSchema.safeParse(validInput({ lic_no: '', tel: '' }))
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.lic_no).toBeNull()
      expect(result.data.tel).toBeNull()
    }
  })

  it('ไม่ส่งฟิลด์มาเลย ก็ได้ null', () => {
    const input = validInput()
    const result = inspectionLocationInputSchema.safeParse(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.province).toBeNull()
      expect(result.data.permit_name).toBeNull()
    }
  })
})

describe('พิกัด (rules() บรรทัด 47 — Yii2 number validator)', () => {
  it('ตัวเลขทศนิยมผ่าน', () => {
    const result = inspectionLocationInputSchema.safeParse(validInput({ lat: 13.7563309 }))
    expect(result.success).toBe(true)
  })

  it('numeric string ผ่านและถูกแปลงเป็นตัวเลข', () => {
    const result = inspectionLocationInputSchema.safeParse(validInput({ lat: ' 13.75 ' }))
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.lat).toBe(13.75)
  })

  it('ค่าว่างกลายเป็น null (ไม่บังคับกรอกพิกัด เหมือนระบบเดิม)', () => {
    const result = inspectionLocationInputSchema.safeParse(validInput({ lat: '', lng: '' }))
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.lat).toBeNull()
      expect(result.data.lng).toBeNull()
    }
  })

  it('ข้อความที่ไม่ใช่ตัวเลขไม่ผ่าน', () => {
    const result = inspectionLocationInputSchema.safeParse(validInput({ lat: 'abc' }))
    expect(result.success).toBe(false)
  })

  it('พิกัดนอกขอบเขตประเทศไทยไม่ผ่าน — ข้อจำกัดที่เพิ่มใหม่ กันการปักหมุดผิดทวีป', () => {
    expect(inspectionLocationInputSchema.safeParse(validInput({ lat: 0, lng: 0 })).success).toBe(
      false,
    )
    expect(
      inspectionLocationInputSchema.safeParse(validInput({ lat: 51.5, lng: -0.12 })).success,
    ).toBe(false)
  })

  it('พิกัดจริงของ ตรอ. ทั่วประเทศผ่านทั้งหมด', () => {
    const realCoordinates = [
      [20.4467, 100.0827], // เชียงราย
      [13.7563, 100.5018], // กรุงเทพฯ
      [6.5407, 101.2803], // นราธิวาส
      [16.4322, 102.8236], // ขอนแก่น
      [7.8804, 98.3923], // ภูเก็ต
    ]

    for (const [lat, lng] of realCoordinates) {
      const result = inspectionLocationInputSchema.safeParse(validInput({ lat, lng }))
      expect(result.success, `พิกัด ${lat}, ${lng}`).toBe(true)
    }
  })
})
