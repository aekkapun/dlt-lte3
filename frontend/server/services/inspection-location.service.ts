import { LEGACY_DEFAULT_COORDS } from '#shared/coords'
import type { UploadSummary } from './upload.service'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import {
  INSPECTION_LOCATION_LIKE_FILTERS,
  type InspectionLocation,
  type InspectionLocationInput,
  type InspectionLocationListQuery,
  type InspectionLocationWithRelations,
} from '#shared/schemas/inspection-location'
import type { Paginated } from '#shared/schemas/pagination'

/**
 * M-6 — Service ของตาราง `inspection_location`
 *
 * แทน Yii2:
 *   - controllers/LocationController.php (index, view, create, update, delete)
 *   - models/InspectionLocation.php + models/InspectionLocationSearch.php
 *   - models/MapLocation.php (model ที่สองซึ่งชี้ตารางเดียวกัน — รวมเหลือชุดเดียว, Phase 0 DUP-5)
 *
 * กฎข้อ 5: SQL อยู่ที่นี่ที่เดียว · กฎข้อ 6: parameterized query ทั้งหมด
 */

const TABLE = 'inspection_location'

/** คอลัมน์ที่เขียนได้ผ่าน API — ทำหน้าที่เป็น whitelist ของ INSERT/UPDATE */
const WRITABLE_COLUMNS = [
  'name',
  'addr',
  'loc_code',
  'type_check',
  'opentime',
  'opentime_etc',
  'google_place',
  'lic_no',
  'exp_date',
  'exp_year',
  'exp_re',
  'tambon',
  'amphur',
  'province',
  'province_ab',
  'tel',
  'permit_name',
  'lat',
  'lng',
] as const

const SORTABLE_COLUMNS = [
  'id',
  'name',
  'addr',
  'loc_code',
  'type_check',
  'lic_no',
  'province',
  'province_ab',
  'lat',
  'lng',
] as const

interface LocationRow extends RowDataPacket {
  id: number
  ref: string | null
  name: string | null
  addr: string | null
  loc_code: string | null
  type_check: string | null
  opentime: string | null
  opentime_etc: string | null
  google_place: string | null
  lic_no: string | null
  exp_date: string | null
  exp_year: string | null
  exp_re: string | null
  tambon: string | null
  amphur: string | null
  province: string | null
  province_ab: string | null
  tel: string | null
  permit_name: string | null
  photos: string | null
  lat: string | number | null
  lng: string | number | null
}

interface JoinedRow extends LocationRow {
  loc_full_desc: string | null
  type_check_desc: string | null
  open_time_desc: string | null
}

interface CountRow extends RowDataPacket {
  total: number
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null) return null
  const n = typeof value === 'number' ? value : Number.parseFloat(value)
  return Number.isFinite(n) ? n : null
}

function toModel(row: LocationRow): InspectionLocation {
  return {
    id: Number(row.id),
    ref: row.ref,
    name: row.name ?? '',
    addr: row.addr ?? '',
    loc_code: row.loc_code ?? '',
    type_check: row.type_check ?? '',
    opentime: row.opentime ?? '',
    opentime_etc: row.opentime_etc ?? '',
    google_place: row.google_place ?? '',
    lic_no: row.lic_no,
    exp_date: row.exp_date,
    exp_year: row.exp_year,
    exp_re: row.exp_re,
    tambon: row.tambon,
    amphur: row.amphur,
    province: row.province,
    province_ab: row.province_ab,
    tel: row.tel,
    permit_name: row.permit_name,
    photos: row.photos,
    lat: toNumberOrNull(row.lat),
    lng: toNumberOrNull(row.lng),
  }
}

/**
 * ค้นหาแบบแบ่งหน้า — เทียบเท่า `InspectionLocationSearch::search()`
 *
 * รักษาพฤติกรรมเดิมทุกข้อ รวมถึงกฎที่ว่า **ถ้า `id`/`lat`/`lng` ผิดรูปแบบ
 * `validate()` จะไม่ผ่าน แล้ว `search()` คืนข้อมูลทั้งหมดโดยไม่กรองเลย**
 * (models/InspectionLocationSearch.php:54-58)
 */
