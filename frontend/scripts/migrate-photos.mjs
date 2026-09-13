#!/usr/bin/env node
/**
 * M-9 — ย้ายไฟล์แนบจาก `web/photo/` (อยู่ใน document root) ไปยัง `storage/photo/`
 *
 * ทำไมต้องย้าย: โฟลเดอร์เดิมอยู่ใน document root ทำให้ไฟล์ทุกไฟล์เข้าถึงได้โดยไม่ต้อง login
 * และถ้ามีไฟล์สคริปต์หลุดเข้าไปจะถูก web server รันทันที (Phase 0 SEC-2)
 *
 * การใช้งาน (จากโฟลเดอร์ frontend/):
 *
 *   # 1. ดูก่อนว่าจะเกิดอะไรขึ้น — ไม่แตะไฟล์ใด ๆ
 *   node scripts/migrate-photos.mjs --source ../web/photo
 *
 *   # 2. ย้ายจริง (คัดลอก ไม่ลบต้นทาง)
 *   node scripts/migrate-photos.mjs --source ../web/photo --apply
 *
 *   # 3. สร้างภาพย่อที่ขาดหายเพิ่มด้วย
 *   node scripts/migrate-photos.mjs --source ../web/photo --apply --thumbnails
 *
 * สคริปต์นี้ **ไม่ลบไฟล์ต้นทาง** — ตรวจผลให้เรียบร้อยก่อนแล้วค่อยลบ `web/photo/` ด้วยมือ
 *
 * ตัวเลือก:
 *   --source <path>   โฟลเดอร์ต้นทาง (ค่าเริ่มต้น ../web/photo)
 *   --target <path>   โฟลเดอร์ปลายทาง (ค่าเริ่มต้นจาก NUXT_STORAGE_ROOT หรือ ./storage)
 *   --apply           ลงมือจริง (ถ้าไม่ใส่ = dry run)
 *   --thumbnails      สร้างภาพย่อที่ขาดหายด้วย sharp
 *   --limit <n>       จำกัดจำนวนแถวที่ประมวลผล (ใช้ตอนทดลอง)
 */

import { readFile, mkdir, copyFile, stat, writeFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, join, extname, basename } from 'node:path'
import process from 'node:process'
import mysql from 'mysql2/promise'

// ─── อ่านตัวเลือกจากบรรทัดคำสั่ง ────────────────────────────────────────────

function readFlag(name) {
  return process.argv.includes(`--${name}`)
}

