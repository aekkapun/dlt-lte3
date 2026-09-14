import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * กันถอยหลัง: deploy ใต้ path ย่อย (https://tss.dlt.go.th/qtb-map/) ทุกคำขอจากเบราว์เซอร์ต้องต่อ base path
 *
 * `$csrfFetch` ของ nuxt-csurf ไม่ต่อ base path — เคยทำให้เข้าสู่ระบบบน production ได้ 404
 * เพราะคำขอไปที่ /api/auth/login ของแอปอื่นแทน /qtb-map/api/auth/login
 */

const ROOT = join(__dirname, '..', '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}

const clientFiles = [...sourceFiles(join(ROOT, 'app')), ...sourceFiles(join(ROOT, 'stores'))]

describe('คำขอจากเบราว์เซอร์ต่อ base path', () => {
  it('ไม่มีการเรียก $csrfFetch ของ nuxt-csurf (ใช้ $apiFetch แทน)', () => {
    // จับการใช้งานจริง เช่น useNuxtApp().$csrfFetch หรือ const { $csrfFetch } = ... ไม่นับคอมเมนต์
    const usage = /\.\$csrfFetch\b|\{[^}]*\$csrfFetch\b[^}]*\}\s*=/
    const offenders = clientFiles.filter((file) => usage.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })

  it('ไม่ใช้ fetch() หรือ XMLHttpRequest กับ path แบบ /api/... ตรง ๆ', () => {
    const pattern = /(?<![$\w.])fetch\(\s*['"`]\/api\/|\.open\(\s*['"`]\w+['"`]\s*,\s*['"`]\/api\//
    const offenders = clientFiles.filter((file) => pattern.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})
