import { parseTileCoords } from '#shared/gis'

/**
 * GET /api/gis/tile/:z/:y/:x — proxy tile แผนที่ฐาน DLT GIS Center
 *
 * **เปิดสาธารณะ** เพราะหน้า `/map` เข้าได้โดยไม่ต้อง login (ตามระบบเดิม — คำถามข้อ 11.5)
 * จึงป้องกันโควตาด้วย 3 ชั้นแทนการบังคับ login:
 *   1. ตรวจพิกัด tile ให้อยู่ในช่วงที่มีภาพจริง (`parseTileCoords`)
 *   2. cache ในหน่วยความจำ (LRU) + ให้เบราว์เซอร์/Nginx cache 1 วัน
 *   3. จำกัดจำนวนคำขอที่ **ต้องไปถึง GIS Center** ต่อ IP (cache hit ไม่นับ)
 */

const CACHE_MAX_ENTRIES = 2000
const CACHE_TTL_MS = 24 * 60 * 60 * 1000

const tileCache = new Map<string, { body: Buffer; type: string; at: number }>()

function cacheGet(key: string) {
  const hit = tileCache.get(key)
  if (!hit) return null

  if (Date.now() - hit.at > CACHE_TTL_MS) {
    tileCache.delete(key)
    return null
  }

  // LRU — ย้ายไปท้ายสุด
  tileCache.delete(key)
  tileCache.set(key, hit)
  return hit
}

function cacheSet(key: string, body: Buffer, type: string) {
  if (tileCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = tileCache.keys().next().value
    if (oldest !== undefined) tileCache.delete(oldest)
  }
  tileCache.set(key, { body, type, at: Date.now() })
}

export default defineEventHandler(async (event) => {
  const coords = parseTileCoords(
    getRouterParam(event, 'z'),
    getRouterParam(event, 'y'),
    getRouterParam(event, 'x'),
  )

  if (!coords) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'พิกัด tile ไม่ถูกต้อง',
    })
  }

  if (!gisConfigured()) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'ยังไม่ได้ตั้งค่า DLT GIS Center',
    })
  }

  const key = `${coords.z}/${coords.y}/${coords.x}`
  let hit = cacheGet(key)

  if (!hit) {
    // หนึ่งหน้าจอใช้ราว 20–40 tile การเลื่อน/ซูมต่อเนื่องจึงต้องให้เพดานสูงพอ
    consumeRateLimit(`gis-tile:${getClientIp(event)}`, { limit: 600, windowMs: 60_000 })

    try {
      const res = await dltFetch(`${gisServiceUrl(GIS_BASEMAP_SERVICE)}/tile/${key}`)
      const type = res.headers.get('content-type') ?? ''

      if (!res.ok || !type.startsWith('image/')) {
        await res.body?.cancel()
        throw new Error(`HTTP ${res.status} ${type}`)
      }

      const body = Buffer.from(await res.arrayBuffer())
      cacheSet(key, body, type)
      hit = { body, type, at: Date.now() }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          ts: new Date().toISOString(),
          event: 'gis_tile_failure',
          tile: key,
          message: networkErrorCode(err),
        }),
      )

      throw createError({
        statusCode: 502,
        statusMessage: 'Bad Gateway',
        message: 'โหลดแผนที่ฐานไม่สำเร็จ',
      })
    }
  }

  setHeader(event, 'Content-Type', hit.type)
  // tile ไม่มีข้อมูลส่วนบุคคล — ให้ proxy กลาง (Nginx) cache ได้ด้วย ช่วยประหยัดโควตา
  setHeader(event, 'Cache-Control', 'public, max-age=86400')
  return hit.body
})
