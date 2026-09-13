/**
 * จำลองพฤติกรรมของ Yii2 `Query::andFilterWhere()` และ `Sort` ให้ตรงกัน 100%
 *
 * ใช้เป็น query-builder กลางแทน `*Search::search()` ทั้ง 12 ไฟล์ในระบบเดิม (Phase 0 DUP-3)
 * ทุกฟังก์ชันคืน SQL fragment ที่ใช้ placeholder `?` เท่านั้น — ไม่มี string concatenation ของค่า
 */

/**
 * เทียบเท่า `yii\db\conditions\HashCondition` + `Query::isEmpty()`
 *
 * Yii2 (framework/db/Query.php::isEmpty):
 *   $value === '' || $value === [] || $value === null || (is_string($value) && trim($value) === '')
 */
export function isYiiEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'string') return value.trim() === ''
  return false
}

/**
 * escape อักขระพิเศษของ LIKE เหมือน Yii2 `LikeCondition` (default escaping map)
 *
 * Yii2 escape: `%` `_` `\` — ทำให้ผู้ใช้ค้นคำที่มี % หรือ _ ได้ตามตัวอักษรจริง
 * MySQL ใช้ `\` เป็น escape character ของ LIKE โดยปริยาย
 */
export function escapeLike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

/** สร้างค่าสำหรับ `LIKE ?` แบบ Yii2 → ครอบ % ทั้งสองด้าน */
export function likeValue(value: string): string {
  return `%${escapeLike(value)}%`
}

/**
 * เทียบเท่า Yii2 `IntegerValidator` เมื่อ `integerOnly = true`
 *
 * ใช้ pattern เดียวกับ framework: `/^\s*[+-]?\d+\s*$/`
 * สังเกตว่า `\d` ของ PHP แบบไม่เปิด unicode modifier จับเฉพาะ 0-9
 * จึงไม่รับเลขไทย ๐-๙ — JavaScript `\d` มีพฤติกรรมเดียวกัน
 */
export function isYiiInteger(value: string): boolean {
  return /^\s*[+-]?\d+\s*$/.test(value)
}

/**
 * เทียบเท่า Yii2 `NumberValidator` เมื่อ `integerOnly = false`
 * pattern ของ framework: `/^\s*[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?\s*$/`
 */
export function isYiiNumber(value: string): boolean {
  return /^\s*[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?\s*$/.test(value)
}

export interface WhereFragment {
  sql: string
  params: unknown[]
}

/**
 * รวมเงื่อนไขเป็น WHERE clause — ข้ามเงื่อนไขที่ค่าว่างเหมือน `andFilterWhere`
 */
export class FilterBuilder {
  private readonly conditions: string[] = []
  private readonly params: unknown[] = []

  /** เทียบเท่า `andFilterWhere([$column => $value])` */
  andFilterEquals(columnExpr: string, value: unknown): this {
    if (isYiiEmpty(value)) return this
    this.conditions.push(`${columnExpr} = ?`)
    this.params.push(value)
    return this
  }

  /** เทียบเท่า `andFilterWhere(['like', $column, $value])` */
  andFilterLike(columnExpr: string, value: unknown): this {
    if (isYiiEmpty(value)) return this
    this.conditions.push(`${columnExpr} LIKE ?`)
    this.params.push(likeValue(String(value)))
    return this
  }

  /** เงื่อนไข `IN (...)` พร้อม placeholder ตามจำนวนสมาชิก */
  andWhereIn(columnExpr: string, values: readonly unknown[]): this {
    if (values.length === 0) {
      // IN () ไม่ถูกต้องตาม SQL — ใช้เงื่อนไขที่เป็นเท็จเสมอแทน
      this.conditions.push('1 = 0')
      return this
    }
    this.conditions.push(`${columnExpr} IN (${values.map(() => '?').join(', ')})`)
    this.params.push(...values)
    return this
  }

  build(): WhereFragment {
    return {
      sql: this.conditions.length ? `WHERE ${this.conditions.join(' AND ')}` : '',
      params: [...this.params],
    }
  }
}

export interface SortSpec {
  column: string
  direction: 'ASC' | 'DESC'
}

/**
 * แปลง `sort` param แบบ Yii2 (`code`, `-code`, `code,-desc`) เป็น ORDER BY ที่ปลอดภัย
 *
 * ชื่อคอลัมน์ถูกตรวจกับ whitelist เสมอ — ค่าที่ไม่อยู่ใน whitelist จะถูกทิ้ง
 * (กันการฉีดผ่านชื่อคอลัมน์ ซึ่งเป็นจุดที่ parameterized query ช่วยไม่ได้)
 */
export function parseSort(
  sortParam: string | undefined,
  allowedColumns: readonly string[],
  fallback: SortSpec,
): SortSpec[] {
  if (!sortParam || sortParam.trim() === '') return [fallback]

  const specs: SortSpec[] = []
  for (const rawToken of sortParam.split(',')) {
    const token = rawToken.trim()
    if (token === '') continue

    const direction: 'ASC' | 'DESC' = token.startsWith('-') ? 'DESC' : 'ASC'
    const column = token.startsWith('-') ? token.slice(1) : token

    if (!allowedColumns.includes(column)) continue
    if (specs.some((s) => s.column === column)) continue

    specs.push({ column, direction })
  }

  return specs.length ? specs : [fallback]
}

/** สร้าง ORDER BY จาก SortSpec ที่ผ่าน whitelist มาแล้ว */
export function buildOrderBy(specs: SortSpec[], quote: (col: string) => string): string {
  if (specs.length === 0) return ''
  return `ORDER BY ${specs.map((s) => `${quote(s.column)} ${s.direction}`).join(', ')}`
}

/**
 * สร้าง `LIMIT n OFFSET m` โดยฝังตัวเลขลงใน SQL โดยตรง
 *
 * ⚠️ ทำไมไม่ใช้ placeholder: mysql2 ใช้ prepared statement จริง (`mysqld_stmt_execute`)
 * ซึ่ง **ไม่รับ parameter ที่ตำแหน่ง LIMIT/OFFSET** — จะได้ error
 * `Incorrect arguments to mysqld_stmt_execute` (พบตอนทดสอบ end-to-end กับ MySQL 8.4)
 *
 * ปลอดภัยเพราะฟังก์ชันนี้บังคับให้ค่าเป็นจำนวนเต็มไม่ติดลบเท่านั้น
 * ค่าที่ไม่ใช่จำนวนเต็มจะโยน error ไม่ใช่ถูกต่อเข้า SQL
 * (ค่าที่ส่งเข้ามาผ่าน Zod `z.coerce.number().int().positive()` มาก่อนแล้วอีกชั้น)
 */
export function buildLimitClause(limit: number, offset: number): string {
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new Error(`ค่า limit ไม่ถูกต้อง: ${limit}`)
  }
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new Error(`ค่า offset ไม่ถูกต้อง: ${offset}`)
  }

  return `LIMIT ${limit} OFFSET ${offset}`
}

/** ครอบชื่อ identifier ด้วย backtick แบบ MySQL — ใช้ได้เฉพาะกับค่าที่ผ่าน whitelist แล้ว */
export function quoteIdentifier(name: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error(`ชื่อคอลัมน์ไม่ถูกต้อง: ${name}`)
  }
  return `\`${name}\``
}
