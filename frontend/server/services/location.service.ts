import type { RowDataPacket } from 'mysql2/promise'
import type { TabtLocationOption } from '#shared/schemas/inspection'

/**
 * M-3 — ค้นหาตำบล/อำเภอ/จังหวัด จากตาราง `tabt_location`
 *
 * แทน `LocationController::actionSearch()` (controllers/LocationController.php:173-194)
 *
 * ตาราง `tabt_location` เป็นข้อมูล master ที่นำเข้ามาจากระบบ legacy (คอลัมน์เป็นตัวพิมพ์ใหญ่แบบ DB2)
 * ระบบนี้ใช้อ่านอย่างเดียว ไม่มีการเขียน
 */

/** จำนวนผลลัพธ์สูงสุด — ตรงกับ `->limit(20)` ของระบบเดิม */
const SEARCH_LIMIT = 20

interface TabtLocationRow extends RowDataPacket {
  LOC_CODE: string
  LOC_FULL_DESC: string | null
}

/**
 * ค้นหาด้วย LIKE บน `LOC_FULL_DESC`
 *
 * พฤติกรรมที่คงไว้จากระบบเดิม:
 *  - `LIKE '%คำค้น%'` ครอบสองด้าน พร้อม escape `%` `_` `\`
 *  - จำกัด 20 รายการ
 *  - คืนรูปแบบ `{id: LOC_CODE, text: LOC_FULL_DESC}` เหมือน `format()` ของ controller เดิม
 *
 * ต่างจากเดิม: เพิ่ม `ORDER BY LOC_FULL_DESC` เพื่อให้ผลลัพธ์ 20 รายการแรกเสถียร
 * (ของเดิมไม่มี ORDER BY จึงได้ชุดที่ต่างกันในแต่ละครั้งที่เรียก)
 */
export async function searchTabtLocations(q: string): Promise<TabtLocationOption[]> {
  const rows = await query<TabtLocationRow>(
    `SELECT \`LOC_CODE\`, \`LOC_FULL_DESC\`
       FROM \`tabt_location\`
      WHERE \`LOC_FULL_DESC\` LIKE ?
      ORDER BY \`LOC_FULL_DESC\` ASC
      ${buildLimitClause(SEARCH_LIMIT, 0)}`,
    [likeValue(q)],
  )

  return rows.map((row) => ({
    id: row.LOC_CODE,
    text: row.LOC_FULL_DESC ?? '',
  }))
}

/**
 * ดึงรายละเอียดของรหัสพื้นที่เดียว — แทน `getCheckLocCode()` ที่ใช้เติมค่าเดิมในฟอร์มแก้ไข
 */
export async function findTabtLocation(locCode: string): Promise<TabtLocationOption | null> {
  const rows = await query<TabtLocationRow>(
    `SELECT \`LOC_CODE\`, \`LOC_FULL_DESC\`
       FROM \`tabt_location\`
      WHERE \`LOC_CODE\` = ?
      LIMIT 1`,
    [locCode],
  )

  const row = rows[0]

  return row ? { id: row.LOC_CODE, text: row.LOC_FULL_DESC ?? '' } : null
}
