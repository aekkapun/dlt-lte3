import { describe, expect, it } from 'vitest'
import {
  GatewayUnavailableError,
  parseGatewayLogin,
  validateGatewayUrl,
} from '../../server/utils/auth-gateway'
import { mapGatewayProfile } from '../../server/services/auth.service'

/**
 * DLT Auth MDM Gateway — แปลผลตอบกลับ (ไม่แตะเครือข่าย)
 * รูปแบบอ้างอิงเอกสาร https://tss.dlt.go.th/auth-mdm/admin/docs และการตรวจกับ Gateway จริง
 */

const gatewayUser = {
  id: 1,
  username: 'user01',
  fullname: 'นายสมชาย ใจดี',
  position: 'นักวิชาการขนส่งชำนาญการ',
  organization: 'กองกำกับการขนส่งทางบก',
  off_loc_code: '1000',
}

describe('parseGatewayLogin', () => {
  it('200 + success + token + user → accepted', () => {
    const result = parseGatewayLogin(200, { success: true, token: 'jwt.token.value', user: gatewayUser })
    expect(result).toEqual({ kind: 'accepted', token: 'jwt.token.value', user: gatewayUser })
  })

  it('401 จากรหัสผ่านผิด → rejected (ไม่บอกรายละเอียด)', () => {
    expect(parseGatewayLogin(401, { success: false, error: 'Invalid username or password' })).toEqual({
      kind: 'rejected',
    })
  })

  it.each(['Invalid username or password', 'User not found in MDM', 'Authentication failed'])(
    '401 "%s" ไม่ถูกตีความว่าเป็นปัญหา app credentials',
    (error) => {
      expect(parseGatewayLogin(401, { success: false, error })).toEqual({ kind: 'rejected' })
    },
  )

  it('400 ไม่มี username/password → rejected', () => {
    expect(parseGatewayLogin(400, { success: false, error: 'username and password are required' })).toEqual(
      { kind: 'rejected' },
    )
  })

  it('401 ที่พูดถึง X-App-Id → ตั้งค่าผิด (ข้อความจริงจาก Gateway)', () => {
    // ตอบกลับจริงเมื่อไม่ส่ง app credentials — 13 ก.ย. 2569
    const body = { success: false, error: 'Missing X-App-Id or X-App-Secret headers' }
    expect(() => parseGatewayLogin(401, body)).toThrow(GatewayUnavailableError)
    try {
      parseGatewayLogin(401, body)
    } catch (err) {
      expect((err as GatewayUnavailableError).kind).toBe('config')
    }
  })

  it('401 app secret ผิด → ตั้งค่าผิด', () => {
    expect(() => parseGatewayLogin(401, { success: false, error: 'Invalid app credentials' })).toThrow(
      GatewayUnavailableError,
    )
  })

  it.each([500, 502, 503])('%i → Gateway ขัดข้อง (upstream)', (status) => {
    try {
      parseGatewayLogin(status, { error: 'MDM SOAP timeout' })
      expect.unreachable()
    } catch (err) {
      expect((err as GatewayUnavailableError).kind).toBe('upstream')
    }
  })

  it('200 แต่ success = false → rejected', () => {
    expect(parseGatewayLogin(200, { success: false })).toEqual({ kind: 'rejected' })
  })

  it('200 + success แต่ไม่มี token หรือ username → upstream', () => {
    expect(() => parseGatewayLogin(200, { success: true, user: gatewayUser })).toThrow(GatewayUnavailableError)
    expect(() =>
      parseGatewayLogin(200, { success: true, token: 't', user: { ...gatewayUser, username: '' } }),
    ).toThrow(GatewayUnavailableError)
  })

  it('body ไม่ใช่ JSON (null) → ไม่พัง', () => {
    expect(parseGatewayLogin(401, null)).toEqual({ kind: 'rejected' })
  })
})

describe('validateGatewayUrl — รหัสผ่านถูกส่งไปที่ URL นี้', () => {
  it('ยอมรับ Gateway ของกรม', () => {
    expect(validateGatewayUrl('https://tss.dlt.go.th/auth-mdm', true)).toBeNull()
    expect(validateGatewayUrl('https://it-asset.dlt.go.th/auth-mdm', true)).toBeNull()
  })

  it.each([
    'http://it-asset.dlt.go.th/auth-mdm',
    'https://evil.example.com/auth-mdm',
    'https://dlt.go.th.evil.com',
    'ไม่ใช่ url',
  ])('production ปฏิเสธ %s', (url) => {
    expect(validateGatewayUrl(url, true)).not.toBeNull()
  })

  it('localhost/127.0.0.1 ใช้ได้ทั้ง dev และ production (Gateway อยู่เครื่องเดียวกัน)', () => {
    expect(validateGatewayUrl('http://localhost:3999', false)).toBeNull()
    expect(validateGatewayUrl('http://localhost:3999', true)).toBeNull()
    expect(validateGatewayUrl('http://127.0.0.1:3900/auth-mdm', true)).toBeNull()
  })
})

describe('mapGatewayProfile — ข้อมูลบุคลากรลงตาราง user', () => {
  it('จับคู่ฟิลด์ตามคอลัมน์', () => {
    expect(mapGatewayProfile(gatewayUser)).toEqual({
      username: 'user01',
      name: 'นายสมชาย ใจดี',
      positionDesc: 'นักวิชาการขนส่งชำนาญการ',
      orgFullNameDes: 'กองกำกับการขนส่งทางบก',
      offLocDesc: 'กองกำกับการขนส่งทางบก',
      offLocCode: '1000',
    })
  })

  it('ตัดความยาวตามขนาดคอลัมน์ และแปลงค่าตัวเลข/ค่าว่าง', () => {
    const profile = mapGatewayProfile({
      username: '  user02  ',
      fullname: 'ก'.repeat(150),
      position: null,
      organization: 'ข'.repeat(200),
      off_loc_code: 10100,
    })

    expect(profile.username).toBe('user02')
    expect(profile.name).toHaveLength(100)
    expect(profile.positionDesc).toBe('')
    expect(profile.orgFullNameDes).toHaveLength(150)
    expect(profile.offLocDesc).toHaveLength(100)
    expect(profile.offLocCode).toBe('10100')
  })
})
