import type { H3Event } from 'h3'
import QRCode from 'qrcode'
import type { MfaSetupResponse, MfaStatus } from '#shared/schemas/mfa'
import type { MfaRecord } from '../services/mfa.service'

/**
 * งาน MFA ที่ต้องใช้ runtime config และฐานข้อมูล — ใช้ร่วมกันหลาย endpoint
 */

export function mfaPolicy(): MfaPolicy {
  return readMfaPolicy(useRuntimeConfig())
}

function mfaKey(): Buffer {
  try {
    return parseMfaKey(String(useRuntimeConfig().mfaSecretKey ?? ''))
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        event: 'mfa_config_error',
        message: (err as Error).message,
      }),
    )
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal Server Error',
      message: 'ระบบยืนยันตัวตนสองขั้นตอนยังไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
    })
  }
}

/** ตรวจว่ากุญแจเข้ารหัสพร้อม ก่อนเริ่มขั้นตอนที่ต้องใช้ MFA */
export function assertMfaConfigured(): void {
  mfaKey()
}

/** จำกัดการกรอกรหัสต่อผู้ใช้และต่อ IP — 5 ครั้งต่อ 5 นาที */
export function consumeMfaAttempt(event: H3Event, userId: number): void {
  consumeRateLimit(`mfa:user:${userId}`, { limit: 5, windowMs: 5 * 60_000 })
  consumeRateLimit(`mfa:ip:${getClientIp(event)}`, { limit: 20, windowMs: 5 * 60_000 })
}

/** กรอกรหัสถูกแล้ว — ล้างตัวนับของผู้ใช้ ไม่ให้การเข้าออกระบบบ่อยครั้งทำให้ถูกบล็อก (ตัวนับต่อ IP คงไว้) */
export function resetMfaAttempts(userId: number): void {
  resetRateLimit(`mfa:user:${userId}`)
}

export function mfaStatusOf(record: MfaRecord | null, role: number): MfaStatus {
  const policy = mfaPolicy()
  return {
    available: policy.enabled,
    enabled: record?.enabled === true,
    required: isMfaRequiredForRole(role, policy),
    enabledAt: record?.enabled ? record.enabledAt : null,
    backupCodesRemaining: record?.enabled ? record.backupCodes.length : 0,
  }
}

/** สร้าง secret ใหม่ (ยังไม่เปิดใช้) และ QR code สำหรับสแกน */
export async function beginMfaSetup(userId: number, username: string): Promise<MfaSetupResponse> {
  const key = mfaKey()
  const existing = await findMfa(userId)

  if (existing?.enabled) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Conflict',
      message: 'บัญชีนี้เปิดใช้การยืนยันตัวตนสองขั้นตอนอยู่แล้ว',
    })
  }

  const secret = generateTotpSecret()
  await saveMfaSetup(userId, encryptSecret(secret, key))

  const issuer = String(useRuntimeConfig().mfaIssuer || 'DLT แผนที่ ตรอ.')
  const uri = totpKeyUri(username, issuer, secret)

  return {
    qrDataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 240, errorCorrectionLevel: 'M' }),
    // แบ่งกลุ่มละ 4 ตัวอักษรให้พิมพ์เองได้ง่ายเมื่อสแกนไม่ได้
    manualKey: secret.replace(/(.{4})/g, '$1 ').trim(),
    accountName: username,
    issuer,
  }
}

export type MfaCodeResult =
  | { ok: true; method: 'totp' | 'backup'; step: number | null; backupCodesRemaining: number }
  | { ok: false; reason: 'invalid' | 'replay' | 'not_configured' }

/**
 * ตรวจรหัสของผู้ใช้
 * - `allowBackup` = false ตอนยืนยันรหัสแรกของการตั้งค่า (ต้องเป็นรหัสจากแอปเท่านั้น)
 * - `requireEnabled` = false ตอนตั้งค่า (secret ยังไม่เปิดใช้)
 */
export async function checkMfaCode(
  userId: number,
  rawCode: string,
  options: { allowBackup: boolean; requireEnabled: boolean },
): Promise<MfaCodeResult> {
  const record = await findMfa(userId)

  if (!record || (options.requireEnabled && !record.enabled)) {
    return { ok: false, reason: 'not_configured' }
  }

  const code = normalizeCode(rawCode)
  const secret = decryptSecret(record.secretEnc, mfaKey())

  if (/^\d{6}$/.test(code)) {
    const result = verifyTotp(code, secret, record.lastUsedStep)
    if (!result.ok) return { ok: false, reason: result.reason }

    // ตอนตั้งค่า step จะถูกบันทึกพร้อมการเปิดใช้ ส่วนการยืนยันปกติบันทึกที่นี่
    if (record.enabled && !(await markTotpUsed(userId, result.step))) {
      return { ok: false, reason: 'replay' }
    }

    return {
      ok: true,
      method: 'totp',
      step: result.step,
      backupCodesRemaining: record.backupCodes.length,
    }
  }

  if (options.allowBackup && record.enabled) {
    const index = await findBackupCode(code, record.backupCodes)

    if (index >= 0) {
      const remaining = record.backupCodes.filter((_, i) => i !== index)
      if (!(await consumeBackupCode(userId, record.backupCodes, remaining))) {
        return { ok: false, reason: 'replay' }
      }
      return { ok: true, method: 'backup', step: null, backupCodesRemaining: remaining.length }
    }
  }

  return { ok: false, reason: 'invalid' }
}

export function mfaCodeError(reason: 'invalid' | 'replay' | 'not_configured') {
  const message =
    reason === 'replay'
      ? 'รหัสนี้ถูกใช้ไปแล้ว กรุณารอรหัสใหม่จากแอป (ประมาณ 30 วินาที)'
      : reason === 'not_configured'
        ? 'ยังไม่ได้ตั้งค่าการยืนยันตัวตนสองขั้นตอน'
        : 'รหัสยืนยันไม่ถูกต้อง'

  return createError({ statusCode: 401, statusMessage: 'Unauthorized', message })
}

export function logAuthEvent(level: 'info' | 'warn' | 'error', fields: Record<string, unknown>) {
  const line = JSON.stringify({ level, ts: new Date().toISOString(), ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.info(line)
}