export async function listInspectionLocations(
  params: InspectionLocationListQuery,
  officeScope: string | null = null,
): Promise<Paginated<InspectionLocationWithRelations>> {
  const builder = new FilterBuilder()

  // M-11 — เจ้าหน้าที่เห็นเฉพาะพื้นที่ที่สำนักงานของตนรับผิดชอบ
  // เส้นทาง: loc_code → tabt_location.RESP_OFF_LOC_CODE → เทียบกับ user.offLocCode
  if (officeScope !== null) {
    builder.andFilterEquals('t.`RESP_OFF_LOC_CODE`', officeScope)
  }

  const numericFiltersValid =
    (isYiiEmpty(params.id) || isYiiInteger(params.id!)) &&
    (isYiiEmpty(params.lat) || isYiiNumber(params.lat!)) &&
    (isYiiEmpty(params.lng) || isYiiNumber(params.lng!))

  if (numericFiltersValid) {
    builder.andFilterEquals('l.`id`', isYiiEmpty(params.id) ? null : Number(params.id!.trim()))
    builder.andFilterEquals('l.`lat`', isYiiEmpty(params.lat) ? null : Number(params.lat!.trim()))
    builder.andFilterEquals('l.`lng`', isYiiEmpty(params.lng) ? null : Number(params.lng!.trim()))

    for (const column of INSPECTION_LOCATION_LIKE_FILTERS) {
      builder.andFilterLike(`l.${quoteIdentifier(column)}`, params[column])
    }
  }

  const where = builder.build()

  // ตัวกรองลัด — เงื่อนไขคงที่ ไม่มีค่าจากผู้ใช้ปนใน SQL (enum ตรวจแล้วที่ schema)
  const quick =
    params.missing === 'coords'
      ? `(l.\`lat\` IS NULL OR l.\`lng\` IS NULL OR l.\`lat\` = 0 OR l.\`lng\` = 0
          OR (ABS(l.\`lat\` - ${LEGACY_DEFAULT_COORDS.lat}) < 0.000001 AND ABS(l.\`lng\` - ${LEGACY_DEFAULT_COORDS.lng}) < 0.000001))`
      : params.missing === 'photos'
        ? `(l.\`ref\` IS NULL OR NOT EXISTS (SELECT 1 FROM \`uploads\` u WHERE u.\`ref\` = l.\`ref\`))`
        : null

  if (quick) where.sql = where.sql ? `${where.sql} AND ${quick}` : `WHERE ${quick}`

  // ต้อง JOIN tabt_location ตั้งแต่ตอนนับด้วย เพราะเงื่อนไขขอบเขตสำนักงานอยู่ในตารางนั้น
  const countRows = await query<CountRow>(
    `SELECT COUNT(*) AS total
       FROM \`${TABLE}\` l
       LEFT JOIN \`tabt_location\` t ON t.\`LOC_CODE\` = l.\`loc_code\`
       ${where.sql}`,
    where.params,
  )
  const totalCount = Number(countRows[0]?.total ?? 0)

  const sortSpecs = parseSort(params.sort, SORTABLE_COLUMNS, { column: 'id', direction: 'ASC' })
  const orderBy = buildOrderBy(sortSpecs, (col) => `l.${quoteIdentifier(col)}`)
  const offset = (params.page - 1) * params.perPage

  // JOIN แทน relation lazy-load ของ ActiveRecord (getLocDesc / getTypeCheck / getOpenTime)
  // ระบบเดิมยิง query เพิ่มหนึ่งครั้งต่อแถวต่อ relation — 20 แถวจะได้ 61 query
  const rows = await query<JoinedRow>(
    `SELECT l.*,
            t.\`LOC_FULL_DESC\` AS loc_full_desc,
            tc.\`desc\`         AS type_check_desc,
            ot.\`desc\`         AS open_time_desc
       FROM \`${TABLE}\` l
       LEFT JOIN \`tabt_location\` t ON t.\`LOC_CODE\` = l.\`loc_code\`
       LEFT JOIN \`type_check\`   tc ON tc.\`code\`     = l.\`type_check\`
       LEFT JOIN \`open_time\`    ot ON ot.\`code\`     = l.\`opentime\`
       ${where.sql}
       ${orderBy}
       ${buildLimitClause(params.perPage, offset)}`,
    where.params,
  )

  const refs = rows.map((r) => r.ref).filter((r): r is string => !!r)
  const photoSummary = await summarizeUploadsByRefs(refs)

  return {
    items: rows.map((row) => ({
      ...toModel(row),
      locFullDesc: row.loc_full_desc,
      typeCheckDesc: row.type_check_desc,
      openTimeDesc: row.open_time_desc,
      photoCount: row.ref ? (photoSummary.get(row.ref)?.count ?? 0) : 0,
      coverThumbnailUrl: row.ref ? (photoSummary.get(row.ref)?.coverThumbnailUrl ?? null) : null,
    })),
    meta: {
      page: params.page,
      perPage: params.perPage,
      totalCount,
      pageCount: Math.max(1, Math.ceil(totalCount / params.perPage)),
    },
  }
}

