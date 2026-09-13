#!/usr/bin/env node
/**
 * สร้าง API key ใหม่สำหรับระบบภายนอก
 *
 *   npm run api-key:new -- one-app
 *
 * แสดง key จริงครั้งเดียว (ส่งให้ระบบปลายทาง) และบรรทัดที่ต้องเพิ่มใน NUXT_EXTERNAL_API_KEYS
 * ระบบนี้เก็บเฉพาะ SHA-256 ของ key — ถ้า key หายต้องออกใหม่
 */
import { createHash, randomBytes } from 'node:crypto'

const name = (process.argv[2] ?? '').trim()

if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(name)) {
  console.error('ใช้งาน: npm run api-key:new -- <ชื่อระบบ>  (a-z 0-9 . _ - ยาวไม่เกิน 64 ตัว)')
  process.exit(1)
}

const key = `dltil_${randomBytes(32).toString('base64url')}`
const hash = createHash('sha256').update(key, 'utf8').digest('hex')

console.log(`ระบบ: ${name}`)
console.log('')
console.log('API key (ส่งให้ระบบปลายทาง แสดงครั้งเดียว):')
console.log(`  ${key}`)
console.log('')
console.log('เพิ่มรายการนี้ใน NUXT_EXTERNAL_API_KEYS (คั่นรายการด้วยจุลภาค):')
console.log(`  ${name}:${hash}`)
