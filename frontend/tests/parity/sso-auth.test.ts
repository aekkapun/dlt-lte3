import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { jwtVerify } from 'jose'
import {
  AuthUnavailableError,
  generateAuthKey,
  hashPasswordForYii,
  parseSsoResponse,
  verifyYiiPassword,
} from '../../server/utils/sso-auth'

/**
 * Parity test — login ผ่าน SSO โดยตรงจาก Nuxt (แทน Yii2 `models/AuthService.php`)
 */

const here = dirname(fileURLToPath(import.meta.url))
const yiiRoot = resolve(here, '../../..')

function phpAvailable(): boolean {
  try {
    execFileSync('php', ['-v'], { stdio: 'pipe' })
    execFileSync('php', ['-r', `exit(is_file(${JSON.stringify(`${yiiRoot}/vendor/yiisoft/yii2/Yii.php`)}) ? 0 : 1);`], {
      stdio: 'pipe',
    })
    return true
  } catch {
    return false
  }
}

/** ข้อมูลตัวอย่างตามรูปแบบที่ `AuthService::upsertFromSso()` อ่าน */
const ssoData = {
  id: '1100000000011',
  username: '1100000000011',
  title: 'นาย',
  name: 'สมชาย',
  surname: 'ขยันดี',
  positionDesc: 'นักวิชาการขนส่งชำนาญการ',
  offLocDesc: 'สำนักวิศวกรรมยานยนต์',
  orgFullNameDes: 'กรมการขนส่งทางบก',
  offLocCode: '00100',
  accessToken: 'secret-token-from-sso',
}

describe('parseSsoResponse — เทียบกับ AuthService::authenticateSso()', () => {
  it('status = 1 พร้อมข้อมูลครบ → ยอมรับ และไม่เก็บ accessToken', () => {
    const result = parseSsoResponse({ status: 1, message: 'ok', data: ssoData })

    expect(result.kind).toBe('accepted')
    if (result.kind !== 'accepted') return

    expect(result.profile.id).toBe('1100000000011')
    expect(result.profile.offLocCode).toBe('00100')
    expect(result.profile).not.toHaveProperty('accessToken')
  })

  it('status เป็น string "1" → ยอมรับ (Yii2 เทียบด้วย != แบบ loose)', () => {
    expect(parseSsoResponse({ status: '1', data: ssoData }).kind).toBe('accepted')
  })

  it('รูปแบบที่ SSO จริงตอบเมื่อไม่ส่งรหัสผ่าน → ปฏิเสธ', () => {
    // ตอบกลับจริงจาก tpms.dlt.go.th เมื่อ 13 ก.ย. 2569
    const raw = { status: 400, message: 'Need username and password.', data: '' }
    expect(parseSsoResponse(raw)).toEqual({ kind: 'rejected' })
  })

  it.each([null, undefined, 'html error page', {}, { status: 0 }, { status: 2, data: ssoData }])(
    'ผลตอบกลับที่ไม่ใช่ status 1 (%j) → ปฏิเสธ',
    (raw) => {
      expect(parseSsoResponse(raw)).toEqual({ kind: 'rejected' })
    },
  )

  it('status 1 แต่ไม่มี data → ถือเป็นความผิดพลาดของ SSO (Yii2 โยน Exception)', () => {
    expect(() => parseSsoResponse({ status: 1, data: '' })).toThrow(AuthUnavailableError)
    expect(() => parseSsoResponse({ status: 1 })).toThrow(AuthUnavailableError)
  })

  it('status 1 แต่ไม่มี data.id → ถือเป็นความผิดพลาดของ SSO', () => {
    const { id: _id, ...withoutId } = ssoData
    expect(() => parseSsoResponse({ status: 1, data: withoutId })).toThrow(AuthUnavailableError)
    expect(() => parseSsoResponse({ status: 1, data: { ...ssoData, id: '' } })).toThrow(
      AuthUnavailableError,
    )
  })

  it('ไม่มีตำแหน่งหรือสำนักงาน (NOT NULL ในตาราง user) → invalid_profile', () => {
    const result = parseSsoResponse({
      status: 1,
      data: { ...ssoData, positionDesc: '', offLocCode: null },
    })

    expect(result).toEqual({ kind: 'invalid_profile', fields: ['positionDesc', 'offLocCode'] })
  })

  it('ยาวเกิน User::rules() → invalid_profile', () => {
    const result = parseSsoResponse({
      status: 1,
      data: { ...ssoData, offLocDesc: 'ก'.repeat(101) },
    })

    expect(result).toEqual({ kind: 'invalid_profile', fields: ['offLocDesc'] })
  })

  it('ค่าตัวเลขจาก SSO ถูกแปลงเป็น string และค่าว่างของฟิลด์ไม่บังคับเป็น null', () => {
    const result = parseSsoResponse({
      status: 1,
      data: { ...ssoData, id: 1100000000011, offLocCode: 100, title: '', orgFullNameDes: undefined },
    })

    expect(result.kind).toBe('accepted')
    if (result.kind !== 'accepted') return

    expect(result.profile.id).toBe('1100000000011')
    expect(result.profile.offLocCode).toBe('100')
    expect(result.profile.title).toBeNull()
    expect(result.profile.orgFullNameDes).toBeNull()
  })
})

