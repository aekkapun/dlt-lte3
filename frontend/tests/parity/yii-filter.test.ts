import { describe, expect, it } from 'vitest'
import {
  FilterBuilder,
  buildOrderBy,
  escapeLike,
  isYiiEmpty,
  isYiiInteger,
  isYiiNumber,
  likeValue,
  parseSort,
  quoteIdentifier,
  buildLimitClause,
} from '../../server/utils/yii-filter'

/**
 * Parity test — Query building
 *
 * เทียบพฤติกรรมกับ Yii2:
 *   - yii\db\Query::isEmpty()          → isYiiEmpty()
 *   - yii\db\conditions\LikeCondition  → escapeLike() / likeValue()
 *   - yii\validators\NumberValidator   → isYiiInteger()
 *   - yii\data\Sort                    → parseSort()
 *   - Query::andFilterWhere()          → FilterBuilder
 */

describe('parity: Query::isEmpty()', () => {
  const cases: Array<[unknown, boolean, string]> = [
    ['', true, "'' ถือว่าว่าง"],
    ['   ', true, 'ช่องว่างล้วนถือว่าว่าง (trim แล้วเป็น empty)'],
    [null, true, 'null ถือว่าว่าง'],
    [undefined, true, 'undefined ถือว่าว่าง'],
    [[], true, 'array ว่างถือว่าว่าง'],
    ['0', false, "'0' ไม่ถือว่าว่าง — จุดที่พลาดบ่อย"],
    [0, false, 'เลข 0 ไม่ถือว่าว่าง'],
    [false, false, 'false ไม่ถือว่าว่าง'],
    ['ก', false, 'อักษรไทยไม่ถือว่าว่าง'],
  ]

  for (const [value, expected, name] of cases) {
    it(name, () => expect(isYiiEmpty(value)).toBe(expected))
  }
})

describe('parity: LikeCondition escaping', () => {
  it('escape % เพื่อให้ค้นหาเครื่องหมายเปอร์เซ็นต์ตามตัวอักษรได้', () => {
    expect(escapeLike('50%')).toBe('50\\%')
  })

  it('escape _ เพื่อไม่ให้กลายเป็น wildcard ตัวเดียว', () => {
    expect(escapeLike('type_check')).toBe('type\\_check')
  })

  it('escape backslash ก่อนอักขระอื่นเสมอ', () => {
    expect(escapeLike('a\\b')).toBe('a\\\\b')
  })

  it('ครอบ % ทั้งสองด้านเหมือน andFilterWhere([\'like\', ...])', () => {
    expect(likeValue('รถ')).toBe('%รถ%')
  })

  it('ข้อความไทยไม่ถูกแก้ไข', () => {
    expect(escapeLike('รถยนต์นั่งส่วนบุคคล')).toBe('รถยนต์นั่งส่วนบุคคล')
  })
})

describe('parity: IntegerValidator (integerOnly)', () => {
  const valid = ['1', '  42  ', '+7', '-3', '0']
  const invalid = ['1.5', 'abc', '', '  ', '๑๒๓', '1e3', '0x1f']

  for (const v of valid) {
    it(`ยอมรับ ${JSON.stringify(v)}`, () => expect(isYiiInteger(v)).toBe(true))
  }
  for (const v of invalid) {
    it(`ปฏิเสธ ${JSON.stringify(v)}`, () => expect(isYiiInteger(v)).toBe(false))
  }
})

describe('parity: NumberValidator (lat / lng ใน VehicleInspectionSearch)', () => {
  const valid = ['1', '1.5', '-13.75', '+100.5', '.5', '13', '1e3', '  1.5  ']
  const invalid = ['abc', '', '  ', '1.2.3', '๑.๕', '13,75']

  for (const v of valid) {
    it(`ยอมรับ ${JSON.stringify(v)}`, () => expect(isYiiNumber(v)).toBe(true))
  }
  for (const v of invalid) {
    it(`ปฏิเสธ ${JSON.stringify(v)}`, () => expect(isYiiNumber(v)).toBe(false))
  }

  it('พิกัดจริงของประเทศไทยผ่านทั้งหมด', () => {
    for (const coord of ['13.7563309', '100.5017651', '14.1868722', '-0.5']) {
      expect(isYiiNumber(coord)).toBe(true)
    }
  })
})

