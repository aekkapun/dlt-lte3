import type { H3Event } from 'h3'
import { extractApiKey, findApiClient, parseApiKeyConfig, type ParsedApiKeys } from './api-key'

/**
 * ตรวจ API key ของระบบภายนอกที่เรียก /api/v1/*
 *
 * - key ผิดหรือไม่ส่งมา → 401 และนับโควตาความพยายามต่อ IP
 * - แต่ละระบบมีโควตาต่อนาทีของตัวเอง (`NUXT_EXTERNAL_API_RATE_LIMIT`)
 * - ยังไม่ตั้ง key ใดเลย → 503 (API ปิดอยู่) แทนการเปิดให้ใครก็เรียกได้
 */

let cachedRaw: string | null = null
let cachedKeys: ParsedApiKeys = { clients: [], invalid: [] }

function loadKeys(raw: string): ParsedApiKeys {
  if (raw === cachedRaw) return cachedKeys

  cachedRaw = raw
  cachedKeys = parseApiKeyConfig(raw)

  if (cachedKeys.invalid.length) {
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        message: 'NUXT_EXTERNAL_API_KEYS มีรายการที่รูปแบบไม่ถูกต้อง (ต้องเป็น ชื่อ:sha256hex)',
        entries: cachedKeys.invalid,
      }),
    )
  }

  return cachedKeys
}

export function requireApiClient(event: H3Event): string {
  const config = useRuntimeConfig(event)
  const { clients } = loadKeys(String(config.externalApiKeys ?? ''))

  if (clients.length === 0) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'ยังไม่ได้เปิดใช้งาน API สำหรับระบบภายนอก',
    })
  }

  const key = extractApiKey({
    apiKey: getRequestHeader(event, 'x-api-key'),
    authorization: getRequestHeader(event, 'authorization'),
  })

  const client = findApiClient(key, clients)

  if (!client) {
    consumeRateLimit(`api-v1-auth-fail:${getClientIp(event)}`, { limit: 30, windowMs: 60_000 })
    setResponseHeader(event, 'WWW-Authenticate', 'Bearer realm="dlt-inspection-api"')
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: key ? 'API key ไม่ถูกต้อง' : 'ต้องส่ง API key ใน header X-API-Key',
    })
  }

  const limit = Math.max(1, Number.parseInt(String(config.externalApiRateLimit ?? '300'), 10) || 300)
  consumeRateLimit(`api-v1:${client}`, { limit, windowMs: 60_000 })

  event.context.apiClient = client
  return client
}

/**
 * origin ของระบบนี้ — ใช้สร้างลิงก์รูปให้ระบบภายนอก
 * path ของรูปมี base path อยู่แล้ว (appPath) จึงใช้เฉพาะ origin ดู toPublicPhotos
 */
export function publicBaseUrl(event: H3Event): string {
  const configured = String(useRuntimeConfig(event).siteUrl ?? '').trim()
  if (configured) return configured.replace(/\/+$/, '')
  return getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
}
