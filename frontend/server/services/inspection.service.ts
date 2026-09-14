import type { RowDataPacket } from 'mysql2/promise'
import {
  INSPECTION_LIKE_FILTERS,
  type Inspection,
  type InspectionListQuery,
  type InspectionMapPoint,
  type InspectionMapQuery,
  type InspectionPhotosResponse,
  type InspectionPublicPhoto,
} from '#shared/schemas/inspection'
import type { Paginated } from '#shared/schemas/pagination'
import { MATCH_RADIUS_METERS, pickPhotoMatch } from '#shared/photo-match'
import { isPublicImageFile } from '#shared/schemas/upload'
import {
  buildProvinceOptions,
  provinceCondition,
  provinceGroupExpression,
  provinceLabel,
  type ProvinceOption,
} from '#shared/province'

/**
 * Service ของตาราง `vehicle_inspection`
 *
 * แทน Yii2:
 *   - controllers/InspectionController.php (index, all-map, province-map)
 *   - models/VehicleInspectionSearch.php
 *   - controllers/SiteController.php::actionAdmin() (สถิติหน้า dashboard)
 *
 * กฎข้อ 5: SQL อยู่ที่นี่ที่เดียว · กฎข้อ 6: parameterized query ทั้งหมด
 */

const TABLE = 'vehicle_inspection'

/** คอลัมน์ที่เรียงลำดับได้ — ตรงกับ attribute ของ Yii2 Sort */
const SORTABLE_COLUMNS = [
  'id',
  'lic_no',
  'exp_date',
  'exp_year',
  'exp_re',
  'name',
  'addr',
  'tambon',
  'amphur',
  'province',
  'province_ab',
  'tel',
  'type_check',
  'permit_name',
  'lat',
  'lng',
] as const

interface InspectionRow extends RowDataPacket {
  id: number
  lic_no: string | null
  exp_date: string | null
  exp_year: string | null
  exp_re: string | null
  name: string | null
  lat: string | number | null
  lng: string | number | null
  addr: string | null
  tambon: string | null
  amphur: string | null
  province: string | null
  province_ab: string | null
  tel: string | null
  type_check: string | null
  permit_name: string | null
  open_time?: string | null
}

interface CountRow extends RowDataPacket {
  total: number
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null) return null
  const n = typeof value === 'number' ? value : Number.parseFloat(value)
  return Number.isFinite(n) ? n : null
}

function toModel(row: InspectionRow): Inspection {
  return {
    id: Number(row.id),
    lic_no: row.lic_no,
    exp_date: row.exp_date,
    exp_year: row.exp_year,
    exp_re: row.exp_re,
    name: row.name,
    lat: toNumberOrNull(row.lat),
    lng: toNumberOrNull(row.lng),
    addr: row.addr,
    tambon: row.tambon,
    amphur: row.amphur,
    province: row.province,
    province_ab: row.province_ab,
    tel: row.tel,
    type_check: row.type_check,
    permit_name: row.permit_name,
  }
}

/**
 * M-5 — ค้นหาแบบแบ่งหน้า เทียบเท่า `VehicleInspectionSearch::search()`
 *
 * พฤติกรรมที่คัดลอกมาตรงตัว (models/VehicleInspectionSearch.php:43-80):
 *  1. validate `id` (integer) และ `lat`/`lng` (number)
 *  2. **ถ้า validate ไม่ผ่าน คืนข้อมูลทั้งหมดโดยไม่กรองเลย** (บรรทัด 53-57)
 *  3. `andFilterWhere` แบบ equals สำหรับ id/lat/lng
 *  4. `andFilterWhere(['like', ...])` สำหรับอีก 13 คอลัมน์
 */
