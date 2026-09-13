import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { authenticator } from 'otplib'
import {
  decryptSecret,
  encryptSecret,
  findBackupCode,
  generateBackupCodes,
  generateTotp,
  generateTotpSecret,
  hashBackupCodes,
  isMfaRequiredForRole,
  mfaChallengeFor,
  normalizeCode,
  parseMfaKey,
  readMfaPolicy,
  totpKeyUri,
  verifyTotp,
} from '../../server/utils/mfa'
import {
  PENDING_MFA_MAX_ATTEMPTS,
  PENDING_MFA_TTL_MS,
  SESSION_MAX_AGE_SECONDS,
  activeLogin,
  activePending,
} from '../../server/utils/session'

const key = randomBytes(32)

describe('เข้ารหัส TOTP secret (AES-256-GCM)', () => {
  it('เข้ารหัสแล้วถอดกลับได้ค่าเดิม และผลลัพธ์ต่างกันทุกครั้ง (IV สุ่ม)', () => {
    const secret = generateTotpSecret()
    const a = encryptSecret(secret, key)
    const b = encryptSecret(secret, key)

    expect(a).not.toBe(b)
    expect(a).not.toContain(secret)
    expect(decryptSecret(a, key)).toBe(secret)
  })

  it('ข้อมูลถูกแก้ไข หรือใช้ key ผิด → ถอดไม่ได้', () => {
    const blob = encryptSecret('JBSWY3DPEHPK3PXP', key)
    const [iv, tag, data] = blob.split('.')
    const tampered = [iv, tag, Buffer.from('XXXX' + data).toString('base64')].join('.')

    expect(() => decryptSecret(tampered, key)).toThrow()
    expect(() => decryptSecret(blob, randomBytes(32))).toThrow()
  })

  it('key ต้องเป็น hex 64 ตัวอักษร', () => {
    expect(parseMfaKey('a'.repeat(64))).toHaveLength(32)
    expect(() => parseMfaKey('')).toThrow()
    expect(() => parseMfaKey('xyz')).toThrow()
    expect(() => parseMfaKey(undefined)).toThrow()
  })
})

