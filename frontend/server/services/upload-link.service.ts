import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { H3Event } from 'h3'
import {
  UPLOAD_LINK_MAX_UPLOADS,
  uploadLinkStatus,
  type PublicLinkPhoto,
  type PublicUploadLinkView,
  type UploadLinkInfo,
  type UploadLinkStatus,
} from '#shared/upload-link'
import { isPublicImageFile } from '#shared/schemas/upload'

/**
 * ลิงก์ให้ ตรอ. อัปโหลดรูปเอง
 * กฎข้อ 5: SQL อยู่ที่นี่ · กฎข้อ 6: parameterized ทั้งหมด
 */

const LINK_TABLE = 'location_upload_link'
const LINK_FILE_TABLE = 'location_upload_link_file'

/** จำนวนรูปสูงสุดที่แสดงบนหน้าอัปโหลดของ ตรอ. */
const MAX_PUBLIC_LIST = 60

export interface UploadLinkRow extends RowDataPacket {
  id: number
  location_id: number
  nonce: string
  enabled: number
  max_uploads: number
  upload_count: number
  expires_in_seconds: number
  last_upload_seconds_ago: number | null
  created_by: number
}

export interface LinkedLocationRow extends UploadLinkRow {
  location_name: string | null
  location_addr: string | null
  location_ref: string | null
  loc_full_desc: string | null
}

// เวลาคำนวณในฐานข้อมูลเป็นจำนวนวินาที — ไม่ขึ้นกับ timezone ของ Node หรือ MySQL
const LINK_COLUMNS = `l.\`id\`, l.\`location_id\`, l.\`nonce\`, l.\`enabled\`, l.\`max_uploads\`, l.\`upload_count\`, l.\`created_by\`,
  TIMESTAMPDIFF(SECOND, NOW(), l.\`expires_at\`) AS expires_in_seconds,
  TIMESTAMPDIFF(SECOND, l.\`last_upload_at\`, NOW()) AS last_upload_seconds_ago`

export function statusOfLink(row: UploadLinkRow): UploadLinkStatus {
  return uploadLinkStatus({
    enabled: Number(row.enabled) === 1,
    expired: Number(row.expires_in_seconds) <= 0,
    uploadCount: Number(row.upload_count),
    maxUploads: Number(row.max_uploads),
  })
}

function authSecret(): string {
  const secret = String(useRuntimeConfig().authSecret ?? '')
  if (secret.length < 32) {
    throw new Error('NUXT_AUTH_SECRET ต้องถูกกำหนดและยาวอย่างน้อย 32 ตัวอักษร')
  }
  return secret
}

/** URL เต็มของหน้าอัปโหลด เช่น https://tss.dlt.go.th/qtb-map/u/<token> */
export function uploadLinkUrl(event: H3Event, row: Pick<UploadLinkRow, 'id' | 'nonce'>): string {
  const token = buildUploadLinkToken(authSecret(), Number(row.id), row.nonce)
  return new URL(appPath(`/u/${token}`), publicBaseUrl(event)).toString()
}

export async function findUploadLinkByLocation(
  locationId: number,
  conn?: PoolConnection,
): Promise<UploadLinkRow | null> {
  const rows = await query<UploadLinkRow>(
    `SELECT ${LINK_COLUMNS} FROM \`${LINK_TABLE}\` l WHERE l.\`location_id\` = ? LIMIT 1`,
    [locationId],
    conn,
  )
  return rows[0] ?? null
}

export async function countUploadsOfLink(linkId: number, conn?: PoolConnection): Promise<number> {
  interface Row extends RowDataPacket {
    total: number
  }
  const rows = await query<Row>(
    `SELECT COUNT(*) AS total FROM \`${LINK_FILE_TABLE}\` WHERE \`link_id\` = ?`,
    [linkId],
    conn,
  )
  return Number(rows[0]?.total ?? 0)
}

