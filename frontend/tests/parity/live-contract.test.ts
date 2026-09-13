import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Contract test — Yii2 vs Nitro (ต้องมีระบบทั้งสองฝั่งทำงานอยู่จริง)
 *
 * เปรียบเทียบ **ผลลัพธ์ข้อมูลจริง** ของ input ชุดเดียวกัน:
 *   ฝั่ง Yii2  → เรียก TypeCheckSearch::search() ผ่าน harness/yii-search-dump.php
 *   ฝั่ง Nitro → เรียก GET /api/type-checks
 *
 * เปิดใช้งานด้วยการตั้ง env:
 *   PARITY_BASE_URL=http://localhost:3000
 *   PARITY_TOKEN=<JWT จาก cookie หลัง login ที่ Nuxt (/api/auth/login)>
 *
 * ตัวอย่าง (PowerShell):
 *   $env:PARITY_BASE_URL='http://localhost:3000'; $env:PARITY_TOKEN='...'; npm run test:parity
 */

const here = dirname(fileURLToPath(import.meta.url))
const harness = resolve(here, 'harness/yii-search-dump.php')

const BASE_URL = process.env.PARITY_BASE_URL
const TOKEN = process.env.PARITY_TOKEN
const COOKIE_NAME = process.env.PARITY_COOKIE_NAME ?? 'dlt_il_token'

interface Row {
  id: number
  code: number | null
  desc: string | null
}

interface YiiResult {
  totalCount: number
  items: Row[]
  sql: string
}

function runYii(resource: string, params: unknown, pageSize = 20): YiiResult {
  const out = execFileSync(
    'php',
    [harness, resource, JSON.stringify(params), String(pageSize)],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  )
  return JSON.parse(out) as YiiResult
}

async function runNitro(
  endpoint: string,
  query: Record<string, string | number>,
): Promise<{ items: Row[]; meta: { totalCount: number } }> {
  const url = new URL(endpoint, BASE_URL)
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, String(value))
  }

  const res = await fetch(url, { headers: { cookie: `${COOKIE_NAME}=${TOKEN}` } })

  if (!res.ok) {
    throw new Error(`Nitro ตอบ ${res.status}: ${await res.text()}`)
  }

  return (await res.json()) as { items: Row[]; meta: { totalCount: number } }
}

/**
 * ชุดทดสอบ: input เดียวกัน → ผลลัพธ์ต้องตรงกันทุกกรณี
 * ครอบคลุม edge case ที่ระบุไว้ใน Phase 0 §3
 */