describe('parity: andFilterWhere()', () => {
  it('ตัดเงื่อนไขที่ค่าว่างออกทั้งหมด', () => {
    const { sql, params } = new FilterBuilder()
      .andFilterEquals('`id`', null)
      .andFilterLike('`desc`', '')
      .andFilterLike('CAST(`code` AS CHAR)', '   ')
      .build()

    expect(sql).toBe('')
    expect(params).toEqual([])
  })

  it('รวมเงื่อนไขที่มีค่าด้วย AND ตามลำดับที่ใส่', () => {
    const { sql, params } = new FilterBuilder()
      .andFilterEquals('`id`', 5)
      .andFilterLike('CAST(`code` AS CHAR)', '1')
      .andFilterLike('`desc`', 'รถ')
      .build()

    expect(sql).toBe('WHERE `id` = ? AND CAST(`code` AS CHAR) LIKE ? AND `desc` LIKE ?')
    expect(params).toEqual([5, '%1%', '%รถ%'])
  })

  it("ค่า '0' ยังถูกใช้เป็นเงื่อนไข (ไม่ถูกตัดทิ้ง)", () => {
    const { sql, params } = new FilterBuilder().andFilterLike('CAST(`code` AS CHAR)', '0').build()

    expect(sql).toBe('WHERE CAST(`code` AS CHAR) LIKE ?')
    expect(params).toEqual(['%0%'])
  })

  it('IN ที่ไม่มีสมาชิกกลายเป็นเงื่อนไขเท็จ ไม่ใช่ SQL ที่ผิดไวยากรณ์', () => {
    const { sql, params } = new FilterBuilder().andWhereIn('`id`', []).build()

    expect(sql).toBe('WHERE 1 = 0')
    expect(params).toEqual([])
  })

  it('IN สร้าง placeholder ตามจำนวนสมาชิก', () => {
    const { sql, params } = new FilterBuilder().andWhereIn('`id`', [1, 2, 3]).build()

    expect(sql).toBe('WHERE `id` IN (?, ?, ?)')
    expect(params).toEqual([1, 2, 3])
  })
})

describe('LIMIT / OFFSET (พบจากการทดสอบ end-to-end กับ MySQL 8.4)', () => {
  it('สร้าง clause จากจำนวนเต็มปกติ', () => {
    expect(buildLimitClause(20, 0)).toBe('LIMIT 20 OFFSET 0')
    expect(buildLimitClause(20, 40)).toBe('LIMIT 20 OFFSET 40')
  })

  it('ปฏิเสธค่าที่ไม่ใช่จำนวนเต็ม — กันการต่อ string เข้า SQL', () => {
    expect(() => buildLimitClause(1.5, 0)).toThrow()
    expect(() => buildLimitClause(20, 0.1)).toThrow()
    expect(() => buildLimitClause(Number.NaN, 0)).toThrow()
    expect(() => buildLimitClause(Infinity, 0)).toThrow()
  })

  it('ปฏิเสธค่าติดลบ', () => {
    expect(() => buildLimitClause(-1, 0)).toThrow()
    expect(() => buildLimitClause(20, -10)).toThrow()
  })

  it('ปฏิเสธค่าที่ถูกปลอมเป็น string ผ่าน type assertion', () => {
    expect(() => buildLimitClause('20; DROP TABLE user' as unknown as number, 0)).toThrow()
    expect(() => buildLimitClause(20, '0 UNION SELECT 1' as unknown as number)).toThrow()
  })
})

describe('parity: Sort', () => {
  const allowed = ['id', 'code', 'desc'] as const
  const fallback = { column: 'id', direction: 'ASC' } as const

  it('ไม่ส่ง sort → ใช้ค่า fallback', () => {
    expect(parseSort(undefined, allowed, fallback)).toEqual([fallback])
  })

  it('ชื่อคอลัมน์เปล่า → ASC', () => {
    expect(parseSort('code', allowed, fallback)).toEqual([{ column: 'code', direction: 'ASC' }])
  })

  it('นำหน้าด้วย - → DESC (รูปแบบเดียวกับ Yii2)', () => {
    expect(parseSort('-code', allowed, fallback)).toEqual([{ column: 'code', direction: 'DESC' }])
  })

  it('รองรับหลายคอลัมน์คั่นด้วยจุลภาค', () => {
    expect(parseSort('code,-desc', allowed, fallback)).toEqual([
      { column: 'code', direction: 'ASC' },
      { column: 'desc', direction: 'DESC' },
    ])
  })

  it('คอลัมน์นอก whitelist ถูกทิ้ง — กัน SQL injection ผ่านชื่อคอลัมน์', () => {
    expect(parseSort('password_hash', allowed, fallback)).toEqual([fallback])
    expect(parseSort('id;DROP TABLE user', allowed, fallback)).toEqual([fallback])
    expect(parseSort('(SELECT 1)', allowed, fallback)).toEqual([fallback])
  })

  it('คอลัมน์ซ้ำถูกตัดเหลือครั้งแรก', () => {
    expect(parseSort('code,-code', allowed, fallback)).toEqual([
      { column: 'code', direction: 'ASC' },
    ])
  })

  it('สร้าง ORDER BY ที่ครอบ backtick ถูกต้อง', () => {
    const specs = parseSort('-desc,id', allowed, fallback)
    expect(buildOrderBy(specs, quoteIdentifier)).toBe('ORDER BY `desc` DESC, `id` ASC')
  })

  it('quoteIdentifier ปฏิเสธชื่อที่ไม่ใช่ identifier', () => {
    expect(() => quoteIdentifier('id`; DROP TABLE user; --')).toThrow()
    expect(() => quoteIdentifier('1abc')).toThrow()
    expect(quoteIdentifier('desc')).toBe('`desc`')
  })
})