export async function toUploadLinkInfo(
  event: H3Event,
  row: UploadLinkRow,
  conn?: PoolConnection,
): Promise<UploadLinkInfo> {
  return {
    id: Number(row.id),
    url: uploadLinkUrl(event, row),
    status: statusOfLink(row),
    enabled: Number(row.enabled) === 1,
    expiresInSeconds: Number(row.expires_in_seconds),
    uploadCount: Number(row.upload_count),
    maxUploads: Number(row.max_uploads),
    lastUploadSecondsAgo: row.last_upload_seconds_ago === null ? null : Number(row.last_upload_seconds_ago),
    totalLinkUploads: await countUploadsOfLink(Number(row.id), conn),
  }
}

/** ข้อมูลที่บันทึกลง audit — ไม่เก็บ nonce */
export function auditSnapshot(row: UploadLinkRow | null) {
  if (!row) return null
  return {
    id: Number(row.id),
    location_id: Number(row.location_id),
    enabled: Number(row.enabled) === 1,
    expires_in_seconds: Number(row.expires_in_seconds),
    upload_count: Number(row.upload_count),
    max_uploads: Number(row.max_uploads),
  }
}

/**
 * สร้างลิงก์ หรือสร้างลิงก์ใหม่แทนลิงก์เดิม
 * nonce ใหม่ทำให้ลิงก์เดิมใช้ไม่ได้ทันที และนับจำนวนรูปใหม่จาก 0
 */
export async function saveUploadLink(
  locationId: number,
  days: number,
  userId: number,
  conn: PoolConnection,
): Promise<UploadLinkRow> {
  await execute(
    `INSERT INTO \`${LINK_TABLE}\`
       (\`location_id\`, \`nonce\`, \`enabled\`, \`expires_at\`, \`max_uploads\`, \`upload_count\`, \`created_by\`, \`updated_by\`)
     VALUES (?, ?, 1, DATE_ADD(NOW(), INTERVAL ? DAY), ?, 0, ?, ?)
     ON DUPLICATE KEY UPDATE
       \`nonce\` = VALUES(\`nonce\`),
       \`enabled\` = 1,
       \`expires_at\` = VALUES(\`expires_at\`),
       \`max_uploads\` = VALUES(\`max_uploads\`),
       \`upload_count\` = 0,
       \`updated_by\` = VALUES(\`updated_by\`)`,
    [locationId, newUploadLinkNonce(), days, UPLOAD_LINK_MAX_UPLOADS, userId, userId],
    conn,
  )

  return (await findUploadLinkByLocation(locationId, conn))!
}

/** เปิด/ปิดลิงก์ และต่ออายุนับจากตอนนี้ */
export async function updateUploadLink(
  locationId: number,
  changes: { enabled?: boolean; days?: number },
  userId: number,
  conn: PoolConnection,
): Promise<UploadLinkRow | null> {
  const sets: string[] = ['`updated_by` = ?']
  const params: unknown[] = [userId]

  if (changes.enabled !== undefined) {
    sets.push('`enabled` = ?')
    params.push(changes.enabled ? 1 : 0)
  }

  if (changes.days !== undefined) {
    sets.push('`expires_at` = DATE_ADD(NOW(), INTERVAL ? DAY)')
    params.push(changes.days)
  }

  params.push(locationId)

  await execute(`UPDATE \`${LINK_TABLE}\` SET ${sets.join(', ')} WHERE \`location_id\` = ?`, params, conn)

  return findUploadLinkByLocation(locationId, conn)
}

/**
 * หาลิงก์จาก token พร้อมข้อมูล ตรอ. — คืน null เมื่อรูปแบบผิด ไม่มีลิงก์ หรือลายเซ็นไม่ตรง
 * @param forUpdate ล็อกแถวลิงก์ไว้จนจบ transaction (ใช้ตอนอัปโหลดเพื่อนับจำนวนให้ถูก)
 */
export async function resolveUploadLink(
  token: string,
  conn?: PoolConnection,
  forUpdate = false,
): Promise<LinkedLocationRow | null> {
  const parsed = parseUploadLinkToken(token)
  if (!parsed) return null

  const rows = await query<LinkedLocationRow>(
    `SELECT ${LINK_COLUMNS},
            il.\`name\` AS location_name,
            il.\`addr\` AS location_addr,
            il.\`ref\`  AS location_ref,
            t.\`LOC_FULL_DESC\` AS loc_full_desc
       FROM \`${LINK_TABLE}\` l
       JOIN \`inspection_location\` il ON il.\`id\` = l.\`location_id\`
       LEFT JOIN \`tabt_location\` t ON t.\`LOC_CODE\` = il.\`loc_code\`
      WHERE l.\`id\` = ?
      LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`,
    [parsed.id],
    conn,
  )

  const row = rows[0]
  if (!row) return null

  return verifyUploadLinkToken(authSecret(), parsed, row.nonce) ? row : null
}

