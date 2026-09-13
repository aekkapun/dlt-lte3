import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { ConfigInput, ConfigItem, ConfigListQuery } from '#shared/schemas/config'
import type { Paginated } from '#shared/schemas/pagination'

/**
 * M-7 — Service ของตาราง `config`
 *
 * แทน `controllers/ConfigController.php` + `models/Config.php` + `models/ConfigSearch.php`
 *
 * ⚠️ ตารางนี้เป็นจุดที่อันตรายที่สุดในระบบ — `A002` คือ URL ของ SSO API
 *    ผู้ที่แก้ได้สามารถชี้การยืนยันตัวตนไปยังเซิร์ฟเวอร์ของตนเองแล้วยึดทุกบัญชี
 *    (Phase 0 SEC-1 ระบุว่าระบบเดิมเปิดให้ผู้ไม่ได้ login แก้ได้)
 */

const TABLE = 'config'

const SORTABLE_COLUMNS = ['id', 'code', 'desc', 'value'] as const

interface ConfigRow extends RowDataPacket {
  id: number
  code: string | null
  desc: string | null
  value: string | null
}

interface CountRow extends RowDataPacket {
  total: number
}

function toModel(row: ConfigRow): ConfigItem {
  return {
    id: Number(row.id),
    code: row.code,
    desc: row.desc,
    value: row.value,
  }
}

/** ค้นหาแบบแบ่งหน้า — เทียบเท่า `ConfigSearch::search()` */
export async function listConfigs(params: ConfigListQuery): Promise<Paginated<ConfigItem>> {
  const builder = new FilterBuilder()

  // เช่นเดียวกับ search อื่น: id ที่ไม่ใช่จำนวนเต็มทำให้ validate ไม่ผ่าน → ไม่กรองเลย
  const idFilterIsValid = isYiiEmpty(params.id) || isYiiInteger(params.id!)

  if (idFilterIsValid) {
    builder.andFilterEquals('`id`', isYiiEmpty(params.id) ? null : Number(params.id!.trim()))
    builder.andFilterLike('`code`', params.code)
    builder.andFilterLike('`desc`', params.desc)
    builder.andFilterLike('`value`', params.value)
  }

  const where = builder.build()

  const countRows = await query<CountRow>(
    `SELECT COUNT(*) AS total FROM \`${TABLE}\` ${where.sql}`,
    where.params,
  )
  const totalCount = Number(countRows[0]?.total ?? 0)

  const sortSpecs = parseSort(params.sort, SORTABLE_COLUMNS, { column: 'code', direction: 'ASC' })
  const orderBy = buildOrderBy(sortSpecs, quoteIdentifier)
  const offset = (params.page - 1) * params.perPage

  const rows = await query<ConfigRow>(
    `SELECT \`id\`, \`code\`, \`desc\`, \`value\`
       FROM \`${TABLE}\` ${where.sql} ${orderBy} ${buildLimitClause(params.perPage, offset)}`,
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

export async function findConfig(id: number, conn?: PoolConnection): Promise<ConfigItem | null> {
  const rows = await query<ConfigRow>(
    `SELECT \`id\`, \`code\`, \`desc\`, \`value\` FROM \`${TABLE}\` WHERE \`id\` = ? LIMIT 1`,
    [id],
    conn,
  )

  return rows[0] ? toModel(rows[0]) : null
}

/** ค้นด้วยรหัส — เทียบเท่า `Config::findOne(['code' => ...])` ที่ AuthService ใช้ */
export async function findConfigByCode(
  code: string,
  conn?: PoolConnection,
): Promise<ConfigItem | null> {
  const rows = await query<ConfigRow>(
    `SELECT \`id\`, \`code\`, \`desc\`, \`value\` FROM \`${TABLE}\` WHERE \`code\` = ? LIMIT 1`,
    [code],
    conn,
  )

  return rows[0] ? toModel(rows[0]) : null
}

export async function createConfig(
  input: ConfigInput,
  conn: PoolConnection,
): Promise<ConfigItem> {
  const result = await execute(
    `INSERT INTO \`${TABLE}\` (\`code\`, \`desc\`, \`value\`) VALUES (?, ?, ?)`,
    [input.code, input.desc, input.value],
    conn,
  )

  return { id: result.insertId, ...input }
}

export async function updateConfig(
  id: number,
  input: ConfigInput,
  conn: PoolConnection,
): Promise<ConfigItem> {
  await execute(
    `UPDATE \`${TABLE}\` SET \`code\` = ?, \`desc\` = ?, \`value\` = ? WHERE \`id\` = ?`,
    [input.code, input.desc, input.value, id],
    conn,
  )

  return { id, ...input }
}

export async function deleteConfig(id: number, conn: PoolConnection): Promise<void> {
  await execute(`DELETE FROM \`${TABLE}\` WHERE \`id\` = ?`, [id], conn)
}

/**
 * ตรวจว่าค่าที่จะบันทึกเป็น URL ที่ยอมรับได้หรือไม่ (ใช้กับ `A002`)
 *
 * ปฏิเสธ scheme อื่นนอกจาก https และปฏิเสธ host ที่ชี้กลับเข้าเครือข่ายภายใน
 * เพื่อไม่ให้ตั้งค่าเป็นปลายทางที่ทำให้เกิด SSRF หรือส่งรหัสผ่านออกไปแบบไม่เข้ารหัส
 */
export function validateAuthEndpoint(value: string | null): string | null {
  if (value === null || value.trim() === '') return 'ต้องระบุ URL ของระบบยืนยันตัวตน'

  let url: URL

  try {
    url = new URL(value.trim())
  } catch {
    return 'URL ไม่ถูกต้อง'
  }

  if (url.protocol !== 'https:') {
    return 'URL ของระบบยืนยันตัวตนต้องเป็น https เท่านั้น (รหัสผ่านถูกส่งผ่านช่องทางนี้)'
  }

  const host = url.hostname.toLowerCase()

  const isLoopback =
    host === 'localhost' ||
    host === '::1' ||
    /^127\./.test(host) ||
    /^0\.0\.0\.0$/.test(host)

  const isPrivate =
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)

  if (isLoopback || isPrivate) {
    return 'URL ต้องไม่ชี้ไปยังเครือข่ายภายในหรือเครื่องตนเอง'
  }

  // Nuxt ส่งรหัสผ่านไปที่ URL นี้โดยตรง — จำกัดให้เป็นบริการของกรมเท่านั้น
  if (host !== 'dlt.go.th' && !host.endsWith('.dlt.go.th')) {
    return 'URL ของระบบยืนยันตัวตนต้องเป็นโดเมน dlt.go.th เท่านั้น'
  }

  return null
}
