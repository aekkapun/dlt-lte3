import type { PoolConnection } from 'mysql2/promise'
import type { H3Event } from 'h3'
import type { AuditAction, AuthUser } from '#shared/types'

/**
 * Audit trail (กฎข้อ 9 — PDPA)
 * บันทึก user_id, action, timestamp ทุก write operation
 *
 * ต้องรัน migration `db/migrations/2026_08_16_create_audit_log.sql` ก่อนใช้งาน
 * ระบบ Yii2 เดิม **ไม่มี audit trail เลย** — นี่เป็นส่วนที่เพิ่มใหม่ (ดู Diff Summary)
 */

export interface AuditEntry {
  action: AuditAction
  resource: string
  resourceId: string | null
  before: unknown
  after: unknown
}

/**
 * เขียน audit log
 * ต้องส่ง connection เดียวกับ transaction ของงานหลักเสมอ
 * เพื่อให้ log กับข้อมูลจริง commit/rollback พร้อมกัน
 */
export async function writeAudit(
  conn: PoolConnection,
  event: H3Event,
  /** ผู้กระทำ — ผู้ใช้ที่เข้าสู่ระบบ หรือผู้ใช้แทนสำหรับการกระทำผ่านลิงก์อัปโหลด (ดู linkActor) */
  user: Pick<AuthUser, 'id' | 'username'>,
  entry: AuditEntry,
): Promise<void> {
  await execute(
    `INSERT INTO audit_log
       (user_id, username, action, resource, resource_id, before_data, after_data, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      user.id,
      user.username,
      entry.action,
      entry.resource,
      entry.resourceId,
      entry.before === null || entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === null || entry.after === undefined ? null : JSON.stringify(entry.after),
      getClientIp(event),
      (getRequestHeader(event, 'user-agent') ?? '').slice(0, 255),
    ],
    conn,
  )
}