/** ดึงรายการเดียวพร้อมข้อมูลที่ join — เทียบเท่า `findModel($id)` + relation */
export async function findInspectionLocation(
  id: number,
  conn?: PoolConnection,
): Promise<InspectionLocationWithRelations | null> {
  const rows = await query<JoinedRow>(
    `SELECT l.*,
            t.\`LOC_FULL_DESC\` AS loc_full_desc,
            tc.\`desc\`         AS type_check_desc,
            ot.\`desc\`         AS open_time_desc
       FROM \`${TABLE}\` l
       LEFT JOIN \`tabt_location\` t ON t.\`LOC_CODE\` = l.\`loc_code\`
       LEFT JOIN \`type_check\`   tc ON tc.\`code\`     = l.\`type_check\`
       LEFT JOIN \`open_time\`    ot ON ot.\`code\`     = l.\`opentime\`
      WHERE l.\`id\` = ?
      LIMIT 1`,
    [id],
    conn,
  )

  const row = rows[0]

  if (!row) return null

  const photoSummary = row.ref ? await summarizeUploadsByRefs([row.ref]) : new Map<string, UploadSummary>()

  return {
    ...toModel(row),
    locFullDesc: row.loc_full_desc,
    typeCheckDesc: row.type_check_desc,
    openTimeDesc: row.open_time_desc,
    photoCount: row.ref ? (photoSummary.get(row.ref)?.count ?? 0) : 0,
    coverThumbnailUrl: row.ref ? (photoSummary.get(row.ref)?.coverThumbnailUrl ?? null) : null,
  }
}

/**
 * รหัสสำนักงานที่รับผิดชอบพื้นที่ของ `loc_code` นี้
 *
 * ข้อมูลจริง: 5,584 จาก 5,598 แถวจับคู่ได้ (99.75%) ครอบคลุม 184 สำนักงาน
 * แถวที่จับคู่ไม่ได้จะคืน null และถูกปฏิเสธเมื่อผู้ใช้ถูกจำกัดขอบเขต
 */
export async function resolveResponsibleOffice(
  locCode: string,
  conn?: PoolConnection,
): Promise<string | null> {
  interface Row extends RowDataPacket {
    RESP_OFF_LOC_CODE: string | null
  }

  const rows = await query<Row>(
    'SELECT `RESP_OFF_LOC_CODE` FROM `tabt_location` WHERE `LOC_CODE` = ? LIMIT 1',
    [locCode],
    conn,
  )

  const value = rows[0]?.RESP_OFF_LOC_CODE?.trim()

  return value ? value : null
}

/**
 * M-11 — ตรวจว่าข้อมูลแถวนี้อยู่ในขอบเขตของผู้ใช้หรือไม่
 *
 * เรียกทุกครั้งก่อนอ่าน/แก้ไข/ลบรายการเดียว มิฉะนั้นเจ้าหน้าที่จะเดา id
 * แล้วเข้าถึงข้อมูลของสำนักงานอื่นได้ (IDOR)
 *
 * @param officeScope null = ไม่จำกัดขอบเขต (หัวหน้างานขึ้นไป)
 */
export async function assertLocationInScope(
  location: Pick<InspectionLocation, 'loc_code'>,
  officeScope: string | null,
  conn?: PoolConnection,
): Promise<void> {
  if (officeScope === null) return

  const office = await resolveResponsibleOffice(location.loc_code, conn)

  if (office !== officeScope) {
    // ตอบ 404 ไม่ใช่ 403 — ไม่ยืนยันว่ามีข้อมูล id นี้อยู่จริงในสำนักงานอื่น
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ',
    })
  }
}

/**
 * M-11 — ตรวจว่า `ref` (โฟลเดอร์รูปภาพ) อยู่ในขอบเขตของผู้ใช้หรือไม่
 *
 * ⚠️ ต้องใช้ฟังก์ชันนี้แทนการเรียก `findInspectionLocationByRef()` แล้วส่งผลไปตรวจต่อ
 *
 * เหตุผล: ตรวจข้อมูลจริงพบว่า **`ref` ไม่ unique** — มี 676 แถวจาก 5,598 ที่ใช้ ref
 * ร่วมกับแถวอื่น (มากสุด 9 แถวต่อหนึ่ง ref) แปลว่า ตรอ. หลายแห่งใช้โฟลเดอร์รูปเดียวกัน
 * การหยิบแถวแรกด้วย `LIMIT 1` แล้วตรวจสิทธิ์จากแถวนั้น จึงขึ้นกับลำดับที่ MySQL คืนมา
 *
 * ปัจจุบันยังไม่มี ref ใดที่ข้ามสำนักงาน (ตรวจแล้ว = 0) ผลลัพธ์จึงยังถูกต้องอยู่
 * แต่เขียนแบบนี้ไว้เพื่อไม่ให้ความถูกต้องขึ้นอยู่กับความบังเอิญของข้อมูล
 *
 * @param officeScope null = ไม่จำกัดขอบเขต (หัวหน้างานขึ้นไป)
 */
