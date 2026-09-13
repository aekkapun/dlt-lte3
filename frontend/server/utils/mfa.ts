import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { authenticator as baseAuthenticator } from 'otplib'

/**
 * MFA ปัจจัยที่สอง — TOTP (RFC 6238) ใช้กับ Google Authenticator / Microsoft Authenticator ได้
 *
 * Gateway ยืนยันเฉพาะรหัสผ่าน (ปัจจัยแรก) — MFA เป็นของระบบนี้ทั้งหมด
 * ส่วนนี้ไม่แตะฐานข้อมูล จึงทดสอบได้โดยไม่ต้องบูต Nitro
 */

export const TOTP_STEP_SECONDS = 30
export const BACKUP_CODE_COUNT = 8

/** ยอมรับรหัสคลาดเคลื่อน ±1 ช่วง (±30 วินาที) เผื่อนาฬิกามือถือเพี้ยน */
const authenticator = baseAuthenticator.clone({ window: 1, step: TOTP_STEP_SECONDS })

/** แปลง key hex 64 ตัว (32 ไบต์) — โยน error ถ้ารูปแบบไม่ถูกต้อง */
export function parseMfaKey(hex: string | undefined): Buffer {
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('NUXT_MFA_SECRET_KEY ต้องเป็น hex 64 ตัวอักษร (32 ไบต์)')
  }
  return Buffer.from(hex, 'hex')
}

/** เข้ารหัส TOTP secret ด้วย AES-256-GCM — รูปแบบ `iv.tag.ciphertext` (base64) */
export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.')
}

/** ถอดรหัส — โยน error ถ้าข้อมูลถูกแก้ไขหรือ key ไม่ตรง */
export function decryptSecret(blob: string, key: Buffer): string {
  const parts = blob.split('.')
  if (parts.length !== 3) throw new Error('รูปแบบ secret ที่เข้ารหัสไม่ถูกต้อง')
  const [iv, tag, data] = parts.map((p) => Buffer.from(p, 'base64'))
  const decipher = createDecipheriv('aes-256-gcm', key, iv!)
  decipher.setAuthTag(tag!)
  return Buffer.concat([decipher.update(data!), decipher.final()]).toString('utf8')
}

export function generateTotpSecret(): string {
  return authenticator.generateSecret()
}

/** URI สำหรับสร้าง QR code — ชื่อบัญชีแสดงในแอป Authenticator */
export function totpKeyUri(accountName: string, issuer: string, secret: string): string {
  return authenticator.keyuri(accountName, issuer, secret)
}

/** สร้างรหัสปัจจุบัน — ใช้ในการทดสอบเท่านั้น */
export function generateTotp(secret: string): string {
  return authenticator.generate(secret)
}

/** เอาช่องว่าง/ขีดออกจากรหัสที่ผู้ใช้พิมพ์ */
export function normalizeCode(code: unknown): string {
  return String(code ?? '').replace(/[\s-]+/g, '').toLowerCase()
}

export type TotpCheck = { ok: true; step: number } | { ok: false; reason: 'invalid' | 'replay' }

/**
 * ตรวจรหัส 6 หลัก พร้อมกันการใช้รหัสเดิมซ้ำ
 * `step` ที่คืนมาต้องบันทึกเป็น `last_used_step` ทุกครั้งที่ผ่าน
 */
export function verifyTotp(
  code: string,
  secret: string,
  lastUsedStep: number | null,
  nowMs: number = Date.now(),
): TotpCheck {
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: 'invalid' }

  const delta = authenticator.checkDelta(code, secret)
  if (delta === null) return { ok: false, reason: 'invalid' }

  const step = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS) + delta

  if (lastUsedStep !== null && step <= lastUsedStep) return { ok: false, reason: 'replay' }

  return { ok: true, step }
}

/** รหัสสำรอง 8 ชุด รูปแบบ `xxxxx-xxxxx` — แสดงผู้ใช้ครั้งเดียว เก็บเฉพาะ hash */
export function generateBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const hex = randomBytes(5).toString('hex')
    return `${hex.slice(0, 5)}-${hex.slice(5)}`
  })
}

export function hashBackupCodes(codes: string[]): Promise<string[]> {
  return Promise.all(codes.map((code) => bcrypt.hash(normalizeCode(code), 10)))
}

/** คืน index ของรหัสสำรองที่ตรง หรือ -1 */
export async function findBackupCode(code: string, hashes: readonly string[]): Promise<number> {
  const normalized = normalizeCode(code)
  if (!/^[0-9a-f]{10}$/.test(normalized)) return -1

  for (let i = 0; i < hashes.length; i++) {
    if (await bcrypt.compare(normalized, hashes[i]!)) return i
  }
  return -1
}

export interface MfaPolicy {
  enabled: boolean
  /** role ตั้งแต่ค่านี้ขึ้นไปต้องใช้ MFA — 0 = ไม่บังคับใคร */
  requiredMinRole: number
}

export function readMfaPolicy(config: { mfaEnabled?: unknown; mfaRequiredMinRole?: unknown }): MfaPolicy {
  const enabled = String(config.mfaEnabled ?? 'true').toLowerCase() !== 'false'
  const parsed = Number(config.mfaRequiredMinRole)
  return { enabled, requiredMinRole: Number.isFinite(parsed) ? parsed : 99 }
}

export function isMfaRequiredForRole(role: number, policy: MfaPolicy): boolean {
  return policy.enabled && policy.requiredMinRole > 0 && role >= policy.requiredMinRole
}

/** หลังผ่านรหัสผ่านแล้ว ต้องผ่าน MFA ต่อหรือไม่ และต้องตั้งค่าใหม่หรือไม่ */
export function mfaChallengeFor(
  role: number,
  hasEnabledMfa: boolean,
  policy: MfaPolicy,
): { required: false } | { required: true; setup: boolean } {
  if (!policy.enabled) return { required: false }
  if (hasEnabledMfa) return { required: true, setup: false }
  if (isMfaRequiredForRole(role, policy)) return { required: true, setup: true }
  return { required: false }
}
