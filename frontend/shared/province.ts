/**
 * จังหวัดของสถานตรวจสภาพรถ (`vehicle_inspection.province_ab`)
 *
 * ═══ ทำไมไม่ใช้คอลัมน์ `province` ═══
 * ตรวจฐานข้อมูลจริงเมื่อ 13 ก.ย. 2569: `province` **ว่างทั้ง 4,280 แถว**
 * ส่วน `province_ab` มีค่า และระบบ Yii2 เดิมก็ใช้ `province_ab` เป็นตัวเลือกจังหวัด
 * (`views/inspection/_search.php:34-39`, `_columns.php:35`)
 *
 * ═══ รูปแบบค่าใน `province_ab` ═══
 *  - ชื่อจังหวัด 76 จังหวัด เช่น `กระบี่`, `ชลบุรี`
 *  - กรุงเทพมหานครแยกตามสำนักงานขนส่งเขตพื้นที่ `สำนักงานขนส่งเขตพื้นที่1` … `5` (รวม 287 แถว)
 *  - ว่างหรือ NULL 25 แถว
 *
 * จึงนับกรุงเทพฯ ทั้ง 5 เขตพื้นที่เป็นจังหวัดเดียว และมีตัวเลือก "กรุงเทพมหานคร (ทุกเขตพื้นที่)"
 */

export const BANGKOK = 'กรุงเทพมหานคร'

/** คำนำหน้าของค่า province_ab ที่เป็นเขตพื้นที่ในกรุงเทพฯ — ใช้ใน SQL `LIKE` ด้วย */
export const BANGKOK_AREA_PREFIX = 'สำนักงานขนส่งเขตพื้นที่'

const BANGKOK_AREA_PATTERN = new RegExp(`^${BANGKOK_AREA_PREFIX}\\s*(\\d+)$`)

export function isBangkokArea(value: string): boolean {
  return BANGKOK_AREA_PATTERN.test(value.trim())
}

/** ป้ายที่แสดงผู้ใช้ — `สำนักงานขนส่งเขตพื้นที่1` → `กรุงเทพมหานคร เขตพื้นที่ 1` */
export function provinceLabel(value: string): string {
  const match = value.trim().match(BANGKOK_AREA_PATTERN)
  return match ? `${BANGKOK} เขตพื้นที่ ${match[1]}` : value
}

export interface ProvinceOption {
  label: string
  value: string
}

/**
 * ตัวเลือกจังหวัดสำหรับตัวกรอง
 * กรุงเทพฯ (ทุกเขต) ขึ้นก่อน ตามด้วยเขตพื้นที่ 1–5 แล้วจึงเป็นจังหวัดอื่นเรียงตามพจนานุกรมไทย
 * (การเรียงของ MySQL collation กับภาษาไทยไม่ถูกต้อง จึงเรียงที่นี่ด้วย `localeCompare('th')`)
 */
export function buildProvinceOptions(values: readonly string[]): ProvinceOption[] {
  const unique = [...new Set(values.map((v) => v.trim()).filter(Boolean))]

  const areas = unique
    .filter(isBangkokArea)
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))

  const provinces = unique.filter((v) => !isBangkokArea(v)).sort((a, b) => a.localeCompare(b, 'th'))

  const options: ProvinceOption[] = []

  if (areas.length > 0) {
    options.push({ label: `${BANGKOK} (ทุกเขตพื้นที่)`, value: BANGKOK })
    options.push(...areas.map((value) => ({ label: provinceLabel(value), value })))
  }

  options.push(...provinces.map((value) => ({ label: value, value })))

  return options
}

/**
 * เงื่อนไข SQL สำหรับกรองตามจังหวัด — parameterized เสมอ
 * `กรุงเทพมหานคร` ครอบคลุมทุกเขตพื้นที่ (และค่า `กรุงเทพมหานคร` ตรง ๆ ถ้ามีในอนาคต)
 */
export function provinceCondition(
  column: string,
  value: string,
): { sql: string; params: string[] } {
  if (value === BANGKOK) {
    return {
      sql: `(${column} = ? OR ${column} LIKE ?)`,
      params: [BANGKOK, `${BANGKOK_AREA_PREFIX}%`],
    }
  }

  return { sql: `${column} = ?`, params: [value] }
}

/** นิพจน์ SQL ที่ยุบเขตพื้นที่ของกรุงเทพฯ เป็นจังหวัดเดียว — ใช้กับ `COUNT(DISTINCT ...)` */
export function provinceGroupExpression(column: string): string {
  return `CASE WHEN ${column} LIKE '${BANGKOK_AREA_PREFIX}%' THEN '${BANGKOK}' ELSE NULLIF(TRIM(${column}), '') END`
}
