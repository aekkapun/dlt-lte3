import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { MasterCode, MasterCodeInput } from '#shared/schemas/master-code'
import type { MasterCodeListQuery, Paginated } from '#shared/schemas/pagination'
import type { MasterCodeResource } from '#shared/types'

/**
 * Service กลางของตาราง master code ที่มีโครงสร้าง (id, code, desc)
 *
 * แทนที่ Yii2:
 *   - controllers/TypeCheckController.php  + models/TypeCheck.php  + models/TypeCheckSearch.php
 *   - controllers/OpenTimeController.php   + models/OpenTime.php   + models/OpenTimeSearch.php
 *
 * กฎข้อ 5: SQL อยู่ที่นี่ที่เดียว — ห้ามมีใน component/page
 * กฎข้อ 6: ทุก query เป็น parameterized query
 *
 * หมายเหตุ: `desc` เป็น reserved word ของ MySQL จึงต้องครอบ backtick ทุกจุด
 */

interface ResourceConfig {
  /** ชื่อตารางจริง — ค่าคงที่ในโค้ด ไม่เคยรับจากผู้ใช้ */
  table: string
  /** ป้ายชื่อภาษาไทยสำหรับข้อความ error */
  label: string
  /** ความสัมพันธ์ที่ต้องตรวจก่อนลบ (กันข้อมูลกำพร้า) */
  references: Array<{ table: string; column: string; label: string }>
}

const RESOURCES: Record<MasterCodeResource, ResourceConfig> = {
  type_check: {
    table: 'type_check',
    label: 'ประเภทรถที่รับตรวจสภาพ',
    // models/InspectionLocation.php:150 — hasOne(TypeCheck, ['code' => 'type_check'])
    references: [
      { table: 'inspection_location', column: 'type_check', label: 'สถานตรวจสภาพรถ' },
    ],
  },
  open_time: {
    table: 'open_time',
    label: 'วัน-เวลาทำการ',
    // models/InspectionLocation.php:154 — hasOne(OpenTime, ['code' => 'opentime'])
    references: [{ table: 'inspection_location', column: 'opentime', label: 'สถานตรวจสภาพรถ' }],
  },
}

/** คอลัมน์ที่อนุญาตให้เรียงลำดับ — ตรงกับ attribute ของ Yii2 Sort */
const SORTABLE_COLUMNS = ['id', 'code', 'desc'] as const

interface MasterCodeRow extends RowDataPacket {
  id: number
  code: number | null
  desc: string | null
}

interface CountRow extends RowDataPacket {
  total: number
}

function config(resource: MasterCodeResource): ResourceConfig {
  const cfg = RESOURCES[resource]
  if (!cfg) throw new Error(`ไม่รู้จัก resource: ${resource}`)
  return cfg
}

function toModel(row: MasterCodeRow): MasterCode {
  return {
    id: Number(row.id),
    code: row.code === null ? null : Number(row.code),
    desc: row.desc,
  }
}

/**
 * ค้นหาแบบแบ่งหน้า — เทียบเท่า `*Search::search()` + `ActiveDataProvider`
 *
 * พฤติกรรมที่คัดลอกมาตรงตัวจาก models/TypeCheckSearch.php:42-66
 *  1. `load($params)` แล้ว `validate()`
 *  2. **ถ้า validate ไม่ผ่าน (เช่น id ไม่ใช่จำนวนเต็ม) จะคืนข้อมูลทั้งหมดโดยไม่กรองเลย**
 *     — ไม่ใช่คืนผลลัพธ์ว่าง (บรรทัด 54 ในไฟล์เดิม comment ทางเลือก `where('0=1')` ทิ้งไว้)
 *  3. `andFilterWhere(['id' => ...])` แบบ equals
 *  4. `andFilterWhere(['like', 'code', ...])` และ `['like', 'desc', ...]`
 *  5. ค่าว่าง/ช่องว่างล้วน ถูกตัดออกจากเงื่อนไข
 */
