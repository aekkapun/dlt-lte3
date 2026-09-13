import { describe, expect, it } from 'vitest'
import {
  BANGKOK,
  BANGKOK_AREA_PREFIX,
  buildProvinceOptions,
  isBangkokArea,
  provinceCondition,
  provinceGroupExpression,
  provinceLabel,
} from '#shared/province'

/**
 * จังหวัดของ ตรอ. อ่านจาก `vehicle_inspection.province_ab`
 * (คอลัมน์ `province` ว่างทั้ง 4,280 แถว — ตรวจกับฐานข้อมูลจริง 13 ก.ย. 2569)
 */

describe('เขตพื้นที่ของกรุงเทพมหานคร', () => {
  it.each(['สำนักงานขนส่งเขตพื้นที่1', 'สำนักงานขนส่งเขตพื้นที่5', ' สำนักงานขนส่งเขตพื้นที่ 3 '])(
    'รู้จัก "%s" ว่าเป็นเขตพื้นที่ในกรุงเทพฯ',
    (value) => {
      expect(isBangkokArea(value)).toBe(true)
    },
  )

  it.each(['กระบี่', 'ชลบุรี', 'สำนักงานขนส่งจังหวัดชลบุรี', 'สำนักงานขนส่งเขตพื้นที่'])(
    '"%s" ไม่ใช่เขตพื้นที่',
    (value) => {
      expect(isBangkokArea(value)).toBe(false)
    },
  )

  it('แปลงเป็นป้ายที่อ่านง่าย และคงชื่อจังหวัดอื่นไว้ตามเดิม', () => {
    expect(provinceLabel('สำนักงานขนส่งเขตพื้นที่2')).toBe('กรุงเทพมหานคร เขตพื้นที่ 2')
    expect(provinceLabel('กระบี่')).toBe('กระบี่')
  })
})

describe('buildProvinceOptions — ตัวเลือกจังหวัดบนหน้าแผนที่', () => {
  // ตัวอย่างปนกันตามลำดับที่ MySQL คืนมา
  const values = [
    'ชลบุรี',
    'สำนักงานขนส่งเขตพื้นที่5',
    'กระบี่',
    'สำนักงานขนส่งเขตพื้นที่1',
    'เชียงใหม่',
    'ขอนแก่น',
    'ชลบุรี',
    '  ',
  ]

  const options = buildProvinceOptions(values)

  it('กรุงเทพฯ ทุกเขตขึ้นก่อน ตามด้วยเขตพื้นที่เรียงตามเลข', () => {
    expect(options.slice(0, 3)).toEqual([
      { label: 'กรุงเทพมหานคร (ทุกเขตพื้นที่)', value: BANGKOK },
      { label: 'กรุงเทพมหานคร เขตพื้นที่ 1', value: 'สำนักงานขนส่งเขตพื้นที่1' },
      { label: 'กรุงเทพมหานคร เขตพื้นที่ 5', value: 'สำนักงานขนส่งเขตพื้นที่5' },
    ])
  })

  it('จังหวัดอื่นเรียงตามพจนานุกรมไทย (สระหน้า เ ไม่ขึ้นก่อน ก) ตัดค่าซ้ำและค่าว่าง', () => {
    expect(options.slice(3).map((o) => o.value)).toEqual(['กระบี่', 'ขอนแก่น', 'ชลบุรี', 'เชียงใหม่'])
  })

  it('ไม่มีเขตพื้นที่ → ไม่แสดงตัวเลือกกรุงเทพฯ', () => {
    expect(buildProvinceOptions(['กระบี่']).map((o) => o.value)).toEqual(['กระบี่'])
  })
})

describe('SQL สำหรับกรองและนับจังหวัด', () => {
  it('กรุงเทพมหานคร ครอบคลุมทุกเขตพื้นที่ด้วย LIKE แบบ parameterized', () => {
    expect(provinceCondition('`province_ab`', BANGKOK)).toEqual({
      sql: '(`province_ab` = ? OR `province_ab` LIKE ?)',
      params: [BANGKOK, `${BANGKOK_AREA_PREFIX}%`],
    })
  })

  it('จังหวัดอื่นและเขตพื้นที่รายเขตใช้การเทียบเท่าตรง ๆ', () => {
    expect(provinceCondition('`province_ab`', 'กระบี่')).toEqual({
      sql: '`province_ab` = ?',
      params: ['กระบี่'],
    })
    expect(provinceCondition('`province_ab`', 'สำนักงานขนส่งเขตพื้นที่3').params).toEqual([
      'สำนักงานขนส่งเขตพื้นที่3',
    ])
  })

  it("ค่าที่ผู้ใช้ส่งมาไม่ถูกต่อเข้า SQL — แม้มี ' ก็ยังเป็นพารามิเตอร์", () => {
    const condition = provinceCondition('`province_ab`', "x' OR '1'='1")
    expect(condition.sql).toBe('`province_ab` = ?')
    expect(condition.params).toEqual(["x' OR '1'='1"])
  })

  it('นิพจน์นับจังหวัดยุบเขตพื้นที่เป็นกรุงเทพฯ และตัดค่าว่าง', () => {
    const expr = provinceGroupExpression('`province_ab`')
    expect(expr).toContain(`LIKE '${BANGKOK_AREA_PREFIX}%'`)
    expect(expr).toContain(`THEN '${BANGKOK}'`)
    expect(expr).toContain("NULLIF(TRIM(`province_ab`), '')")
  })
})