/** ข้อมูลสำหรับหน้าอัปโหลดของ ตรอ. — ลิงก์ที่ปิดหรือหมดอายุไม่เปิดเผยชื่อและรูปของ ตรอ. */
export async function buildPublicUploadLinkView(link: LinkedLocationRow): Promise<PublicUploadLinkView> {
  const status = statusOfLink(link)
  const base: PublicUploadLinkView = {
    status,
    location: null,
    expiresInSeconds: Number(link.expires_in_seconds),
    remaining: Math.max(0, Number(link.max_uploads) - Number(link.upload_count)),
    maxUploads: Number(link.max_uploads),
    photos: [],
  }

  if (status === 'disabled' || status === 'expired') return base

  const address = [link.location_addr, link.loc_full_desc].filter((part) => part && part.trim()).join(' ')
  base.location = { name: link.location_name, address: address || null }

  if (!link.location_ref) return base

  interface PhotoRow extends RowDataPacket {
    upload_id: number
    real_filename: string
    mine: number
  }

  const photos = await query<PhotoRow>(
    `SELECT u.\`upload_id\`, u.\`real_filename\`, (f.\`upload_id\` IS NOT NULL) AS mine
       FROM \`uploads\` u
       LEFT JOIN \`${LINK_FILE_TABLE}\` f ON f.\`upload_id\` = u.\`upload_id\` AND f.\`link_id\` = ?
      WHERE u.\`ref\` = ?
      ORDER BY mine DESC, u.\`upload_id\` DESC
      LIMIT ${MAX_PUBLIC_LIST * 2}`,
    [link.id, link.location_ref],
  )

  base.photos = photos
    .filter((p) => isPublicImageFile(p.real_filename))
    .slice(0, MAX_PUBLIC_LIST)
    .map((p) => toPublicLinkPhoto(Number(p.upload_id), Number(p.mine) === 1))

  return base
}

export function toPublicLinkPhoto(uploadId: number, mine: boolean): PublicLinkPhoto {
  return {
    id: uploadId,
    thumbnailUrl: appPath(`/api/public/photos/${uploadId}?size=thumb`),
    url: appPath(`/api/public/photos/${uploadId}`),
    mine,
  }
}

/** บันทึกว่ารูปนี้มาจากลิงก์ และนับจำนวนรูปของลิงก์ */
export async function recordLinkUpload(linkId: number, uploadId: number, conn: PoolConnection): Promise<void> {
  await execute(
    `INSERT INTO \`${LINK_FILE_TABLE}\` (\`upload_id\`, \`link_id\`) VALUES (?, ?)`,
    [uploadId, linkId],
    conn,
  )
  await execute(
    `UPDATE \`${LINK_TABLE}\` SET \`upload_count\` = \`upload_count\` + 1, \`last_upload_at\` = NOW() WHERE \`id\` = ?`,
    [linkId],
    conn,
  )
}

/** ตรวจว่ารูปนี้อัปโหลดผ่านลิงก์นี้หรือไม่ */
export async function isLinkUpload(linkId: number, uploadId: number, conn?: PoolConnection): Promise<boolean> {
  interface Row extends RowDataPacket {
    upload_id: number
  }
  const rows = await query<Row>(
    `SELECT \`upload_id\` FROM \`${LINK_FILE_TABLE}\` WHERE \`link_id\` = ? AND \`upload_id\` = ? LIMIT 1`,
    [linkId, uploadId],
    conn,
  )
  return rows.length > 0
}

/** ผู้กระทำใน audit log สำหรับการกระทำผ่านลิงก์ — อ้างอิงเจ้าหน้าที่ผู้สร้างลิงก์ */
export function linkActor(link: Pick<UploadLinkRow, 'id' | 'created_by'>) {
  return { id: Number(link.created_by), username: `upload-link#${link.id}` }
}
