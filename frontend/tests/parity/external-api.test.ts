import { describe, expect, it } from 'vitest'
import {
  NEARBY_DEFAULT_LIMIT,
  NEARBY_DEFAULT_RADIUS_KM,
  boundingBox,
  legacyLatSchema,
  nearbyQuerySchema,
  toNearbyInspection,
  toPublicInspection,
  toPublicPhotos,
} from '#shared/external-api'
import { distanceMeters } from '#shared/coords'
import {
  extractApiKey,
  findApiClient,
  hashApiKey,
  parseApiKeyConfig,
} from '../../server/utils/api-key'

/**
 * API สำหรับระบบภายนอก — ตรวจค่าพารามิเตอร์, API key และข้อมูลที่เปิดเผย (ไม่แตะฐานข้อมูล)
 */

describe('nearbyQuerySchema', () => {
  it('ใช้ค่าเริ่มต้นเหมือน route เดิม: รัศมี 50 กม. 20 แห่ง', () => {
    const parsed = nearbyQuerySchema.parse({ lat: '13.75', lng: '100.5' })
    expect(parsed).toEqual({ lat: 13.75, lng: 100.5, radius_km: NEARBY_DEFAULT_RADIUS_KM, limit: NEARBY_DEFAULT_LIMIT })
  })

  it('รับรัศมีและจำนวนที่กำหนดเอง', () => {
    expect(nearbyQuerySchema.parse({ lat: '13', lng: '100', radius_km: '5.5', limit: '3' })).toMatchObject({
      radius_km: 5.5,
      limit: 3,
    })
  })

  it('ค่าว่างของ lat/lng ไม่กลายเป็นพิกัด 0', () => {
    expect(nearbyQuerySchema.safeParse({ lat: '', lng: '100' }).success).toBe(false)
    expect(nearbyQuerySchema.safeParse({ lng: '100' }).success).toBe(false)
    expect(legacyLatSchema.safeParse('').success).toBe(false)
  })

  it.each([
    [{ lat: 'abc', lng: '100' }],
    [{ lat: '91', lng: '100' }],
    [{ lat: '13', lng: '181' }],
    [{ lat: '13', lng: '100', radius_km: '0' }],
    [{ lat: '13', lng: '100', radius_km: '101' }],
    [{ lat: '13', lng: '100', limit: '51' }],
    [{ lat: '13', lng: '100', limit: '2.5' }],
  ])('ปฏิเสธค่าที่ไม่ถูกต้อง %j', (input) => {
    expect(nearbyQuerySchema.safeParse(input).success).toBe(false)
  })
})

describe('boundingBox', () => {
  it('ครอบวงกลมรัศมีที่ขอ — จุดบนขอบวงกลมทุกทิศอยู่ในกรอบ', () => {
    const center = { lat: 13.7563, lng: 100.5018 }
    const radiusKm = 50
    const box = boundingBox(center.lat, center.lng, radiusKm)

    for (const [dLat, dLng] of [
      [0.449, 0],
      [-0.449, 0],
      [0, 0.462],
      [0, -0.462],
    ] as const) {
      const p = { lat: center.lat + dLat, lng: center.lng + dLng }
      expect(distanceMeters(center, p) / 1000).toBeLessThanOrEqual(radiusKm)
      expect(p.lat).toBeGreaterThanOrEqual(box.minLat)
      expect(p.lat).toBeLessThanOrEqual(box.maxLat)
      expect(p.lng).toBeGreaterThanOrEqual(box.minLng)
      expect(p.lng).toBeLessThanOrEqual(box.maxLng)
    }
  })
})

