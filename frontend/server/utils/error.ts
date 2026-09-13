import { ZodError, type TypeOf, type ZodTypeAny } from 'zod'
import type { H3Event } from 'h3'

/**
 * Error handling กลางของทุก API (กฎข้อ 7)
 * — validate ด้วย Zod, คืน status code ที่ถูกต้อง, log ทุก error พร้อม timestamp + IP
 */

/** ดึง IP ของผู้เรียกโดยเคารพ X-Forwarded-For (อยู่หลัง Nginx) */
export function getClientIp(event: H3Event): string {
  const forwarded = getRequestHeader(event, 'x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()
  return getRequestHeader(event, 'x-real-ip') ?? event.node.req.socket.remoteAddress ?? 'unknown'
}

/** แปลง ZodError เป็น map ของ field → ข้อความ (รูปแบบเดียวกับ Yii2 `$model->errors`) */
export function formatZodErrors(error: ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  for (const issue of error.errors) {
    const key = issue.path.length ? issue.path.join('.') : '_'
    ;(result[key] ??= []).push(issue.message)
  }
  return result
}

/**
 * validate body ด้วย Zod แล้วโยน 422 พร้อมรายละเอียดรายฟิลด์เมื่อไม่ผ่าน
 *
 * ใช้ generic เป็นตัว schema เอง (ไม่ใช่ `ZodSchema<T>`) เพื่อให้ TypeScript
 * อนุมานเป็นชนิด **ผลลัพธ์** ของ schema หลัง transform/default ไม่ใช่ชนิดอินพุต
 */
export async function readValidatedBodyOrThrow<S extends ZodTypeAny>(
  event: H3Event,
  schema: S,
): Promise<TypeOf<S>> {
  const body = await readBody(event).catch(() => ({}))
  const parsed = schema.safeParse(body ?? {})
  if (!parsed.success) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'ข้อมูลที่ส่งมาไม่ถูกต้อง',
      data: { errors: formatZodErrors(parsed.error) },
    })
  }
  return parsed.data
}

/** validate query string ด้วย Zod แล้วโยน 400 เมื่อไม่ผ่าน */
export function getValidatedQueryOrThrow<S extends ZodTypeAny>(
  event: H3Event,
  schema: S,
): TypeOf<S> {
  const parsed = schema.safeParse(getQuery(event))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'พารามิเตอร์การค้นหาไม่ถูกต้อง',
      data: { errors: formatZodErrors(parsed.error) },
    })
  }
  return parsed.data
}

/** validate route param ด้วย Zod แล้วโยน 400 เมื่อไม่ผ่าน */
export function getValidatedRouteParamOrThrow<S extends ZodTypeAny>(
  event: H3Event,
  name: string,
  schema: S,
): TypeOf<S> {
  const parsed = schema.safeParse(getRouterParam(event, name))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: `พารามิเตอร์ ${name} ไม่ถูกต้อง`,
      data: { errors: formatZodErrors(parsed.error) },
    })
  }
  return parsed.data
}

/**
 * ครอบ handler ด้วย try/catch กลาง
 * — error ที่มี statusCode อยู่แล้ว (createError) ส่งต่อตามเดิม
 * — error อื่นถูก log พร้อม context แล้วคืน 500 โดยไม่เปิดเผยรายละเอียดภายใน
 */
export function defineApiHandler<T>(handler: (event: H3Event) => Promise<T>) {
  return defineEventHandler(async (event): Promise<T> => {
    try {
      return await handler(event)
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode

      if (statusCode && statusCode < 500) {
        // ข้อผิดพลาดฝั่งผู้เรียก — log ระดับ warn ไม่ต้องเก็บ stack
        console.warn(
          JSON.stringify({
            level: 'warn',
            ts: new Date().toISOString(),
            ip: getClientIp(event),
            method: event.method,
            path: event.path,
            statusCode,
            message: (err as Error).message,
          }),
        )
        throw err
      }

      // 502/503/504 ที่ handler ตั้งใจโยนด้วย createError (เช่น "ยังไม่ได้ตั้งค่า" หรือระบบปลายทางล่ม)
      // ส่งต่อให้ผู้เรียกรู้สาเหตุ — ต้องเป็น H3Error เท่านั้น เพราะ FetchError ของ $fetch
      // ก็มี statusCode และข้อความของมันมี URL ปลายทาง (อาจมี token) ห้ามหลุดออกไป
      if (isError(err) && statusCode && statusCode >= 502 && statusCode <= 504) {
        console.error(
          JSON.stringify({
            level: 'error',
            ts: new Date().toISOString(),
            ip: getClientIp(event),
            method: event.method,
            path: event.path,
            statusCode,
            message: err.message,
          }),
        )
        throw err
      }

      console.error(
        JSON.stringify({
          level: 'error',
          ts: new Date().toISOString(),
          ip: getClientIp(event),
          method: event.method,
          path: event.path,
          message: (err as Error)?.message ?? String(err),
          stack: (err as Error)?.stack,
        }),
      )

      throw createError({
        statusCode: 500,
        statusMessage: 'Internal Server Error',
        message: 'เกิดข้อผิดพลาดภายในระบบ กรุณาติดต่อผู้ดูแลระบบ',
      })
    }
  })
}
