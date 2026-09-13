import { z } from 'zod'
import { PERMISSIONS } from '#shared/rbac'

/**
 * GET /api/gis/landmarks?q=&limit= — ค้นหาสถานที่สำคัญจาก DLT GIS Center
 *
 * แทน Google Places Autocomplete ในกล่องค้นหาของ MapPicker
 * ใช้เฉพาะในฟอร์มเพิ่ม/แก้ไข ตรอ. จึงต้องมีสิทธิ์แก้ไขข้อมูลสถานที่
 */

const querySchema = z.object({
  q: z.string().trim().min(2, 'พิมพ์อย่างน้อย 2 ตัวอักษร').max(100),
  limit: z.coerce.number().int().min(1).max(20).default(10),
})

export default defineApiHandler(async (event) => {
  const user = await requirePermission(event, PERMISSIONS.LOCATION_UPDATE)
  const { q, limit } = getValidatedQueryOrThrow(event, querySchema)

  if (!gisConfigured()) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'ยังไม่ได้ตั้งค่า DLT GIS Center',
    })
  }

  consumeRateLimit(`gis-landmark:${user.id}`, { limit: 60, windowMs: 60_000 })

  try {
    return { results: await searchLandmarks(q, limit) }
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        event: 'gis_landmark_failure',
        userId: user.id,
        message: networkErrorCode(err),
      }),
    )

    throw createError({
      statusCode: 502,
      statusMessage: 'Bad Gateway',
      message: 'ค้นหาสถานที่ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    })
  }
})