function readOption(name, fallback) {
  const index = process.argv.indexOf(`--${name}`)
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const APPLY = readFlag('apply')
const MAKE_THUMBNAILS = readFlag('thumbnails')
const LIMIT = Number(readOption('limit', '0')) || 0

// ─── อ่านค่าจาก .env โดยไม่พึ่ง dependency เพิ่ม ────────────────────────────

function loadEnv(path) {
  if (!existsSync(path)) return

  const content = readFileSync(path, 'utf8')

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const eq = trimmed.indexOf('=')
    if (eq === -1) continue

    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()

    if (
      value.length >= 2 &&
      ((value[0] === '"' && value.at(-1) === '"') || (value[0] === "'" && value.at(-1) === "'"))
    ) {
      value = value.slice(1, -1)
    }

    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnv(resolve(process.cwd(), '.env'))

const SOURCE = resolve(readOption('source', '../web/photo'))
const TARGET = resolve(readOption('target', process.env.NUXT_STORAGE_ROOT ?? './storage'), 'photo')

// ─── ตัวช่วย ────────────────────────────────────────────────────────────────

/** ชื่อไฟล์ที่ระบบใหม่ยอมรับ: md5 32 ตัว + นามสกุลตัวพิมพ์เล็ก */
const SAFE_NAME = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/

const REF_PATTERN = /^[A-Za-z0-9_-]{4,64}$/

const stats = {
  rows: 0,
  copied: 0,
  thumbnailsCopied: 0,
  thumbnailsCreated: 0,
  renamed: 0,
  missingSource: 0,
  invalidRef: 0,
  invalidName: 0,
  skippedExisting: 0,
}

const problems = []

function log(...args) {
  console.log(...args)
}

async function fileExists(path) {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/** ปรับชื่อไฟล์ให้เข้ากับรูปแบบใหม่ — ตัวพิมพ์เล็กทั้งชื่อและนามสกุล */
function normalizeName(name) {
  const ext = extname(name).slice(1).toLowerCase()
  const stem = basename(name, extname(name)).toLowerCase()
  return `${stem}.${ext}`
}

// ─── เริ่มทำงาน ─────────────────────────────────────────────────────────────

log('')
log('  ย้ายไฟล์แนบไปยัง storage ที่อยู่นอก document root')
log(`  ต้นทาง : ${SOURCE}`)
log(`  ปลายทาง: ${TARGET}`)
log(`  โหมด   : ${APPLY ? 'ลงมือจริง (คัดลอก ไม่ลบต้นทาง)' : 'ทดลอง (dry run) — ไม่แตะไฟล์ใด ๆ'}`)
log(`  ภาพย่อ : ${MAKE_THUMBNAILS ? 'สร้างเพิ่มถ้าขาดหาย' : 'คัดลอกเฉพาะที่มีอยู่'}`)
log('')

if (!existsSync(SOURCE)) {
  console.error(`  ไม่พบโฟลเดอร์ต้นทาง: ${SOURCE}`)
  process.exit(1)
}

const connection = await mysql.createConnection({
  host: process.env.NUXT_DB_HOST ?? 'localhost',
  port: Number(process.env.NUXT_DB_PORT ?? 3306),
  user: process.env.NUXT_DB_USER ?? '',
  password: process.env.NUXT_DB_PASSWORD ?? '',
  database: process.env.NUXT_DB_DATABASE ?? '',
  charset: 'utf8mb4_unicode_ci',
})

try {
  const [rows] = await connection.execute(
    `SELECT u.\`upload_id\`, u.\`ref\`, u.\`real_filename\`, u.\`file_name\`
       FROM \`uploads\` u
      ORDER BY u.\`upload_id\` ASC
      ${LIMIT > 0 ? `LIMIT ${LIMIT}` : ''}`,
  )

  stats.rows = rows.length
  log(`  พบ ${rows.length} แถวในตาราง uploads`)
  log('')

  let sharpModule = null

  if (MAKE_THUMBNAILS) {
    try {
      sharpModule = (await import('sharp')).default
    } catch {
      log('  ! ไม่พบ sharp — ข้ามการสร้างภาพย่อ (ติดตั้งด้วย npm install sharp)')
    }
  }

  for (const row of rows) {
    const ref = String(row.ref ?? '')
    const original = String(row.real_filename ?? '')

    if (!REF_PATTERN.test(ref)) {
      stats.invalidRef++
      problems.push(`upload_id=${row.upload_id} ref ไม่ถูกรูปแบบ: ${JSON.stringify(ref)}`)
      continue
    }

    const normalized = normalizeName(original)

    if (!SAFE_NAME.test(normalized)) {
      stats.invalidName++
      problems.push(
        `upload_id=${row.upload_id} ชื่อไฟล์ไม่เข้ากับรูปแบบใหม่: ${JSON.stringify(original)}`,
      )
      continue
    }

    if (normalized !== original) stats.renamed++

    const sourceFile = join(SOURCE, ref, original)
    const targetDir = join(TARGET, ref)
    const targetFile = join(targetDir, normalized)

    if (!(await fileExists(sourceFile))) {
      stats.missingSource++
      problems.push(`upload_id=${row.upload_id} ไม่พบไฟล์ต้นทาง: ${sourceFile}`)
      continue
    }

    if (await fileExists(targetFile)) {
      stats.skippedExisting++
      continue
    }

    if (APPLY) {
      await mkdir(join(targetDir, 'thumbnail'), { recursive: true, mode: 0o755 })
      await copyFile(sourceFile, targetFile)
    }

    stats.copied++

    // ภาพย่อ
    const sourceThumb = join(SOURCE, ref, 'thumbnail', original)
    const targetThumb = join(targetDir, 'thumbnail', normalized)

    if (await fileExists(sourceThumb)) {
      if (APPLY) await copyFile(sourceThumb, targetThumb)
      stats.thumbnailsCopied++
    } else if (sharpModule) {
      if (APPLY) {
        try {
          const buffer = await readFile(sourceFile)
          const thumb = await sharpModule(buffer, { failOn: 'none' })
            .rotate()
            .resize({ width: 250, withoutEnlargement: true })
            .jpeg({ quality: 82 })
            .toBuffer()
          await writeFile(targetThumb, thumb, { mode: 0o644 })
          stats.thumbnailsCreated++
        } catch (err) {
          problems.push(`upload_id=${row.upload_id} สร้างภาพย่อไม่สำเร็จ: ${err.message}`)
        }
      } else {
        stats.thumbnailsCreated++
      }
    }

    // อัปเดตชื่อไฟล์ในฐานข้อมูลถ้ามีการเปลี่ยนตัวพิมพ์
    if (APPLY && normalized !== original) {
      await connection.execute(
        'UPDATE `uploads` SET `real_filename` = ? WHERE `upload_id` = ?',
        [normalized, row.upload_id],
      )
    }
  }

  // ─── สรุปผล ──────────────────────────────────────────────────────────────

  log('  สรุป')
  log(`    แถวทั้งหมด            ${stats.rows}`)
  log(`    คัดลอกไฟล์ต้นฉบับ      ${stats.copied}`)
  log(`    คัดลอกภาพย่อเดิม       ${stats.thumbnailsCopied}`)
  log(`    สร้างภาพย่อใหม่        ${stats.thumbnailsCreated}`)
  log(`    เปลี่ยนชื่อเป็นตัวพิมพ์เล็ก ${stats.renamed}`)
  log(`    มีอยู่แล้วที่ปลายทาง    ${stats.skippedExisting}`)
  log(`    ไม่พบไฟล์ต้นทาง        ${stats.missingSource}`)
  log(`    ref ผิดรูปแบบ          ${stats.invalidRef}`)
  log(`    ชื่อไฟล์ผิดรูปแบบ       ${stats.invalidName}`)
  log('')

  if (problems.length > 0) {
    log(`  พบปัญหา ${problems.length} รายการ (แสดง 50 รายการแรก):`)
    for (const problem of problems.slice(0, 50)) log(`    - ${problem}`)
    log('')
  }

  if (!APPLY) {
    log('  นี่เป็นการทดลองเท่านั้น — ใส่ --apply เพื่อลงมือจริง')
    log('')
  } else {
    log('  เสร็จสิ้น — ไฟล์ต้นทางยังอยู่ครบ')
    log('  ตรวจสอบการแสดงผลรูปภาพในระบบใหม่ให้เรียบร้อยก่อนลบ web/photo/')
    log('')
  }

  process.exit(problems.length > 0 ? 2 : 0)
} finally {
  await connection.end()
}
