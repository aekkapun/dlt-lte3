/**
 * Rate limiter แบบ in-memory (fixed window)
 *
 * เพียงพอสำหรับ deployment เดี่ยวตาม PM2 ecosystem ของ DLT
 * ถ้าขยายเป็นหลาย instance ให้เปลี่ยน store เป็น Redis โดยไม่ต้องแก้จุดเรียกใช้
 *
 * ระบบ Yii2 เดิมไม่มี rate limit บน login เลย (SEC-8)
 */

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/** ล้าง bucket ที่หมดอายุเพื่อไม่ให้ Map โตไม่จำกัด */
function sweep(now: number): void {
  if (buckets.size < 1000) return
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export interface RateLimitOptions {
  /** จำนวนครั้งสูงสุดต่อหน้าต่างเวลา */
  limit: number
  /** ความยาวหน้าต่างเวลา (มิลลิวินาที) */
  windowMs: number
}

/**
 * ตรวจและนับ 1 ครั้ง — โยน 429 เมื่อเกินโควตา
 * `key` ควรประกอบด้วยชื่อ endpoint + ตัวระบุผู้เรียก เช่น `login:1.2.3.4`
 */
export function consumeRateLimit(key: string, options: RateLimitOptions): void {
  const now = Date.now()
  sweep(now)

  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs })
    return
  }

  bucket.count += 1

  if (bucket.count > options.limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000)
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: `พยายามบ่อยเกินไป กรุณารอ ${retryAfter} วินาที`,
      data: { retryAfter },
    })
  }
}

/** ล้างตัวนับหลังทำสำเร็จ เพื่อไม่ให้ผู้ใช้ปกติถูกบล็อกจากความพยายามที่ผ่านมา */
export function resetRateLimit(key: string): void {
  buckets.delete(key)
}