export async function listMasterCodes(
  resource: MasterCodeResource,
  params: MasterCodeListQuery,
): Promise<Paginated<MasterCode>> {
  const { table } = config(resource)

  const builder = new FilterBuilder()

  // ขั้นที่ 2 — จำลอง validate() ของ Yii2
  const idFilterIsValid = isYiiEmpty(params.id) || isYiiInteger(params.id!)

  if (idFilterIsValid) {
    builder.andFilterEquals('`id`', isYiiEmpty(params.id) ? null : Number(params.id!.trim()))
    // คอลัมน์ `code` เป็น INT — Yii2 สร้าง `code LIKE '%x%'` แล้ว MySQL cast โดยปริยาย
    // ที่นี่ cast อย่างชัดเจนเพื่อให้ผลลัพธ์เหมือนกันไม่ว่า sql_mode จะตั้งค่าอย่างไร
    builder.andFilterLike('CAST(`code` AS CHAR)', params.code)
    builder.andFilterLike('`desc`', params.desc)
  }
  // ถ้า idFilterIsValid เป็น false → ไม่ใส่เงื่อนไขใดเลย (ตรงกับ Yii2)

  const where = builder.build()

  const countRows = await query<CountRow>(
    `SELECT COUNT(*) AS total FROM \`${table}\` ${where.sql}`,
    where.params,
  )
  const totalCount = Number(countRows[0]?.total ?? 0)

  const sortSpecs = parseSort(params.sort, SORTABLE_COLUMNS, {
    column: 'id',
    direction: 'ASC',
  })
  const orderBy = buildOrderBy(sortSpecs, quoteIdentifier)

  const offset = (params.page - 1) * params.perPage

  const rows = await query<MasterCodeRow>(
    `SELECT \`id\`, \`code\`, \`desc\`
       FROM \`${table}\`
       ${where.sql}
       ${orderBy}
       ${buildLimitClause(params.perPage, offset)}`,
    where.params,
  )

  return {
    items: rows.map(toModel),
    meta: {
      page: params.page,
      perPage: params.perPage,
      totalCount,
      pageCount: Math.max(1, Math.ceil(totalCount / params.perPage)),
    },
  }
}

/**
 * ดึงรายการเดียว — เทียบเท่า `findModel($id)`
 * คืน null เมื่อไม่พบ (ให้ชั้น API แปลงเป็น 404 เหมือน NotFoundHttpException)
 */
export async function findMasterCode(
  resource: MasterCodeResource,
  id: number,
  conn?: PoolConnection,
): Promise<MasterCode | null> {
  const { table } = config(resource)
  const rows = await query<MasterCodeRow>(
    `SELECT \`id\`, \`code\`, \`desc\` FROM \`${table}\` WHERE \`id\` = ? LIMIT 1`,
    [id],
    conn,
  )
  return rows[0] ? toModel(rows[0]) : null
}

/** ดึงทั้งหมดแบบไม่แบ่งหน้า — ใช้เป็น option ของ dropdown (แทน ArrayHelper::map ใน _form.php) */
export async function listMasterCodeOptions(
  resource: MasterCodeResource,
): Promise<Array<{ code: number | null; desc: string | null }>> {
  const { table } = config(resource)
  const rows = await query<MasterCodeRow>(
    `SELECT \`code\`, \`desc\` FROM \`${table}\` ORDER BY \`code\` ASC`,
  )
  return rows.map((r) => ({ code: r.code === null ? null : Number(r.code), desc: r.desc }))
}

/** สร้างรายการใหม่ — เทียบเท่า `new TypeCheck(); $model->load(); $model->save()` */
export async function createMasterCode(
  resource: MasterCodeResource,
  input: MasterCodeInput,
  conn: PoolConnection,
): Promise<MasterCode> {
  const { table } = config(resource)
  const result = await execute(
    `INSERT INTO \`${table}\` (\`code\`, \`desc\`) VALUES (?, ?)`,
    [input.code, input.desc],
    conn,
  )
  return { id: result.insertId, code: input.code, desc: input.desc }
}

