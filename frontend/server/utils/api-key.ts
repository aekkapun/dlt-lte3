import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * API key ของระบบภายนอก — ตรรกะล้วน ไม่แตะ h3 (ทดสอบได้โดยตรง)
 *
 * เก็บเฉพาะ SHA-256 ของ key ใน environment variable:
 *   NUXT_EXTERNAL_API_KEYS=one-app:<sha256 hex>,inspection-locator:<sha256 hex>
 *
 * key จริงสุ่ม 32 byte จึงไม่ต้องใช้ hash แบบช้า (bcrypt) — ไม่มีทางเดาได้อยู่แล้ว
 * สร้าง key ใหม่ด้วย `npm run api-key:new -- <ชื่อระบบ>`
 */

export interface ApiClientEntry {
  name: string
  hash: Buffer
}

export interface ParsedApiKeys {
  clients: ApiClientEntry[]
  /** รายการที่รูปแบบผิด — ใช้ log เตือนผู้ดูแล (ไม่มีค่า hash ปนออกไป) */
  invalid: string[]
}

const CLIENT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/i
const SHA256_HEX = /^[0-9a-f]{64}$/i

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex')
}

export function parseApiKeyConfig(raw: string | undefined | null): ParsedApiKeys {
  const clients: ApiClientEntry[] = []
  const invalid: string[] = []
  const seen = new Set<string>()

  for (const entry of String(raw ?? '').split(/[,\n]/)) {
    const trimmed = entry.trim()
    if (!trimmed) continue

    const separator = trimmed.lastIndexOf(':')
    const name = separator > 0 ? trimmed.slice(0, separator).trim() : ''
    const hash = separator > 0 ? trimmed.slice(separator + 1).trim() : ''

    if (!CLIENT_NAME.test(name) || !SHA256_HEX.test(hash)) {
      invalid.push(name || '(ไม่มีชื่อ)')
      continue
    }

    if (seen.has(hash.toLowerCase())) {
      invalid.push(`${name} (hash ซ้ำ)`)
      continue
    }

    seen.add(hash.toLowerCase())
    clients.push({ name, hash: Buffer.from(hash, 'hex') })
  }

  return { clients, invalid }
}

/** อ่าน key จาก header `X-API-Key` หรือ `Authorization: Bearer <key>` — ไม่รับจาก query string (หลุดลง log) */
export function extractApiKey(headers: {
  apiKey?: string | null
  authorization?: string | null
}): string | null {
  const direct = headers.apiKey?.trim()
  if (direct) return direct

  const match = /^Bearer\s+(\S+)\s*$/i.exec(headers.authorization ?? '')
  return match ? match[1]! : null
}

/** หา client จาก key — เทียบทุกรายการด้วย timingSafeEqual ไม่หยุดกลางทาง */
export function findApiClient(key: string | null, clients: readonly ApiClientEntry[]): string | null {
  if (!key || key.length > 256) return null

  const candidate = Buffer.from(hashApiKey(key), 'hex')
  let found: string | null = null

  for (const client of clients) {
    if (timingSafeEqual(candidate, client.hash) && found === null) {
      found = client.name
    }
  }

  return found
}
