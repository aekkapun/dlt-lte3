import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  THUMBNAIL_WIDTH,
} from '#shared/schemas/upload'

/**
 * ตรวจสอบและแปลงไฟล์ภาพ
 *
 * แก้ Phase 0 SEC-2 ที่ต้นเหตุ — ระบบเดิมไม่ตรวจชนิดไฟล์เลย
 * `accept="image/*"` ในฟอร์มเป็น client-side เท่านั้นและ bypass ได้
 *
 * การตรวจที่นี่อ่าน **magic bytes ของไฟล์จริง** ไม่เชื่อทั้งนามสกุลและ Content-Type ที่ client ส่งมา
 */

interface Signature {
  mime: (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
  extension: string
  test: (buf: Buffer) => boolean
}

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'])

const SIGNATURES: Signature[] = [
  {
    mime: 'image/jpeg',
    extension: 'jpg',
    test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/png',
    extension: 'png',
    test: (b) =>
      b.length > 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    mime: 'image/gif',
    extension: 'gif',
    test: (b) => b.length > 6 && b.subarray(0, 6).toString('latin1').startsWith('GIF8'),
  },
  {
    mime: 'image/webp',
    extension: 'webp',
    test: (b) =>
      b.length > 12 &&
      b.subarray(0, 4).toString('latin1') === 'RIFF' &&
      b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
  {
    mime: 'image/heic',
    extension: 'heic',
    test: (b) =>
      b.length > 12 &&
      b.subarray(4, 8).toString('latin1') === 'ftyp' &&
      HEIF_BRANDS.has(b.subarray(8, 12).toString('latin1')),
  },
]

export interface DetectedImage {
  mime: string
  /** นามสกุลตามชนิดจริงของไฟล์ ไม่ใช่ตามชื่อที่ผู้ใช้ส่งมา */
  extension: string
}

/**
 * ตรวจว่าเนื้อไฟล์เป็นภาพชนิดที่อนุญาตจริงหรือไม่
 *
 * @throws 400 เมื่อไฟล์ว่าง ใหญ่เกิน หรือไม่ใช่ภาพที่รองรับ
 */
export function detectImage(buffer: Buffer, originalName: string): DetectedImage {
  if (buffer.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: `ไฟล์ ${originalName} ว่างเปล่า`,
    })
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw createError({
      statusCode: 413,
      statusMessage: 'Payload Too Large',
      message: `ไฟล์ ${originalName} มีขนาดเกิน ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB`,
    })
  }

  const match = SIGNATURES.find((sig) => sig.test(buffer))

  if (!match) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: `ไฟล์ ${originalName} ไม่ใช่ภาพชนิดที่รองรับ (${ALLOWED_IMAGE_EXTENSIONS.join(', ')})`,
    })
  }

  return { mime: match.mime, extension: match.extension }
}

/**
 * สร้างภาพย่อความกว้าง 250px — ค่าเดียวกับ `$image->resize(250)` ของระบบเดิม
 *
 * คืน null เมื่อสร้างไม่ได้ (เช่นไฟล์ HEIC ที่ sharp ในเครื่องไม่ได้คอมไพล์ libheif มาด้วย)
 * ในกรณีนั้นหน้าจอจะแสดงภาพต้นฉบับแทน ไม่ทำให้การอัปโหลดล้มเหลว
 */
export async function createThumbnail(buffer: Buffer): Promise<Buffer | null> {
  try {
    const { default: sharp } = await import('sharp')

    return await sharp(buffer, { failOn: 'none' })
      .rotate() // เคารพ EXIF orientation จากกล้องมือถือ
      .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer()
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        event: 'thumbnail_failed',
        message: (err as Error).message,
      }),
    )
    return null
  }
}

/** Content-Type ที่ใช้ตอบกลับตอน serve ไฟล์ */
export function contentTypeFor(extension: string): string {
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    jfif: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
  }

  return map[extension.toLowerCase()] ?? 'application/octet-stream'
}