/** แก้ไขรายการ — เทียบเท่า `findModel($id)->load()->save()` */
export async function updateMasterCode(
  resource: MasterCodeResource,
  id: number,
  input: MasterCodeInput,
  conn: PoolConnection,
): Promise<MasterCode> {
  const { table } = config(resource)
  await execute(
    `UPDATE \`${table}\` SET \`code\` = ?, \`desc\` = ? WHERE \`id\` = ?`,
    [input.code, input.desc, id],
    conn,
  )
  return { id, code: input.code, desc: input.desc }
}

/**
 * นับจำนวนแถวที่อ้างถึง code นี้อยู่
 *
 * ระบบ Yii2 เดิม **ไม่มีการตรวจนี้** — ลบ type_check ได้ทันทีแม้มี ตรอ. ใช้อยู่
 * ทำให้ `InspectionLocation::getTypeCheck()` คืน null แล้วหน้า view แสดงค่าว่าง
 * (ถูกกลบด้วย `@` ใน views/location/view.php:49)
 *
 * นี่คือความต่างที่ตั้งใจเพิ่ม — ดู Diff Summary ข้อ D-3
 */
export async function countReferences(
  resource: MasterCodeResource,
  code: number | null,
  conn?: PoolConnection,
): Promise<Array<{ label: string; count: number }>> {
  if (code === null) return []

  const { references } = config(resource)
  const results: Array<{ label: string; count: number }> = []

  for (const ref of references) {
    const rows = await query<CountRow>(
      `SELECT COUNT(*) AS total FROM \`${ref.table}\` WHERE \`${ref.column}\` = ?`,
      [code],
      conn,
    )
    const count = Number(rows[0]?.total ?? 0)
    if (count > 0) results.push({ label: ref.label, count })
  }

  return results
}

/** ลบรายการเดียว */
export async function deleteMasterCode(
  resource: MasterCodeResource,
  id: number,
  conn: PoolConnection,
): Promise<void> {
  const { table } = config(resource)
  await execute(`DELETE FROM \`${table}\` WHERE \`id\` = ?`, [id], conn)
}

/**
 * ลบหลายรายการ — เทียบเท่า `actionBulkdelete()`
 *
 * ต่างจากเดิม: ระบบ Yii2 วน `findModel($pk)->delete()` ทีละตัวโดยไม่มี transaction
 * ถ้าเจอ id ที่ไม่มีอยู่ จะโยน 404 กลางคัน โดยที่รายการก่อนหน้าถูกลบไปแล้ว
 * ที่นี่ใช้ transaction — สำเร็จทั้งหมดหรือไม่สำเร็จเลย (ดู Diff Summary ข้อ D-2)
 */
export async function deleteMasterCodes(
  resource: MasterCodeResource,
  ids: number[],
  conn: PoolConnection,
): Promise<number> {
  const { table } = config(resource)
  const placeholders = ids.map(() => '?').join(', ')
  const result = await execute(
    `DELETE FROM \`${table}\` WHERE \`id\` IN (${placeholders})`,
    ids,
    conn,
  )
  return result.affectedRows
}

/** ดึงหลายรายการตาม id — ใช้เก็บค่า before ของ audit log ก่อนลบ */
export async function findMasterCodesByIds(
  resource: MasterCodeResource,
  ids: number[],
  conn: PoolConnection,
): Promise<MasterCode[]> {
  if (ids.length === 0) return []
  const { table } = config(resource)
  const placeholders = ids.map(() => '?').join(', ')
  const rows = await query<MasterCodeRow>(
    `SELECT \`id\`, \`code\`, \`desc\` FROM \`${table}\` WHERE \`id\` IN (${placeholders})`,
    ids,
    conn,
  )
  return rows.map(toModel)
}
