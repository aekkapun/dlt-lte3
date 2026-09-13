import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { UserListQuery, UserRecord, UserUpdateInput } from '#shared/schemas/user'
import type { Paginated } from '#shared/schemas/pagination'

/**
 * M-11 — Service ของตาราง `user` สำหรับการกำหนดสิทธิ์
 *
 * ⚠️ **ไม่มีฟังก์ชันสร้างหรือลบผู้ใช้** โดยเจตนา
 *    บัญชีถูกสร้างอัตโนมัติโดย `server/services/auth.service.ts` เมื่อเจ้าหน้าที่ login ผ่าน SSO
 *    การเพิ่มช่องทางสร้างบัญชีในระบบนี้จะทำให้มีบัญชีที่ SSO ไม่รู้จัก
 *
 * ⚠️ ผลของการปิดใช้งานบัญชี (`status` ≠ 10):
 *    - login ครั้งถัดไปถูกปฏิเสธ แม้ SSO จะยืนยันตัวตนผ่าน (แก้ SEC-8 ข้อ 3 แล้ว)
 *    - token ที่ออกไปก่อนหน้ายังใช้ได้จนหมดอายุ (สูงสุด 8 ชั่วโมง) เพราะ JWT ไม่ถามฐานข้อมูล
 */

const SORTABLE_COLUMNS = ['id', 'username', 'name', 'role', 'status', 'offLocCode'] as const

interface UserRow extends RowDataPacket {
  id: number
  username: string
  id_no: string | null
  role: number
  status: number
  title: string | null
  name: string | null
  surname: string | null
  positionDesc: string | null
  offLocCode: string | null
  offLocDesc: string | null
  orgFullNameDes: string | null
  created_at: number | null
  updated_at: number | null
  mfa_enabled: number | null
}

interface CountRow extends RowDataPacket {
  total: number
}

/** เทียบเท่า `User::getFullname()` — `title . name . ' ' . surname` */
function fullNameOf(row: UserRow): string {
  return `${row.title ?? ''}${row.name ?? ''} ${row.surname ?? ''}`.trim()
}

function toModel(row: UserRow): UserRecord {
  return {
    id: Number(row.id),
    username: row.username,
    id_no: row.id_no,
    role: Number(row.role),
    status: Number(row.status),
    title: row.title,
    name: row.name,
    surname: row.surname,
    fullName: fullNameOf(row),
    positionDesc: row.positionDesc,
    offLocCode: row.offLocCode,
    offLocDesc: row.offLocDesc,
    orgFullNameDes: row.orgFullNameDes,
    created_at: row.created_at === null ? null : Number(row.created_at),
    updated_at: row.updated_at === null ? null : Number(row.updated_at),
    mfaEnabled: Number(row.mfa_enabled) === 1,
  }
}

/** คอลัมน์ที่ดึงออกมา — ไม่รวม `password_hash`, `auth_key`, `password_reset_token` */
const SELECT_COLUMNS = `\`id\`, \`username\`, \`id_no\`, \`role\`, \`status\`, \`title\`, \`name\`,
  \`surname\`, \`positionDesc\`, \`offLocCode\`, \`offLocDesc\`, \`orgFullNameDes\`,
  \`created_at\`, \`updated_at\`,
  (SELECT \`enabled\` FROM \`user_mfa\` WHERE \`user_mfa\`.\`user_id\` = \`user\`.\`id\`) AS \`mfa_enabled\``

export async function listUsers(params: UserListQuery): Promise<Paginated<UserRecord>> {
  const builder = new FilterBuilder()

  const numericFiltersValid =
    (isYiiEmpty(params.id) || isYiiInteger(params.id!)) &&
    (isYiiEmpty(params.role) || isYiiInteger(params.role!))

  if (numericFiltersValid) {
    builder.andFilterEquals('`id`', isYiiEmpty(params.id) ? null : Number(params.id!.trim()))
    builder.andFilterEquals('`role`', isYiiEmpty(params.role) ? null : Number(params.role!.trim()))
    builder.andFilterLike('`username`', params.username)
    builder.andFilterLike("CONCAT_WS(' ', `name`, `surname`)", params.name)
    builder.andFilterEquals('`offLocCode`', params.offLocCode)
  }

  const where = builder.build()

  const countRows = await query<CountRow>(
    `SELECT COUNT(*) AS total FROM \`user\` ${where.sql}`,
    where.params,
  )
  const totalCount = Number(countRows[0]?.total ?? 0)

  const sortSpecs = parseSort(params.sort, SORTABLE_COLUMNS, { column: 'id', direction: 'ASC' })
  const orderBy = buildOrderBy(sortSpecs, quoteIdentifier)
  const offset = (params.page - 1) * params.perPage

  const rows = await query<UserRow>(
    `SELECT ${SELECT_COLUMNS} FROM \`user\` ${where.sql} ${orderBy} ${buildLimitClause(params.perPage, offset)}`,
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

export async function findUser(id: number, conn?: PoolConnection): Promise<UserRecord | null> {
  const rows = await query<UserRow>(
    `SELECT ${SELECT_COLUMNS} FROM \`user\` WHERE \`id\` = ? LIMIT 1`,
    [id],
    conn,
  )

  return rows[0] ? toModel(rows[0]) : null
}

/** แก้ไขเฉพาะ `role` และ `status` — ฟิลด์อื่นเป็นของ SSO */
export async function updateUserAccess(
  id: number,
  input: UserUpdateInput,
  conn: PoolConnection,
): Promise<void> {
  await execute(
    'UPDATE `user` SET `role` = ?, `status` = ?, `updated_at` = ? WHERE `id` = ?',
    [input.role, input.status, Math.floor(Date.now() / 1000), id],
    conn,
  )
}

/**
 * นับจำนวนผู้ดูแลระบบที่ยังใช้งานได้
 * ใช้กันไม่ให้ลดสิทธิ์ตัวเองจนไม่เหลือผู้ดูแลระบบเลย แล้วเข้าไปแก้คืนไม่ได้
 */
export async function countActiveAdmins(
  minAdminRole: number,
  conn?: PoolConnection,
): Promise<number> {
  const rows = await query<CountRow>(
    'SELECT COUNT(*) AS total FROM `user` WHERE `role` >= ? AND `status` = 10',
    [minAdminRole],
    conn,
  )

  return Number(rows[0]?.total ?? 0)
}

/** รายชื่อสำนักงานที่มีผู้ใช้อยู่ — ใช้เป็นตัวเลือกตัวกรอง */
export async function listUserOffices(): Promise<Array<{ code: string; desc: string | null }>> {
  interface Row extends RowDataPacket {
    offLocCode: string
    offLocDesc: string | null
  }

  const rows = await query<Row>(
    `SELECT \`offLocCode\`, MAX(\`offLocDesc\`) AS offLocDesc
       FROM \`user\`
      WHERE \`offLocCode\` IS NOT NULL AND \`offLocCode\` <> ''
      GROUP BY \`offLocCode\`
      ORDER BY \`offLocCode\` ASC`,
  )

  return rows.map((row) => ({ code: row.offLocCode, desc: row.offLocDesc }))
}
