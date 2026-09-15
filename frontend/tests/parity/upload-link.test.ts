import { describe, expect, it } from 'vitest'
import {
  UPLOAD_LINK_DEFAULT_DAYS,
  createUploadLinkSchema,
  updateUploadLinkSchema,
  uploadLinkStatus,
} from '#shared/upload-link'
import {
  buildUploadLinkToken,
  newUploadLinkNonce,
  parseUploadLinkToken,
  verifyUploadLinkToken,
} from '../../server/utils/upload-link-token'

/**
 * ลิงก์ให้ ตรอ. อัปโหลดรูปเอง — token, สถานะ และค่าที่รับจากเจ้าหน้าที่ (ไม่แตะฐานข้อมูล)
 */

const SECRET = 'test-secret-that-is-at-least-32-characters-long'

describe('token ของลิงก์', () => {
  it('สร้างแล้วอ่านกลับได้ และตรวจผ่านกับ nonce ปัจจุบัน', () => {
    const nonce = newUploadLinkNonce()
    const token = buildUploadLinkToken(SECRET, 42, nonce)
    const parsed = parseUploadLinkToken(token)

    expect(nonce).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(parsed).toEqual({ id: 42, nonce, signature: expect.stringMatching(/^[A-Za-z0-9_-]{32}$/) })
    expect(verifyUploadLinkToken(SECRET, parsed!, nonce)).toBe(true)
  })

  it('สร้างลิงก์ใหม่ (nonce เปลี่ยน) แล้วลิงก์เดิมใช้ไม่ได้', () => {
    const oldNonce = newUploadLinkNonce()
    const oldToken = parseUploadLinkToken(buildUploadLinkToken(SECRET, 7, oldNonce))!
    const newNonce = newUploadLinkNonce()

    expect(verifyUploadLinkToken(SECRET, oldToken, newNonce)).toBe(false)
  })

  it('ปลอมลายเซ็น เปลี่ยน id หรือใช้ secret อื่นไม่ผ่าน', () => {
    const nonce = newUploadLinkNonce()
    const token = buildUploadLinkToken(SECRET, 5, nonce)
    const parsed = parseUploadLinkToken(token)!

    const tampered = { ...parsed, signature: `${parsed.signature.slice(0, -1)}${parsed.signature.endsWith('A') ? 'B' : 'A'}` }
    expect(verifyUploadLinkToken(SECRET, tampered, nonce)).toBe(false)

    // ใช้ nonce และลายเซ็นของลิงก์ id 5 กับ id 6 — ต้องไม่ผ่าน
    expect(verifyUploadLinkToken(SECRET, { ...parsed, id: 6 }, nonce)).toBe(false)

    expect(verifyUploadLinkToken('another-secret-that-is-also-32-characters!', parsed, nonce)).toBe(false)
  })

  it.each([
    '',
    'abc',
    '0.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    '1.short.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    '1.AAAAAAAAAAAAAAAAAAAAAA.short',
    '1.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.extra',
    '../../etc/passwd',
    `1.${'A'.repeat(22)}.${'A'.repeat(32)}${'x'.repeat(60)}`,
  ])('ปฏิเสธ token รูปแบบผิด %j', (token) => {
    expect(parseUploadLinkToken(token)).toBeNull()
  })
})

describe('สถานะลิงก์', () => {
  const base = { enabled: true, expired: false, uploadCount: 3, maxUploads: 30 }

  it.each([
    [base, 'active'],
    [{ ...base, enabled: false }, 'disabled'],
    [{ ...base, expired: true }, 'expired'],
    [{ ...base, uploadCount: 30 }, 'full'],
    // ปิดอยู่มาก่อนหมดอายุและครบจำนวน
    [{ ...base, enabled: false, expired: true, uploadCount: 30 }, 'disabled'],
    [{ ...base, expired: true, uploadCount: 30 }, 'expired'],
  ] as const)('%j → %s', (input, expected) => {
    expect(uploadLinkStatus(input)).toBe(expected)
  })
})

describe('ค่าที่เจ้าหน้าที่ส่งมา', () => {
  it('สร้างลิงก์ใช้ระยะเวลาเริ่มต้นเมื่อไม่ระบุ และรับเฉพาะตัวเลือกที่กำหนด', () => {
    expect(createUploadLinkSchema.parse({})).toEqual({ days: UPLOAD_LINK_DEFAULT_DAYS })
    expect(createUploadLinkSchema.parse({ days: '30' })).toEqual({ days: 30 })
    expect(createUploadLinkSchema.safeParse({ days: 2 }).success).toBe(false)
    expect(createUploadLinkSchema.safeParse({ days: 365 }).success).toBe(false)
  })

  it('แก้ไขลิงก์ต้องระบุอย่างน้อยหนึ่งค่า', () => {
    expect(updateUploadLinkSchema.safeParse({}).success).toBe(false)
    expect(updateUploadLinkSchema.parse({ enabled: false })).toEqual({ enabled: false })
    expect(updateUploadLinkSchema.parse({ days: 14 })).toEqual({ days: 14 })
    expect(updateUploadLinkSchema.safeParse({ enabled: 'yes' }).success).toBe(false)
  })
})
