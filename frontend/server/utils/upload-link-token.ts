import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { UPLOAD_LINK_TOKEN_PATTERN } from '#shared/upload-link'

/**
 * token ของลิงก์อัปโหลดรูป — ตรรกะล้วน ทดสอบได้โดยตรง
 *
 * token = `<id>.<nonce>.<ลายเซ็น>`
 *  - ลายเซ็น = HMAC-SHA256(secret, "qtb-map:upload-link:v1:<id>:<nonce>") ตัดเหลือ 24 byte
 *  - ฐานข้อมูลเก็บแค่ nonce จึงสร้างลิงก์เดิมให้เจ้าหน้าที่คัดลอกซ้ำได้ แต่ถ้าฐานข้อมูลรั่วก็ปลอมลิงก์ไม่ได้
 *  - เปลี่ยน nonce = ลิงก์เดิมใช้ไม่ได้ · เปลี่ยน NUXT_AUTH_SECRET = ลิงก์ทั้งหมดใช้ไม่ได้
 */

export interface ParsedUploadLinkToken {
  id: number
  nonce: string
  signature: string
}

export function newUploadLinkNonce(): string {
  return randomBytes(16).toString('base64url')
}

function sign(secret: string, id: number, nonce: string): string {
  return createHmac('sha256', secret)
    .update(`qtb-map:upload-link:v1:${id}:${nonce}`)
    .digest()
    .subarray(0, 24)
    .toString('base64url')
}

export function buildUploadLinkToken(secret: string, id: number, nonce: string): string {
  return `${id}.${nonce}.${sign(secret, id, nonce)}`
}

export function parseUploadLinkToken(token: string | null | undefined): ParsedUploadLinkToken | null {
  if (!token || token.length > 80) return null
  const match = UPLOAD_LINK_TOKEN_PATTERN.exec(token)
  if (!match) return null
  return { id: Number(match[1]), nonce: match[2]!, signature: match[3]! }
}

/** ตรวจลายเซ็นและ nonce ปัจจุบันของลิงก์ — เทียบแบบ timing-safe */
export function verifyUploadLinkToken(
  secret: string,
  parsed: ParsedUploadLinkToken,
  currentNonce: string,
): boolean {
  const expected = Buffer.from(sign(secret, parsed.id, currentNonce))
  const given = Buffer.from(parsed.signature)
  const nonceOk =
    parsed.nonce.length === currentNonce.length &&
    timingSafeEqual(Buffer.from(parsed.nonce), Buffer.from(currentNonce))
  const signatureOk = expected.length === given.length && timingSafeEqual(expected, given)
  return nonceOk && signatureOk
}