// bcrypt cost 13 และการบูต PHP ใช้เวลาหลายวินาทีเมื่อเครื่องทำงานหนัก — ค่าเริ่มต้น 5 วินาทีไม่พอ
describe('password hash — ต้องใช้ร่วมกับ Yii2 ได้', { timeout: 30_000 }, () => {
  it('hash ที่ Nuxt สร้างขึ้นต้นด้วย $2y$13$ ตามรูปแบบที่ Yii2 ยอมรับ', async () => {
    const hash = await hashPasswordForYii('รหัสผ่าน-ทดสอบ')
    expect(hash).toMatch(/^\$2y\$13\$[./0-9A-Za-z]{53}$/)
    expect(await verifyYiiPassword('รหัสผ่าน-ทดสอบ', hash)).toBe(true)
    expect(await verifyYiiPassword('รหัสผิด', hash)).toBe(false)
  })

  it('hash ว่างหรือผิดรูปแบบ → ไม่ผ่าน (ไม่โยน error)', async () => {
    expect(await verifyYiiPassword('x', null)).toBe(false)
    expect(await verifyYiiPassword('x', '')).toBe(false)
    expect(await verifyYiiPassword('x', 'plain-text')).toBe(false)
    expect(await verifyYiiPassword('', '$2y$13$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234')).toBe(false)
  })

  it('auth_key ยาว 32 ตัวอักษรจากชุด [A-Za-z0-9_-] และไม่ซ้ำกัน', () => {
    const a = generateAuthKey()
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(generateAuthKey()).not.toBe(a)
  })

  describe.skipIf(!phpAvailable())('ข้ามภาษากับ yii\\base\\Security จริง', () => {
    const bootstrap = `require ${JSON.stringify(`${yiiRoot}/vendor/autoload.php`)}; require ${JSON.stringify(`${yiiRoot}/vendor/yiisoft/yii2/Yii.php`)};`

    it('Yii2 ตรวจ hash ที่ Nuxt สร้างผ่าน', async () => {
      const hash = await hashPasswordForYii('รหัสผ่าน-ทดสอบ')
      const out = execFileSync(
        'php',
        [
          '-r',
          `${bootstrap} $s = new yii\\base\\Security(); echo json_encode([$s->validatePassword($argv[1], $argv[2]), $s->validatePassword('wrong', $argv[2])]);`,
          '--',
          'รหัสผ่าน-ทดสอบ',
          hash,
        ],
        { encoding: 'utf8' },
      )

      expect(JSON.parse(out)).toEqual([true, false])
    })

    it('Nuxt ตรวจ hash ที่ Yii2 สร้างผ่าน (โหมด A001 = N ใช้ hash เดิมในฐานข้อมูล)', async () => {
      const hash = execFileSync(
        'php',
        [
          '-r',
          `${bootstrap} $s = new yii\\base\\Security(); $s->passwordHashCost = 4; echo $s->generatePasswordHash($argv[1]);`,
          '--',
          'รหัสผ่าน-ทดสอบ',
        ],
        { encoding: 'utf8' },
      ).trim()

      expect(hash).toMatch(/^\$2y\$04\$/)
      expect(await verifyYiiPassword('รหัสผ่าน-ทดสอบ', hash)).toBe(true)
      expect(await verifyYiiPassword('รหัสผิด', hash)).toBe(false)
    })
  })
})

describe('issueAuthToken — Nuxt ออก token เอง', () => {
  const SECRET = 'parity-test-secret-value-at-least-32-chars-long'
  const ISSUER = 'DLT_INSPECTION_LOCATOR'

  let issueAuthToken: typeof import('../../server/utils/auth').issueAuthToken

  beforeAll(async () => {
    ;(globalThis as Record<string, unknown>).useRuntimeConfig = () => ({
      authSecret: SECRET,
      authIssuer: ISSUER,
    })
    ;({ issueAuthToken } = await import('../../server/utils/auth'))
  })

  it('claim / issuer / อายุ ตรงกับ Yii2 Jwt::issue() — อ่านได้ด้วยตัวตรวจเดิม', async () => {
    const before = Math.floor(Date.now() / 1000)

    const { token, expiresIn } = await issueAuthToken({
      id: 42,
      username: '1100000000011',
      role: 99,
      fullName: 'นายสมชาย ขยันดี',
      offLocCode: '00100',
      offLocDesc: 'สำนักวิศวกรรมยานยนต์',
    })

    const { payload, protectedHeader } = await jwtVerify(token, new TextEncoder().encode(SECRET), {
      issuer: ISSUER,
      algorithms: ['HS256'],
    })

    expect(expiresIn).toBe(28_800)
    expect(protectedHeader).toEqual({ alg: 'HS256', typ: 'JWT' })
    expect(payload).toMatchObject({
      uid: 42,
      username: '1100000000011',
      role: 99,
      fullName: 'นายสมชาย ขยันดี',
      offLocCode: '00100',
      offLocDesc: 'สำนักวิศวกรรมยานยนต์',
    })
    expect(payload.iat).toBeGreaterThanOrEqual(before)
    expect(payload.nbf).toBe(payload.iat)
    expect(payload.exp).toBe(payload.iat! + 28_800)
  })
})
