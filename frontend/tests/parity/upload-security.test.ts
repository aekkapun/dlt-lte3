import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { detectImage } from '../../server/utils/image'
import { safeJoin, sanitizeFileName, assertValidRef } from '../../server/utils/storage'

/**
 * Security test — การอัปโหลดไฟล์ (Phase 0 SEC-2)
 *
 * ไม่ใช่ parity test เพราะระบบเดิม **ไม่มีการตรวจใด ๆ เลย** — ทุกเคสในไฟล์นี้
 * คือพฤติกรรมที่เพิ่มเข้ามาใหม่เพื่อปิดช่องโหว่ แต่ละเคสอธิบายว่าถ้าไม่ตรวจจะเกิดอะไร
 */

/** สร้าง buffer ที่ขึ้นต้นด้วย magic bytes ของแต่ละชนิด */
function withHeader(bytes: number[], padTo = 64): Buffer {
  const buf = Buffer.alloc(padTo)
  Buffer.from(bytes).copy(buf)
  return buf
}

const JPEG = withHeader([0xff, 0xd8, 0xff, 0xe0])
const PNG = withHeader([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const GIF = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(58)])

const WEBP = (() => {
  const buf = Buffer.alloc(64)
  buf.write('RIFF', 0, 'latin1')
  buf.write('WEBP', 8, 'latin1')
  return buf
})()

const HEIC = (() => {
  const buf = Buffer.alloc(64)
  buf.write('ftyp', 4, 'latin1')
  buf.write('heic', 8, 'latin1')
  return buf
})()

describe('ตรวจชนิดไฟล์จาก magic bytes ไม่ใช่จากนามสกุล', () => {
  const accepted: Array<[string, Buffer, string]> = [
    ['JPEG', JPEG, 'jpg'],
    ['PNG', PNG, 'png'],
    ['GIF', GIF, 'gif'],
    ['WebP', WEBP, 'webp'],
    ['HEIC', HEIC, 'heic'],
  ]

  for (const [label, buffer, extension] of accepted) {
    it(`ยอมรับ ${label} และคืนนามสกุลตามชนิดจริง (${extension})`, () => {
      // ชื่อไฟล์จงใจใส่นามสกุลผิด — ระบบต้องเชื่อเนื้อไฟล์ ไม่เชื่อชื่อ
      expect(detectImage(buffer, 'anything.txt').extension).toBe(extension)
    })
  }

  it('ปฏิเสธไฟล์ PHP ที่เปลี่ยนนามสกุลเป็น .jpg — ช่องทาง RCE ของระบบเดิม', () => {
    const webshell = Buffer.from('<?php system($_GET["c"]); ?>', 'utf8')
    expect(() => detectImage(webshell, 'innocent.jpg')).toThrow()
  })

  it('ปฏิเสธ HTML ที่อาจถูกเสิร์ฟแล้วรัน script', () => {
    const html = Buffer.from('<html><script>alert(1)</script></html>', 'utf8')
    expect(() => detectImage(html, 'x.png')).toThrow()
  })

  it('ปฏิเสธ SVG — เป็นไฟล์ XML ที่ฝัง script ได้ ไม่ใช่ภาพ raster', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>', 'utf8')
    expect(() => detectImage(svg, 'x.svg')).toThrow()
  })

  it('ปฏิเสธไฟล์ว่าง', () => {
    expect(() => detectImage(Buffer.alloc(0), 'empty.jpg')).toThrow()
  })

  it('ปฏิเสธไฟล์ที่ใหญ่เกิน 10 MB', () => {
    const huge = Buffer.alloc(11 * 1024 * 1024)
    JPEG.copy(huge)
    expect(() => detectImage(huge, 'huge.jpg')).toThrow()
  })

  it('ปฏิเสธ ZIP ที่ถูกเปลี่ยนนามสกุล', () => {
    const zip = withHeader([0x50, 0x4b, 0x03, 0x04])
    expect(() => detectImage(zip, 'photo.png')).toThrow()
  })
})

describe('กัน path traversal ผ่าน ref (SEC-2)', () => {
  const invalidRefs = [
    '../../etc',
    '..',
    'a/../../b',
    'ref/../../..',
    'ref\\..\\..',
    'ref with space',
    'ref;rm -rf',
    '',
    'ab', // สั้นเกินไป
    'x'.repeat(65), // ยาวเกินไป
  ]

  for (const ref of invalidRefs) {
    it(`ปฏิเสธ ref ${JSON.stringify(ref)}`, () => {
      expect(() => assertValidRef(ref)).toThrow()
    })
  }

  it('ยอมรับ ref รูปแบบเดียวกับที่ระบบเดิมสร้าง (base64url)', () => {
    expect(assertValidRef('AbC-123_xyzAbC-123_xyzAbC1')).toBe('AbC-123_xyzAbC-123_xyzAbC1')
  })
})

describe('safeJoin ต้องไม่ยอมให้หลุดออกนอกโฟลเดอร์ราก', () => {
  const base = resolve('/srv/storage')

  it('path ปกติอยู่ใต้ราก', () => {
    expect(safeJoin(base, 'photo', 'abcd').startsWith(base)).toBe(true)
  })

  it('โยน error เมื่อพยายามไต่ขึ้นไปข้างบน', () => {
    expect(() => safeJoin(base, '..', '..', 'etc', 'passwd')).toThrow()
  })

  it('โยน error เมื่อมี .. ปนอยู่กลาง path', () => {
    expect(() => safeJoin(base, 'photo/../../../root')).toThrow()
  })
})

describe('ชื่อไฟล์ต้องเป็นรูปแบบที่ระบบสร้างเองเท่านั้น', () => {
  it('ยอมรับ hex 32 ตัว + นามสกุล', () => {
    expect(sanitizeFileName('a'.repeat(32) + '.jpg')).toBe('a'.repeat(32) + '.jpg')
  })

  const invalid = [
    '../../etc/passwd',
    'shell.php',
    // นามสกุลนอก whitelist ต้องถูกปฏิเสธแม้ชื่อจะถูกรูปแบบ hex ก็ตาม
    'a'.repeat(32) + '.php',
    'a'.repeat(32) + '.phtml',
    'a'.repeat(32) + '.svg',
    'a'.repeat(32) + '.html',
    'a'.repeat(31) + '.jpg',
    'ABCDEF' + 'a'.repeat(26) + '.jpg', // ตัวพิมพ์ใหญ่
    'photo.jpg',
    'a'.repeat(32),
  ]

  for (const name of invalid) {
    it(`ปฏิเสธ ${JSON.stringify(name)}`, () => {
      expect(() => sanitizeFileName(name)).toThrow()
    })
  }
})
