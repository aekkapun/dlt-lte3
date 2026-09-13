import { describe, expect, it } from 'vitest'
import { configInputSchema, isAuthCriticalCode } from '#shared/schemas/config'
import { validateAuthEndpoint } from '../../server/services/config.service'

/**
 * Parity + security test — ตาราง `config`
 *
 * ส่วน validation เทียบกับ Yii2 `models/Config.php:28-35`
 * ส่วนการตรวจ URL เป็นสิ่งที่เพิ่มใหม่ (ระบบเดิมรับค่าอะไรก็ได้)
 */

describe('parity: validation rules ของ config', () => {
  it('ค่าปกติผ่าน', () => {
    const result = configInputSchema.safeParse({
      code: 'A002',
      desc: 'URL ระบบยืนยันตัวตน',
      value: 'https://sso.dlt.go.th/api/login',
    })
    expect(result.success).toBe(true)
  })

  it('ไม่มีฟิลด์ใดบังคับกรอก — บันทึกแถวว่างได้เหมือนระบบเดิม', () => {
    const result = configInputSchema.safeParse({})
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({ code: null, desc: null, value: null })
    }
  })

  it("'' กลายเป็น null", () => {
    const result = configInputSchema.safeParse({ code: '', desc: '', value: '' })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.code).toBeNull()
  })

  const lengthCases: Array<[string, number]> = [
    ['code', 5],
    ['desc', 120],
    ['value', 150],
  ]

  for (const [field, max] of lengthCases) {
    it(`${field} ยาว ${max} ผ่าน`, () => {
      expect(configInputSchema.safeParse({ [field]: 'x'.repeat(max) }).success).toBe(true)
    })

    it(`${field} ยาว ${max + 1} ไม่ผ่าน`, () => {
      expect(configInputSchema.safeParse({ [field]: 'x'.repeat(max + 1) }).success).toBe(false)
    })
  }
})

describe('การระบุรหัสที่กระทบระบบยืนยันตัวตน', () => {
  it('A001 และ A002 ถือว่ากระทบ', () => {
    expect(isAuthCriticalCode('A001')).toBe(true)
    expect(isAuthCriticalCode('A002')).toBe(true)
  })

  it('ตัวพิมพ์เล็กและมีช่องว่างก็ยังจับได้ — กันการเลี่ยงการตรวจ', () => {
    expect(isAuthCriticalCode(' a002 ')).toBe(true)
  })

  it('รหัสอื่นไม่ถือว่ากระทบ', () => {
    expect(isAuthCriticalCode('B001')).toBe(false)
    expect(isAuthCriticalCode(null)).toBe(false)
  })
})

describe('ตรวจ URL ของระบบยืนยันตัวตน (A002)', () => {
  it('ยอมรับ https ของโดเมนกรม', () => {
    expect(validateAuthEndpoint('https://sso.dlt.go.th/api/login')).toBeNull()
  })

  it('ปฏิเสธ http — รหัสผ่านถูกส่งผ่าน URL นี้ จึงต้องเข้ารหัสเสมอ', () => {
    expect(validateAuthEndpoint('http://sso.dlt.go.th/api/login')).not.toBeNull()
  })

  it('ปฏิเสธค่าว่าง', () => {
    expect(validateAuthEndpoint('')).not.toBeNull()
    expect(validateAuthEndpoint(null)).not.toBeNull()
  })

  it('ปฏิเสธ URL ที่ผิดรูปแบบ', () => {
    expect(validateAuthEndpoint('ไม่ใช่ url')).not.toBeNull()
    expect(validateAuthEndpoint('javascript:alert(1)')).not.toBeNull()
  })

  const internalHosts = [
    'https://localhost/api',
    'https://127.0.0.1/api',
    'https://10.1.2.3/api',
    'https://192.168.1.10/api',
    'https://172.16.0.5/api',
    'https://172.31.255.255/api',
    'https://169.254.169.254/latest/meta-data',
  ]

  for (const url of internalHosts) {
    it(`ปฏิเสธปลายทางภายในเครือข่าย ${url}`, () => {
      expect(validateAuthEndpoint(url)).not.toBeNull()
    })
  }

  it('ปฏิเสธโดเมนที่ไม่ใช่ของกรม — Nuxt ส่งรหัสผ่านไปที่ URL นี้โดยตรง', () => {
    expect(validateAuthEndpoint('https://172.32.0.1/api')).not.toBeNull()
    expect(validateAuthEndpoint('https://evil.example.com/login')).not.toBeNull()
    expect(validateAuthEndpoint('https://dlt.go.th.evil.com/login')).not.toBeNull()
    expect(validateAuthEndpoint('https://notdlt.go.th/login')).not.toBeNull()
  })

  it('ยอมรับ URL SSO จริงของกรมที่อยู่ใน config ปัจจุบัน', () => {
    expect(
      validateAuthEndpoint('https://tpms.dlt.go.th/mdm-auth/web/index.php?r=auth/login'),
    ).toBeNull()
  })
})
