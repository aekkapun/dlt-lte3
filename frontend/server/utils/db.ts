import mysql from 'mysql2/promise'
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise'

let pool: Pool | null = null

/**
 * MySQL connection pool — สร้างครั้งเดียวต่อ process
 * ค่าทั้งหมดมาจาก runtimeConfig (กฎข้อ 10: ห้าม hardcode credential)
 */
export function getPool(): Pool {
  if (pool) return pool

  const { db } = useRuntimeConfig()

  if (!db.host || !db.user || !db.database) {
    throw new Error(
      'ไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล — ต้องกำหนด NUXT_DB_HOST, NUXT_DB_USER, NUXT_DB_DATABASE',
    )
  }

  pool = mysql.createPool({
    host: db.host,
    port: Number(db.port) || 3306,
    user: db.user,
    password: db.password,
    database: db.database,
    waitForConnections: true,
    connectionLimit: Number(db.connectionLimit) || 10,
    queueLimit: 0,
    // ฐานข้อมูลเดิมเป็น utf8 (3-byte) — utf8mb4 ฝั่ง client อ่าน/เขียนได้ปกติ
    // และรองรับทันทีเมื่อ migrate คอลัมน์เป็น utf8mb4 (Phase 0 §6)
    charset: 'utf8mb4_unicode_ci',
    // คืน DECIMAL/BIGINT เป็น string เพื่อไม่ให้เสียความแม่นยำ
    decimalNumbers: false,
    dateStrings: true,
    // ปิด multipleStatements เด็ดขาด — ลดผลกระทบหากมี query ที่พลาดการ parameterize
    multipleStatements: false,
  })

  return pool
}

/**
 * รัน SELECT แบบ parameterized (กฎข้อ 6: ห้าม string concatenation)
 */
export async function query<T extends RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn?: PoolConnection,
): Promise<T[]> {
  const runner = conn ?? getPool()
  // mysql2 ประกาศชนิดค่าพารามิเตอร์ไว้แคบกว่าที่ service ส่งมา (string | number | null)
  // การ cast ที่นี่ไม่กระทบความปลอดภัย เพราะยังเป็น prepared statement เหมือนเดิม
  const [rows] = await runner.execute<T[]>(sql, params as never)
  return rows
}

/** รัน INSERT / UPDATE / DELETE แบบ parameterized */
export async function execute(
  sql: string,
  params: unknown[] = [],
  conn?: PoolConnection,
): Promise<ResultSetHeader> {
  const runner = conn ?? getPool()
  const [result] = await runner.execute<ResultSetHeader>(sql, params as never)
  return result
}

/**
 * ครอบงานด้วย transaction — คืน rollback อัตโนมัติเมื่อเกิด error
 * ใช้กับทุก operation ที่เขียนหลายแถว (bulk delete, delete + audit)
 */
export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await getPool().getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}