export async function listInspections(
  params: InspectionListQuery,
): Promise<Paginated<Inspection>> {
  const builder = new FilterBuilder()

  const numericFiltersValid =
    (isYiiEmpty(params.id) || isYiiInteger(params.id!)) &&
    (isYiiEmpty(params.lat) || isYiiNumber(params.lat!)) &&
    (isYiiEmpty(params.lng) || isYiiNumber(params.lng!))

  if (numericFiltersValid) {
    builder.andFilterEquals('`id`', isYiiEmpty(params.id) ? null : Number(params.id!.trim()))
    builder.andFilterEquals('`lat`', isYiiEmpty(params.lat) ? null : Number(params.lat!.trim()))
    builder.andFilterEquals('`lng`', isYiiEmpty(params.lng) ? null : Number(params.lng!.trim()))

    for (const column of INSPECTION_LIKE_FILTERS) {
      builder.andFilterLike(quoteIdentifier(column), params[column])
    }
  }

  const where = builder.build()

  const countRows = await query<CountRow>(
    `SELECT COUNT(*) AS total FROM \`${TABLE}\` ${where.sql}`,
    where.params,
  )
  const totalCount = Number(countRows[0]?.total ?? 0)

  const sortSpecs = parseSort(params.sort, SORTABLE_COLUMNS, { column: 'id', direction: 'ASC' })
  const orderBy = buildOrderBy(sortSpecs, quoteIdentifier)
  const offset = (params.page - 1) * params.perPage

  const rows = await query<InspectionRow>(
    `SELECT * FROM \`${TABLE}\` ${where.sql} ${orderBy} ${buildLimitClause(params.perPage, offset)}`,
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

/** ดึงรายการเดียว — เทียบเท่า `findModel($id)` */
export async function findInspection(id: number): Promise<Inspection | null> {
  const rows = await query<InspectionRow>(`SELECT * FROM \`${TABLE}\` WHERE \`id\` = ? LIMIT 1`, [
    id,
  ])
  return rows[0] ? toModel(rows[0]) : null
}

/**
 * M-4 — จุดบนแผนที่สาธารณะ
 *
 * แทน `InspectionController::actionAllMap()` ซึ่งดึง `VehicleInspection::find()->all()`
 * แล้วสร้าง marker ทุกแถวโดยไม่กรองอะไรเลย
 *
 * ต่างจากเดิม 3 ข้อ (ดู Diff Summary):
 *  - **ตัดแถวที่ไม่มีพิกัดออก** — ของเดิมสร้าง marker ที่ (0, 0) กลางมหาสมุทรแอตแลนติก
 *  - ส่งเฉพาะฟิลด์ที่หน้าแผนที่ใช้ ไม่ส่ง `permit_name` (ชื่อผู้ได้รับใบอนุญาต) ออกสู่สาธารณะ
 *  - รองรับการกรองตามจังหวัด/ประเภท/คำค้น เพื่อไม่ต้องโหลดทุกจุดพร้อมกัน
 */
export async function listMapPoints(filter: InspectionMapQuery): Promise<InspectionMapPoint[]> {
  // ต้องมีพิกัดที่ใช้ได้จริงเท่านั้น จึงเริ่มจากเงื่อนไขบังคับชุดนี้เสมอ
  const conditions: string[] = [
    '`lat` IS NOT NULL',
    '`lng` IS NOT NULL',
    '`lat` <> 0',
    '`lng` <> 0',
  ]
  const params: unknown[] = []

  // จังหวัดอยู่ใน province_ab — คอลัมน์ province ว่างทุกแถว (ดู shared/province.ts)
  if (!isYiiEmpty(filter.province)) {
    const province = provinceCondition('`province_ab`', filter.province!.trim())
    conditions.push(province.sql)
    params.push(...province.params)
  }

  if (!isYiiEmpty(filter.type_check)) {
    conditions.push('`type_check` = ?')
    params.push(filter.type_check)
  }

  if (!isYiiEmpty(filter.q)) {
    conditions.push('(`name` LIKE ? OR `addr` LIKE ? OR `tambon` LIKE ? OR `amphur` LIKE ?)')
    const like = likeValue(filter.q!)
    params.push(like, like, like, like)
  }

  const rows = await query<InspectionRow>(
    `SELECT \`id\`, \`name\`, \`lat\`, \`lng\`, \`addr\`, \`tambon\`, \`amphur\`,
            \`province\`, \`province_ab\`, \`tel\`, \`type_check\`, \`open_time\`
       FROM \`${TABLE}\`
      WHERE ${conditions.join(' AND ')}
      ORDER BY \`province_ab\` ASC, \`name\` ASC`,
    params,
  )

  return rows
    .map((row) => {
      const lat = toNumberOrNull(row.lat)
      const lng = toNumberOrNull(row.lng)
      if (lat === null || lng === null) return null

      // เทียบเท่า VehicleInspection::getAddress() (models/VehicleInspection.php:51-54)
      const address = [row.addr, row.tambon, row.province]
        .filter((part) => part !== null && part !== '')
        .join(' ')

      return {
        id: Number(row.id),
        name: row.name,
        lat,
        lng,
        address,
        tel: row.tel,
        type_check: row.type_check,
        province: row.province || (row.province_ab ? provinceLabel(row.province_ab) : null),
        open_time: row.open_time ?? null,
      } satisfies InspectionMapPoint
    })
    .filter((point): point is InspectionMapPoint => point !== null)
}

/**
 * ตัวเลือกจังหวัดสำหรับตัวกรองบนแผนที่ — จาก `province_ab` (แบบเดียวกับ `_search.php` ของ Yii2)
 * เดิมอ่านคอลัมน์ `province` ซึ่งว่างทุกแถว ตัวเลือกจึงว่างเปล่า
 */
export async function listProvinces(): Promise<ProvinceOption[]> {
  interface Row extends RowDataPacket {
    province_ab: string
  }

  const rows = await query<Row>(
    `SELECT DISTINCT \`province_ab\` FROM \`${TABLE}\`
      WHERE \`province_ab\` IS NOT NULL AND TRIM(\`province_ab\`) <> ''`,
  )

  return buildProvinceOptions(rows.map((r) => r.province_ab))
}

export interface TypeCheckSummary {
  type_check: string | null
  count: number
}

/**
 * M-8 — สถิติจำนวน ตรอ. แยกตามประเภทที่รับตรวจ
 *
 * แทน raw SQL ใน `SiteController::actionAdmin()` (บรรทัด 81-82):
 *   SELECT COUNT(vehicle_inspection.type_check) AS cunt, vehicle_inspection.type_check
 *   FROM vehicle_inspection GROUP BY vehicle_inspection.type_check
 *
 * ⚠️ ของเดิมใช้ `COUNT(type_check)` ซึ่ง **ไม่นับแถวที่ type_check เป็น NULL**
 *    ทำให้กลุ่ม NULL แสดงค่า 0 ทั้งที่มีข้อมูลอยู่ — คงพฤติกรรมนี้ไว้ในคอลัมน์ `count`
 *    และเพิ่ม `rowCount` (COUNT(*)) ไว้ให้เห็นจำนวนจริงควบคู่กัน
 */
export async function countByTypeCheck(): Promise<
  Array<TypeCheckSummary & { rowCount: number }>
> {
  interface Row extends RowDataPacket {
    type_check: string | null
    cnt: number
    row_cnt: number
  }

  const rows = await query<Row>(
    `SELECT \`type_check\`,
            COUNT(\`type_check\`) AS cnt,
            COUNT(*)              AS row_cnt
       FROM \`${TABLE}\`
      GROUP BY \`type_check\`
      ORDER BY row_cnt DESC`,
  )

  return rows.map((row) => ({
    type_check: row.type_check,
    count: Number(row.cnt),
    rowCount: Number(row.row_cnt),
  }))
}

/** จำนวน ตรอ. ทั้งหมด และจำนวนที่มีพิกัดใช้งานได้ — ใช้บน dashboard */
export async function getInspectionStats(): Promise<{
  total: number
  withCoordinates: number
  /** จำนวนจังหวัด — กรุงเทพฯ ทั้ง 5 เขตพื้นที่นับเป็น 1 */
  provinces: number
  /** จำนวน ตรอ. ที่ไม่ได้ระบุจังหวัด */
  withoutProvince: number
}> {
  interface Row extends RowDataPacket {
    total: number
    with_coordinates: number
    provinces: number
    without_province: number
  }

  const rows = await query<Row>(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN \`lat\` IS NOT NULL AND \`lng\` IS NOT NULL
                      AND \`lat\` <> 0 AND \`lng\` <> 0 THEN 1 ELSE 0 END) AS with_coordinates,
            COUNT(DISTINCT ${provinceGroupExpression('`province_ab`')}) AS provinces,
            SUM(CASE WHEN \`province_ab\` IS NULL OR TRIM(\`province_ab\`) = '' THEN 1 ELSE 0 END)
              AS without_province
       FROM \`${TABLE}\``,
  )

  const row = rows[0]

  return {
    total: Number(row?.total ?? 0),
    withCoordinates: Number(row?.with_coordinates ?? 0),
    provinces: Number(row?.provinces ?? 0),
    withoutProvince: Number(row?.without_province ?? 0),
  }
}

/** จำนวนรูปสูงสุดต่อสถานที่ที่เปิดเผยสาธารณะ (หน้าต่างรายละเอียดบนแผนที่ และ API ภายนอก) */
const MAX_PUBLIC_PHOTOS = 12

/** จุดที่ต้องการหารูป — จาก `vehicle_inspection` */
export interface PhotoLookupPoint {
  id: number
  name: string | null
  lat: number | string | null
  lng: number | string | null
}

export interface PointPhotos {
  locationId: number
  photos: InspectionPublicPhoto[]
}

interface PhotoTarget {
  id: number
  name: string | null
  lat: number
  lng: number
}

/**
 * รูปของหลายจุดพร้อมกัน — จับคู่กับข้อมูลที่เจ้าหน้าที่บันทึกด้วยพิกัดและชื่อ (ดู `shared/photo-match.ts`)
 *
 * ใช้ query เพิ่มแค่ 2 ครั้งไม่ว่าจะมีกี่จุด:
 *  1. ข้อมูลที่มีรูปในกรอบรอบทุกจุด (OR ของกรอบสี่เหลี่ยม)
 *  2. รายการรูปของทุกข้อมูลที่จับคู่ได้
 *
 * จุดที่ไม่มั่นใจว่าตรงร้านจะไม่อยู่ใน Map ที่คืน · จุดที่จับคู่ได้แต่ไม่มีรูปที่เปิดเผยได้จะมี photos ว่าง
 */
export async function findPhotosForPoints(
  points: readonly PhotoLookupPoint[],
): Promise<Map<number, PointPhotos>> {
  const result = new Map<number, PointPhotos>()

  const targets: PhotoTarget[] = []
  for (const point of points) {
    const lat = toNumberOrNull(point.lat)
    const lng = toNumberOrNull(point.lng)
    if (lat === null || lng === null || lat === 0 || lng === 0) continue
    targets.push({ id: Number(point.id), name: point.name, lat, lng })
  }

  if (targets.length === 0) return result

  interface CandidateRow extends RowDataPacket {
    id: number
    name: string | null
    lat: string | number
    lng: string | number
    ref: string
    photo_count: number
  }

  // กรอบสี่เหลี่ยมคร่าว ๆ รอบแต่ละจุด แล้วค่อยคำนวณระยะจริงใน pickPhotoMatch
  const boxes: string[] = []
  const boxParams: number[] = []

  for (const target of targets) {
    const dLat = MATCH_RADIUS_METERS / 111_000
    const dLng = MATCH_RADIUS_METERS / (111_000 * Math.max(0.2, Math.cos((target.lat * Math.PI) / 180)))
    boxes.push('(l.`lat` BETWEEN ? AND ? AND l.`lng` BETWEEN ? AND ?)')
    boxParams.push(target.lat - dLat, target.lat + dLat, target.lng - dLng, target.lng + dLng)
  }

  const rows = await query<CandidateRow>(
    `SELECT l.\`id\`, l.\`name\`, l.\`lat\`, l.\`lng\`, l.\`ref\`, COUNT(u.\`upload_id\`) AS photo_count
       FROM \`inspection_location\` l
       JOIN \`uploads\` u ON u.\`ref\` = l.\`ref\`
      WHERE ${boxes.join(' OR ')}
      GROUP BY l.\`id\`, l.\`name\`, l.\`lat\`, l.\`lng\`, l.\`ref\``,
    boxParams,
  )

  if (rows.length === 0) return result

  const candidates = rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    lat: Number(row.lat),
    lng: Number(row.lng),
    photoCount: Number(row.photo_count),
    ref: row.ref,
  }))

  const matched = new Map<number, { locationId: number; ref: string }>()

  for (const target of targets) {
    const match = pickPhotoMatch(target, candidates)
    if (!match) continue
    const candidate = candidates.find((c) => c.id === match.candidate.id)!
    matched.set(target.id, { locationId: candidate.id, ref: candidate.ref })
  }

  if (matched.size === 0) return result

  interface UploadRow extends RowDataPacket {
    upload_id: number
    ref: string
    real_filename: string
  }

  const refs = [...new Set([...matched.values()].map((m) => m.ref))]

  const uploads = await query<UploadRow>(
    `SELECT \`upload_id\`, \`ref\`, \`real_filename\` FROM \`uploads\`
      WHERE \`ref\` IN (${refs.map(() => '?').join(', ')})
      ORDER BY \`ref\` ASC, \`upload_id\` ASC`,
    refs,
  )

  const photosByRef = new Map<string, InspectionPublicPhoto[]>()

  for (const upload of uploads) {
    // PDF หรือไฟล์ที่ไม่ใช่รูปไม่เปิดเผย
    if (!isPublicImageFile(upload.real_filename)) continue

    const list = photosByRef.get(upload.ref) ?? []
    if (list.length >= MAX_PUBLIC_PHOTOS) continue

    list.push({
      id: Number(upload.upload_id),
      thumbnailUrl: appPath(`/api/public/photos/${upload.upload_id}?size=thumb`),
      url: appPath(`/api/public/photos/${upload.upload_id}`),
    })
    photosByRef.set(upload.ref, list)
  }

  for (const [pointId, { locationId, ref }] of matched) {
    // จับคู่ได้แต่ไม่มีรูปที่เปิดเผยได้ (เช่นมีแต่ PDF/HEIC) ยังคืน locationId ให้เจ้าหน้าที่ลิงก์ไปแก้ไขได้
    result.set(pointId, { locationId, photos: photosByRef.get(ref) ?? [] })
  }

  return result
}

/**
 * รูปของจุดบนแผนที่หนึ่งจุด — ใช้กับหน้าต่างรายละเอียดบนแผนที่
 * คืนรายการว่างเมื่อไม่มั่นใจว่าตรงร้าน
 */
export async function findInspectionPhotos(id: number): Promise<InspectionPhotosResponse> {
  interface PointRow extends RowDataPacket {
    id: number
    name: string | null
    lat: string | number | null
    lng: string | number | null
  }

  const points = await query<PointRow>(
    `SELECT \`id\`, \`name\`, \`lat\`, \`lng\` FROM \`${TABLE}\` WHERE \`id\` = ? LIMIT 1`,
    [id],
  )

  const found = points[0] ? (await findPhotosForPoints(points)).get(Number(points[0].id)) : undefined

  return found
    ? { photos: found.photos, locationId: found.locationId, match: 'name' }
    : { photos: [], locationId: null, match: null }
}