describe('TOTP', () => {
  const secret = generateTotpSecret()

  it('รหัสปัจจุบันจากแอปผ่าน และคืน step ปัจจุบัน', () => {
    const now = Date.now()
    const result = verifyTotp(generateTotp(secret), secret, null, now)
    expect(result.ok).toBe(true)
    if (result.ok) expect(Math.abs(result.step - Math.floor(now / 30_000))).toBeLessThanOrEqual(1)
  })

  it('รหัสที่ใช้ไปแล้วในช่วงเวลาเดียวกัน → replay', () => {
    const first = verifyTotp(generateTotp(secret), secret, null)
    expect(first.ok).toBe(true)
    if (!first.ok) return

    expect(verifyTotp(generateTotp(secret), secret, first.step)).toEqual({ ok: false, reason: 'replay' })
  })

  it('รหัสผิดหรือรูปแบบผิด → invalid', () => {
    const wrong = String((Number(generateTotp(secret)) + 1) % 1_000_000).padStart(6, '0')
    expect(verifyTotp(wrong, secret, null)).toEqual({ ok: false, reason: 'invalid' })
    expect(verifyTotp('12345', secret, null)).toEqual({ ok: false, reason: 'invalid' })
    expect(verifyTotp('abcdef', secret, null)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('ยอมรับรหัสของช่วงก่อนหน้า 1 ช่วง (นาฬิกามือถือช้า 30 วินาที)', () => {
    const previous = authenticator.clone({ epoch: Date.now() - 30_000 }).generate(secret)
    expect(verifyTotp(previous, secret, null).ok).toBe(true)
  })

  it('ไม่ยอมรับรหัสที่เก่ากว่า 2 ช่วง', () => {
    const old = authenticator.clone({ epoch: Date.now() - 90_000 }).generate(secret)
    const current = generateTotp(secret)
    if (old === current) return // โอกาส 1 ในล้าน
    expect(verifyTotp(old, secret, null)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('URI สำหรับ QR มีชื่อระบบและบัญชี', () => {
    const uri = totpKeyUri('user01', 'DLT แผนที่ ตรอ.', secret)
    expect(uri.startsWith('otpauth://totp/')).toBe(true)
    expect(uri).toContain(`secret=${secret}`)
    expect(decodeURIComponent(uri)).toContain('DLT แผนที่ ตรอ.')
  })
})

describe('รหัสสำรอง', { timeout: 30_000 }, () => {
  it('สร้าง 8 รหัสรูปแบบ xxxxx-xxxxx ไม่ซ้ำกัน', () => {
    const codes = generateBackupCodes()
    expect(codes).toHaveLength(8)
    expect(new Set(codes).size).toBe(8)
    for (const code of codes) expect(code).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/)
  })

  it('เก็บเฉพาะ hash และค้นเจอแม้พิมพ์ไม่มีขีด/ตัวใหญ่/เว้นวรรค', async () => {
    const codes = generateBackupCodes(3)
    const hashes = await hashBackupCodes(codes)

    expect(hashes.join()).not.toContain(codes[0]!.replace('-', ''))
    expect(await findBackupCode(codes[1]!, hashes)).toBe(1)
    expect(await findBackupCode(` ${codes[2]!.replace('-', '').toUpperCase()} `, hashes)).toBe(2)
    expect(await findBackupCode('00000-00000', hashes)).toBe(-1)
    expect(await findBackupCode('123456', hashes)).toBe(-1)
  })

  it('normalizeCode ตัดช่องว่างและขีด', () => {
    expect(normalizeCode(' 123 456 ')).toBe('123456')
    expect(normalizeCode('AbCdE-12345')).toBe('abcde12345')
  })
})

describe('นโยบาย MFA', () => {
  it('ค่าเริ่มต้น: เปิดใช้ และบังคับผู้ดูแลระบบ (99)', () => {
    expect(readMfaPolicy({})).toEqual({ enabled: true, requiredMinRole: 99 })
    expect(readMfaPolicy({ mfaEnabled: 'false', mfaRequiredMinRole: '50' })).toEqual({
      enabled: false,
      requiredMinRole: 50,
    })
  })

  const policy = { enabled: true, requiredMinRole: 99 }

  it('ผู้ดูแลระบบที่ยังไม่ตั้งค่า → ต้องตั้งค่าก่อนเข้าสู่ระบบ', () => {
    expect(mfaChallengeFor(99, false, policy)).toEqual({ required: true, setup: true })
  })

  it('ผู้ที่เปิดใช้เองแล้ว (ไม่ว่าระดับใด) → ต้องกรอกรหัส', () => {
    expect(mfaChallengeFor(10, true, policy)).toEqual({ required: true, setup: false })
  })

  it('เจ้าหน้าที่ที่ยังไม่เปิดใช้ → เข้าสู่ระบบได้เลย', () => {
    expect(mfaChallengeFor(10, false, policy)).toEqual({ required: false })
  })

  it('ปิด MFA ทั้งระบบ → ไม่ถามใคร แม้เคยเปิดใช้ไว้', () => {
    expect(mfaChallengeFor(99, true, { enabled: false, requiredMinRole: 99 })).toEqual({ required: false })
  })

  it('requiredMinRole = 0 → สมัครใจทั้งหมด', () => {
    expect(isMfaRequiredForRole(99, { enabled: true, requiredMinRole: 0 })).toBe(false)
  })
})

describe('session', () => {
  const now = 1_800_000_000_000

  it('pending MFA หมดอายุใน 5 นาที', () => {
    const pending = { uid: 1, gatewayToken: 't', setup: false, at: now, attempts: 0 }
    expect(activePending({ pending }, now + PENDING_MFA_TTL_MS - 1)).toEqual(pending)
    expect(activePending({ pending }, now + PENDING_MFA_TTL_MS + 1)).toBeNull()
  })

  it(`pending MFA ใช้ไม่ได้เมื่อกรอกผิดครบ ${PENDING_MFA_MAX_ATTEMPTS} ครั้ง`, () => {
    const pending = { uid: 1, gatewayToken: 't', setup: false, at: now, attempts: PENDING_MFA_MAX_ATTEMPTS }
    expect(activePending({ pending }, now)).toBeNull()
  })

  it('pending ไม่ถือว่าเข้าสู่ระบบ', () => {
    const pending = { uid: 1, gatewayToken: 't', setup: false, at: now, attempts: 0 }
    expect(activeLogin({ pending }, now)).toBeNull()
  })

  it('เข้าสู่ระบบแล้วใช้ได้ 8 ชั่วโมงนับจากเวลาเข้าสู่ระบบ', () => {
    const data = { uid: 7, loginAt: now }
    expect(activeLogin(data, now + SESSION_MAX_AGE_SECONDS * 1000 - 1)).toBe(7)
    expect(activeLogin(data, now + SESSION_MAX_AGE_SECONDS * 1000 + 1)).toBeNull()
  })
})