const SCENARIOS: Array<{
  name: string
  resource: 'type_check' | 'open_time' | 'vehicle_inspection'
  endpoint: string
  formName: string
  filter: Record<string, string>
  sort?: string
  page?: number
}> = [
  {
    name: 'ไม่มี filter — คืนทั้งหมด หน้าแรก',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: {},
  },
  {
    name: 'filter desc ด้วยข้อความไทย',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { desc: 'รถ' },
  },
  {
    name: 'filter code ด้วยตัวเลข (LIKE บนคอลัมน์ INT)',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { code: '1' },
  },
  {
    name: 'filter id ที่ถูกต้อง',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { id: '1' },
  },
  {
    name: 'filter id ที่ไม่ใช่ตัวเลข — Yii2 validate ไม่ผ่านจึงคืนข้อมูลทั้งหมด (ไม่ใช่ผลว่าง)',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { id: 'abc' },
  },
  {
    name: 'filter ที่มีอักขระ wildcard % — ต้องถูก escape ทั้งสองฝั่ง',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { desc: '%' },
  },
  {
    name: 'filter ที่มี _ — ต้องไม่กลายเป็น wildcard',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { desc: '_' },
  },
  {
    name: 'filter ช่องว่างล้วน — ต้องถูกตัดทิ้งเหมือน andFilterWhere',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: { desc: '   ' },
  },
  {
    name: 'เรียงตาม code จากมากไปน้อย',
    resource: 'type_check',
    endpoint: '/api/type-checks',
    formName: 'TypeCheckSearch',
    filter: {},
    sort: '-code',
  },
  {
    name: 'open_time — filter desc ภาษาไทย',
    resource: 'open_time',
    endpoint: '/api/open-times',
    formName: 'OpenTimeSearch',
    filter: { desc: 'จันทร์' },
  },
  {
    name: 'open_time — หน้าที่ 2',
    resource: 'open_time',
    endpoint: '/api/open-times',
    formName: 'OpenTimeSearch',
    filter: {},
    page: 2,
  },

  // ── M-5: vehicle_inspection ──────────────────────────────────────────────
  {
    name: 'ตรอ. — ไม่มี filter',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: {},
  },
  {
    name: 'ตรอ. — filter ชื่อสถานด้วยข้อความไทย',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: { name: 'ตรอ' },
  },
  {
    name: 'ตรอ. — filter จังหวัด',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: { province_ab: 'ปทุมธานี' },
  },
  {
    name: 'ตรอ. — filter หลายคอลัมน์พร้อมกัน',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: { name: 'ตรอ', type_check: '1' },
  },
  {
    name: 'ตรอ. — lat ไม่ใช่ตัวเลข → Yii2 validate ไม่ผ่านจึงคืนข้อมูลทั้งหมด',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: { lat: 'abc', name: 'ตรอ' },
  },
  {
    name: 'ตรอ. — เรียงตามชื่อ',
    resource: 'vehicle_inspection',
    endpoint: '/api/inspections',
    formName: 'VehicleInspectionSearch',
    filter: {},
    sort: 'name',
  },
]

describe.skipIf(!BASE_URL || !TOKEN)('contract: Yii2 vs Nitro ต้องให้ผลลัพธ์ตรงกัน', () => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, async () => {
      const page = scenario.page ?? 1

      const yiiParams: Record<string, unknown> = {
        [scenario.formName]: scenario.filter,
        page,
      }
      if (scenario.sort) yiiParams.sort = scenario.sort

      const yii = runYii(scenario.resource, yiiParams)

      const nitro = await runNitro(scenario.endpoint, {
        page,
        perPage: 20,
        // ระบบเดิมไม่กำหนด default sort จึงไม่มี ORDER BY — ที่นี่บังคับ id ASC เสมอ
        // เพื่อให้การแบ่งหน้าเสถียร (ดู Diff Summary ข้อ D-1)
        sort: scenario.sort ?? 'id',
        ...scenario.filter,
      })

      // 1. จำนวนรวมต้องเท่ากันเสมอ — เป็นตัวชี้ว่าเงื่อนไข WHERE ตรงกันหรือไม่
      expect(nitro.meta.totalCount, `SQL ของ Yii2: ${yii.sql}`).toBe(yii.totalCount)

      // 2. เนื้อหาของแถวต้องตรงกัน
      //    Nitro คืนคอลัมน์ครบทุกตัว ส่วน harness ของ Yii2 ดัมพ์เฉพาะคอลัมน์ที่ใช้แสดงผล
      //    จึงตัด Nitro ให้เหลือเฉพาะคีย์ชุดเดียวกันก่อนเทียบ
      const keys = Object.keys(yii.items[0] ?? { id: 0 })
      const project = (row: Row) =>
        Object.fromEntries(keys.map((k) => [k, (row as Record<string, unknown>)[k]]))

      const sortById = (rows: Row[]) =>
        [...rows].sort((a, b) => a.id - b.id).map(project)

      if (scenario.sort) {
        // เมื่อระบุ sort มา ลำดับต้องตรงกันเป๊ะด้วย
        expect(nitro.items.map(project)).toEqual(yii.items.map(project))
      } else {
        expect(sortById(nitro.items)).toEqual(sortById(yii.items))
      }
    })
  }
})
