import { writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { Upload } from '#shared/schemas/upload'

/**
 * M-9 — Service ของไฟล์แนบ (ตาราง `uploads` + ไฟล์บนดิสก์)
 *
 * รวมโค้ดที่ระบบเดิมคัดลอกซ้ำระหว่าง `LocationController` และ `JobController`
 * แบบบรรทัดต่อบรรทัด (Phase 0 DUP-1) ไว้ที่เดียว
 *
 * ความต่างสำคัญจากระบบเดิม:
 *  - ไฟล์อยู่ **นอก** document root แล้ว (`storage/photo/` แทน `web/photo/`)
 *  - ตรวจชนิดไฟล์จาก magic bytes เสมอ
 *  - ชื่อไฟล์สุ่มจาก crypto ไม่ได้มาจากชื่อที่ผู้ใช้ส่งมา
 *  - ลบไฟล์กับลบแถวในตารางอยู่ใน transaction เดียวกัน
 */

interface UploadRow extends RowDataPacket {
  upload_id: number
  ref: string
  file_name: string
  real_filename: string
  create_date: string | null
}

function toModel(row: UploadRow): Upload {
  return {
    upload_id: Number(row.upload_id),
    ref: row.ref,
    file_name: row.file_name,
    real_filename: row.real_filename,
    create_date: row.create_date,
    url: appPath(`/api/files/photo/${row.ref}/${row.real_filename}`),
    thumbnailUrl: appPath(`/api/files/photo/${row.ref}/thumbnail/${row.real_filename}`),
  }
}

/** รายการไฟล์ทั้งหมดของ ref หนึ่ง — แทน `getInitialPreview()` ของระบบเดิม */
export async function listUploads(ref: string, conn?: PoolConnection): Promise<Upload[]> {
  const rows = await query<UploadRow>(
    `SELECT \`upload_id\`, \`ref\`, \`file_name\`, \`real_filename\`, \`create_date\`
       FROM \`uploads\`
      WHERE \`ref\` = ?
      ORDER BY \`upload_id\` ASC`,
    [ref],
    conn,
  )

  return rows.map(toModel)
}

export interface UploadSummary {
  count: number
  /** ภาพย่อของรูปแรก — ใช้เป็นรูปหน้าปกในตารางรายการ */
  coverThumbnailUrl: string | null
}

/** จำนวนไฟล์และรูปหน้าปกของหลาย ref พร้อมกัน — query เดียว */
export async function summarizeUploadsByRefs(refs: string[]): Promise<Map<string, UploadSummary>> {
  const result = new Map<string, UploadSummary>()

  if (refs.length === 0) return result

  interface Row extends RowDataPacket {
    ref: string
    total: number
    cover: string | null
  }

  const placeholders = refs.map(() => '?').join(', ')

  const rows = await query<Row>(
    `SELECT u.\`ref\`, COUNT(*) AS total,
            (SELECT c.\`real_filename\` FROM \`uploads\` c
              WHERE c.\`ref\` = u.\`ref\` ORDER BY c.\`upload_id\` ASC LIMIT 1) AS cover
       FROM \`uploads\` u
      WHERE u.\`ref\` IN (${placeholders})
      GROUP BY u.\`ref\``,
    refs,
  )

  for (const row of rows) {
    result.set(row.ref, {
      count: Number(row.total),
      coverThumbnailUrl: row.cover ? appPath(`/api/files/photo/${row.ref}/thumbnail/${row.cover}`) : null,
    })
  }

  return result
}

/** นับจำนวนไฟล์ของหลาย ref พร้อมกัน — ใช้แสดงในตารางรายการ */
export async function countUploadsByRefs(refs: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>()

  if (refs.length === 0) return result

  interface Row extends RowDataPacket {
    ref: string
    total: number
  }

  const placeholders = refs.map(() => '?').join(', ')

  const rows = await query<Row>(
    `SELECT \`ref\`, COUNT(*) AS total FROM \`uploads\` WHERE \`ref\` IN (${placeholders}) GROUP BY \`ref\``,
    refs,
  )

  for (const row of rows) result.set(row.ref, Number(row.total))

  return result
}

export async function findUpload(
  uploadId: number,
  conn?: PoolConnection,
): Promise<Upload | null> {
  const rows = await query<UploadRow>(
    `SELECT \`upload_id\`, \`ref\`, \`file_name\`, \`real_filename\`, \`create_date\`
       FROM \`uploads\` WHERE \`upload_id\` = ? LIMIT 1`,
    [uploadId],
    conn,
  )

  return rows[0] ? toModel(rows[0]) : null
}

export interface IncomingFile {
  originalName: string
  data: Buffer
}

/**
 * บันทึกไฟล์หนึ่งไฟล์ลงดิสก์และตาราง `uploads`
 *
 * ตรวจชนิดจากเนื้อไฟล์ก่อนเสมอ แล้วจึงเขียนลงดิสก์
 * ถ้าเขียนแถวใน DB ไม่สำเร็จ transaction จะ rollback และไฟล์ที่เขียนไปแล้วจะถูกลบทิ้ง
 */
export async function saveUpload(
  ref: string,
  file: IncomingFile,
  conn: PoolConnection,
): Promise<Upload> {
  const detected = detectImage(file.data, file.originalName)

  await ensurePhotoDir(ref)

  const realFileName = generateFileName(detected.extension)
  const targetPath = photoPathFor(ref, realFileName)

  await writeFile(targetPath, file.data, { mode: 0o644 })

  try {
    const thumbnail = await createThumbnail(file.data)

    if (thumbnail) {
      await writeFile(thumbnailPathFor(ref, realFileName), thumbnail, { mode: 0o644 })
    }

    // เก็บชื่อเดิมไว้แสดงผลเท่านั้น ตัดตัวคั่น path และจำกัดความยาวตามคอลัมน์ (150)
    const displayName = file.originalName
      .replace(/[/\\\0]/g, '')
      .slice(0, 140)
      .trim()

    const result = await execute(
      `INSERT INTO \`uploads\` (\`ref\`, \`file_name\`, \`real_filename\`, \`create_date\`)
       VALUES (?, ?, ?, NOW())`,
      [ref, displayName || realFileName, realFileName],
      conn,
    )

    return {
      upload_id: result.insertId,
      ref,
      file_name: displayName || realFileName,
      real_filename: realFileName,
      create_date: new Date().toISOString(),
      url: appPath(`/api/files/photo/${ref}/${realFileName}`),
      thumbnailUrl: appPath(`/api/files/photo/${ref}/thumbnail/${realFileName}`),
    }
  } catch (err) {
    // ไฟล์ถูกเขียนไปแล้วแต่ขั้นตอนถัดไปล้มเหลว — เก็บกวาดไม่ให้เหลือไฟล์กำพร้า
    await unlink(targetPath).catch(() => undefined)
    await unlink(thumbnailPathFor(ref, realFileName)).catch(() => undefined)
    throw err
  }
}

/** ลบไฟล์เดียว ทั้งแถวในตารางและไฟล์บนดิสก์ */
export async function deleteUpload(upload: Upload, conn: PoolConnection): Promise<void> {
  await execute(`DELETE FROM \`uploads\` WHERE \`upload_id\` = ?`, [upload.upload_id], conn)

  await unlink(photoPathFor(upload.ref, upload.real_filename)).catch(() => undefined)
  await unlink(thumbnailPathFor(upload.ref, upload.real_filename)).catch(() => undefined)
}

/**
 * ลบไฟล์ทั้งหมดของ ref พร้อมโฟลเดอร์
 * แทนลำดับ `removeUploadDir()` + `Uploads::deleteAll(['ref' => ...])` ของระบบเดิม
 */
export async function deleteUploadsByRef(ref: string, conn: PoolConnection): Promise<number> {
  const result = await execute(`DELETE FROM \`uploads\` WHERE \`ref\` = ?`, [ref], conn)

  await removePhotoDir(ref)

  return result.affectedRows
}

/** path บนดิสก์สำหรับ serve ไฟล์ — ใช้โดย /api/files */
export function resolveStoredFile(
  ref: string,
  fileName: string,
  thumbnail: boolean,
): string {
  return thumbnail ? thumbnailPathFor(ref, fileName) : photoPathFor(ref, fileName)
}

/** path ของโฟลเดอร์ภาพย่อ — export ไว้ให้สคริปต์ migrate ใช้ */
export function thumbnailDirFor(ref: string): string {
  return join(photoDirFor(ref), 'thumbnail')
}