export async function assertRefInScope(
  ref: string,
  officeScope: string | null,
  conn?: PoolConnection,
): Promise<void> {
  interface Row extends RowDataPacket {
    total: number
  }

  const params: unknown[] = [ref]
  let condition = 'il.`ref` = ?'

  if (officeScope !== null) {
    condition += ' AND t.`RESP_OFF_LOC_CODE` = ?'
    params.push(officeScope)
  }

  const rows = await query<Row>(
    `SELECT COUNT(*) AS total
       FROM \`${TABLE}\` il
       LEFT JOIN \`tabt_location\` t ON t.\`LOC_CODE\` = il.\`loc_code\`
      WHERE ${condition}`,
    params,
    conn,
  )

  if (Number(rows[0]?.total ?? 0) === 0) {
    // ตอบ 404 ไม่ใช่ 403 — ไม่ยืนยันว่า ref นี้มีอยู่จริงในสำนักงานอื่น
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'ไม่พบข้อมูลสถานตรวจสภาพรถของรหัสอ้างอิงนี้',
    })
  }
}

/**
 * ค้นด้วย `ref` — ใช้ตรวจความเป็นเจ้าของก่อนอนุญาตให้อัปโหลด/ลบไฟล์
 *
 * ระบบเดิมไม่ตรวจข้อนี้เลย ทำให้ส่ง `ref` อะไรก็ได้เข้ามาแล้วสร้างโฟลเดอร์ทิ้งไว้
 * และไล่เลข `key` ลบไฟล์ของรายการอื่นได้ (Phase 0 SEC-2, SEC-6)
 */
export async function findInspectionLocationByRef(
  ref: string,
  conn?: PoolConnection,
): Promise<InspectionLocation | null> {
  const rows = await query<LocationRow>(
    `SELECT * FROM \`${TABLE}\` WHERE \`ref\` = ? LIMIT 1`,
    [ref],
    conn,
  )

  return rows[0] ? toModel(rows[0]) : null
}

/** ค่าที่จะเขียนลงคอลัมน์ตามลำดับของ WRITABLE_COLUMNS */
function writableValues(input: InspectionLocationInput): unknown[] {
  return WRITABLE_COLUMNS.map((column) => input[column])
}

/**
 * สร้างรายการใหม่
 *
 * `ref` ถูกสร้างฝั่ง server เสมอ — ระบบเดิมสร้างจาก
 * `substr(Yii::$app->getSecurity()->generateRandomString(), 5)` ในฝั่ง controller
 * และส่งผ่าน hidden input ทำให้ client แก้ค่าได้ ซึ่งเป็นต้นเหตุของ path traversal
 */
export async function createInspectionLocation(
  input: InspectionLocationInput,
  conn: PoolConnection,
): Promise<InspectionLocation> {
  const ref = generateRef()

  const columns = ['ref', ...WRITABLE_COLUMNS]
  const placeholders = columns.map(() => '?').join(', ')

  const result = await execute(
    `INSERT INTO \`${TABLE}\` (${columns.map(quoteIdentifier).join(', ')}) VALUES (${placeholders})`,
    [ref, ...writableValues(input)],
    conn,
  )

  return { ...input, id: result.insertId, ref, photos: null }
}

/** แก้ไขรายการ — `ref` และ `photos` ไม่เปลี่ยนผ่าน endpoint นี้ */
export async function updateInspectionLocation(
  id: number,
  input: InspectionLocationInput,
  conn: PoolConnection,
): Promise<void> {
  const assignments = WRITABLE_COLUMNS.map((col) => `${quoteIdentifier(col)} = ?`).join(', ')

  await execute(
    `UPDATE \`${TABLE}\` SET ${assignments} WHERE \`id\` = ?`,
    [...writableValues(input), id],
    conn,
  )
}

/**
 * ลบรายการพร้อมไฟล์แนบทั้งหมด
 *
 * ระบบเดิมทำ 3 ขั้นตอนนี้แยกกันโดยไม่มี transaction
 * (`removeUploadDir()` → `Uploads::deleteAll()` → `$model->delete()`)
 * ถ้าขั้นใดล้มเหลวจะเหลือข้อมูลค้างครึ่งทาง — ที่นี่อยู่ใน transaction เดียว
 */
export async function deleteInspectionLocation(
  location: InspectionLocation,
  conn: PoolConnection,
): Promise<void> {
  if (location.ref) {
    await deleteUploadsByRef(location.ref, conn)
  }

  await execute(`DELETE FROM \`${TABLE}\` WHERE \`id\` = ?`, [location.id], conn)
}