describe('toPublicInspection', () => {
  const row = {
    id: 1,
    name: 'ก้าวเศรษฐ์ เซอร์วิส',
    lic_no: 'กบ.001/2567',
    exp_date: '2027-01-02',
    type_check: 'รถยนต์',
    addr: '351 ม.8',
    tambon: null,
    amphur: null,
    province: null,
    province_ab: 'กระบี่',
    tel: '084-4478789',
    open_time: 'จันทร์-เสาร์',
    status: 'ปกติ',
    lat: '8.26570000',
    lng: '98.90000000',
    // คอลัมน์ที่ห้ามหลุดออกไป แม้ query จะเผลอดึงมา
    permit_idno: '1234567890123',
    permit_name: 'นายตัวอย่าง',
  }

  it('ไม่ส่งเลขประจำตัวและชื่อผู้ได้รับใบอนุญาต', () => {
    const item = toPublicInspection(row)
    expect(item).not.toHaveProperty('permit_idno')
    expect(item).not.toHaveProperty('permit_name')
  })

  it('แปลงพิกัดเป็นตัวเลข เติมชื่อจังหวัด และสร้างลิงก์นำทาง', () => {
    const item = toPublicInspection(row)
    expect(item.lat).toBe(8.2657)
    expect(item.lng).toBe(98.9)
    expect(item.province).toBe('กระบี่')
    expect(item.directions_url).toBe('https://www.google.com/maps/dir/?api=1&destination=8.2657%2C98.9')
  })

  it('ไม่มีลิงก์นำทางเมื่อไม่มีพิกัด', () => {
    expect(toPublicInspection({ ...row, lat: null, lng: '0' }).directions_url).toBeNull()
  })

  it('ปัดระยะทางเป็น 3 ตำแหน่ง และ photos เป็น array ว่างเมื่อไม่มีรูป', () => {
    const item = toNearbyInspection({ ...row, distance_km: '1.23456789' })
    expect(item.distance_km).toBe(1.235)
    expect(item.photos).toEqual([])
  })

  it('แนบรูปเป็น URL เต็ม โดยไม่มี / ซ้อน', () => {
    const photos = toPublicPhotos(
      [{ id: 281, thumbnailUrl: '/api/public/photos/281?size=thumb', url: '/api/public/photos/281' }],
      'https://inspection.dlt.go.th/',
    )
    expect(photos).toEqual([
      {
        id: 281,
        thumbnail_url: 'https://inspection.dlt.go.th/api/public/photos/281?size=thumb',
        url: 'https://inspection.dlt.go.th/api/public/photos/281',
      },
    ])
    expect(toNearbyInspection(row, photos).photos).toHaveLength(1)
    expect(toPublicPhotos(undefined, 'https://x')).toEqual([])
  })

  it('deploy ใต้ path ย่อย: path ของรูปมี base path แล้ว ไม่ต่อซ้ำไม่ว่า NUXT_SITE_URL จะมี path หรือไม่', () => {
    const input = [{ id: 1, thumbnailUrl: '/qtb-map/api/public/photos/1?size=thumb', url: '/qtb-map/api/public/photos/1' }]
    const expected = [
      {
        id: 1,
        thumbnail_url: 'https://tss.dlt.go.th/qtb-map/api/public/photos/1?size=thumb',
        url: 'https://tss.dlt.go.th/qtb-map/api/public/photos/1',
      },
    ]
    expect(toPublicPhotos(input, 'https://tss.dlt.go.th')).toEqual(expected)
    expect(toPublicPhotos(input, 'https://tss.dlt.go.th/qtb-map')).toEqual(expected)
    expect(toPublicPhotos(input, 'https://tss.dlt.go.th/qtb-map/')).toEqual(expected)
  })
})

describe('API key', () => {
  const oneAppKey = 'dltil_one-app-test-key'
  const locatorKey = 'dltil_locator-test-key'
  const config = `one-app:${hashApiKey(oneAppKey)}, inspection-locator:${hashApiKey(locatorKey).toUpperCase()}`

  it('อ่านรายการ ชื่อ:hash หลายระบบ', () => {
    const parsed = parseApiKeyConfig(config)
    expect(parsed.invalid).toEqual([])
    expect(parsed.clients.map((c) => c.name)).toEqual(['one-app', 'inspection-locator'])
  })

  it('ข้ามรายการที่รูปแบบผิดหรือ hash ซ้ำ โดยไม่ใส่ค่า hash ลงรายงาน', () => {
    const hash = hashApiKey(oneAppKey)
    const parsed = parseApiKeyConfig(`one-app:${hash},bad name:${hash},short:abcd,:${hash},dup:${hash}`)
    expect(parsed.clients.map((c) => c.name)).toEqual(['one-app'])
    expect(parsed.invalid).toHaveLength(4)
    expect(parsed.invalid.join()).not.toContain(hash)
  })

  it('ค่าว่างคือไม่มีระบบใดได้รับอนุญาต', () => {
    expect(parseApiKeyConfig('').clients).toEqual([])
    expect(parseApiKeyConfig(undefined).clients).toEqual([])
  })

  it('จับคู่ key กับชื่อระบบ และปฏิเสธ key ผิด', () => {
    const { clients } = parseApiKeyConfig(config)
    expect(findApiClient(oneAppKey, clients)).toBe('one-app')
    expect(findApiClient(locatorKey, clients)).toBe('inspection-locator')
    expect(findApiClient('dltil_wrong', clients)).toBeNull()
    expect(findApiClient(null, clients)).toBeNull()
    expect(findApiClient('x'.repeat(300), clients)).toBeNull()
  })

  it('รับ key จาก X-API-Key หรือ Authorization: Bearer', () => {
    expect(extractApiKey({ apiKey: ' abc ' })).toBe('abc')
    expect(extractApiKey({ authorization: 'Bearer abc' })).toBe('abc')
    expect(extractApiKey({ authorization: 'bearer abc' })).toBe('abc')
    expect(extractApiKey({ authorization: 'Basic abc' })).toBeNull()
    expect(extractApiKey({})).toBeNull()
  })
})
