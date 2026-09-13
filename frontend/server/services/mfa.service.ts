import type { PoolConnection, RowDataPacket } from 'mysql2/promise'

/**
 * ตาราง `user_mfa` — ต้องรัน `db/migrations/2026_09_13_create_user_mfa.sql` ก่อนใช้งาน
 */

export interface MfaRecord {
  userId: number
  secretEnc: string
  enabled: boolean
  backupCodes: string[]
  lastUsedStep: number | null
  enabledAt: string | null
}

interface MfaRow extends RowDataPacket {
  user_id: number
  secret_enc: string
  enabled: number
  backup_codes: string | string[] | null
  last_used_step: number | string | null
  enabled_at: string | null
}

function toRecord(row: MfaRow): MfaRecord {
  const raw = row.backup_codes
  const backupCodes = Array.isArray(raw) ? raw : raw ? (JSON.parse(raw) as string[]) : []

  return {
    userId: Number(row.user_id),
    secretEnc: row.secret_enc,
    enabled: Number(row.enabled) === 1,
    backupCodes,
    lastUsedStep: row.last_used_step === null ? null : Number(row.last_used_step),
    enabledAt: row.enabled_at,
  }
}

export async function findMfa(userId: number, conn?: PoolConnection): Promise<MfaRecord | null> {
  const rows = await query<MfaRow>(
    'SELECT * FROM `user_mfa` WHERE `user_id` = ? LIMIT 1',
    [userId],
    conn,
  )
  return rows[0] ? toRecord(rows[0]) : null
}

export async function hasEnabledMfa(userId: number): Promise<boolean> {
  return (await findMfa(userId))?.enabled === true
}

/** เริ่มตั้งค่า — แทนที่ secret เดิมที่ยังไม่ยืนยัน ห้ามเรียกเมื่อเปิดใช้งานอยู่แล้ว */
export async function saveMfaSetup(userId: number, secretEnc: string): Promise<void> {
  await execute(
    `INSERT INTO \`user_mfa\` (\`user_id\`, \`secret_enc\`, \`enabled\`, \`backup_codes\`, \`last_used_step\`)
     VALUES (?, ?, 0, NULL, NULL)
     ON DUPLICATE KEY UPDATE
       \`secret_enc\` = IF(\`enabled\` = 1, \`secret_enc\`, VALUES(\`secret_enc\`)),
       \`last_used_step\` = IF(\`enabled\` = 1, \`last_used_step\`, NULL)`,
    [userId, secretEnc],
  )
}

export async function enableMfa(
  userId: number,
  backupHashes: string[],
  step: number,
  conn: PoolConnection,
): Promise<void> {
  await execute(
    `UPDATE \`user_mfa\`
        SET \`enabled\` = 1, \`backup_codes\` = ?, \`last_used_step\` = ?, \`enabled_at\` = NOW()
      WHERE \`user_id\` = ? AND \`enabled\` = 0`,
    [JSON.stringify(backupHashes), step, userId],
    conn,
  )
}

/**
 * บันทึกการใช้รหัส TOTP — เงื่อนไข `last_used_step < ?` กันสองคำขอใช้รหัสเดียวกันพร้อมกัน
 * คืน false ถ้ามีคำขออื่นใช้ช่วงเวลานี้ไปก่อนแล้ว
 */
export async function markTotpUsed(userId: number, step: number): Promise<boolean> {
  const result = await execute(
    `UPDATE \`user_mfa\` SET \`last_used_step\` = ?
      WHERE \`user_id\` = ? AND (\`last_used_step\` IS NULL OR \`last_used_step\` < ?)`,
    [step, userId, step],
  )
  return result.affectedRows === 1
}

/** ใช้รหัสสำรองแล้ว — เขียนรายการที่เหลือ โดยตรวจว่ารายการเดิมยังไม่ถูกใช้โดยคำขออื่น */
export async function consumeBackupCode(
  userId: number,
  before: string[],
  after: string[],
): Promise<boolean> {
  const result = await execute(
    'UPDATE `user_mfa` SET `backup_codes` = ? WHERE `user_id` = ? AND JSON_LENGTH(`backup_codes`) = ?',
    [JSON.stringify(after), userId, before.length],
  )
  return result.affectedRows === 1
}

export async function deleteMfa(userId: number, conn?: PoolConnection): Promise<void> {
  await execute('DELETE FROM `user_mfa` WHERE `user_id` = ?', [userId], conn)
}
