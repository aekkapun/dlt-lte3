/**
 * ตัวช่วยสำหรับ unit test ที่เรียกโค้ดใน `server/utils/`
 *
 * โค้ดฝั่ง Nitro ใช้ auto-import ของ h3 (`createError`, `getRequestHeader`, ฯลฯ)
 * ซึ่งไม่มีอยู่เมื่อ import ไฟล์เหล่านั้นตรง ๆ ใน vitest
 * จึงวางตัวแทนขั้นต่ำที่มีพฤติกรรมเหมือนกันไว้บน globalThis
 */

export class TestHttpError extends Error {
  statusCode: number
  statusMessage?: string
  data?: unknown

  constructor(input: {
    statusCode: number
    statusMessage?: string
    message?: string
    data?: unknown
  }) {
    super(input.message ?? input.statusMessage ?? 'error')
    this.statusCode = input.statusCode
    this.statusMessage = input.statusMessage
    this.data = input.data
  }
}

const globalScope = globalThis as unknown as Record<string, unknown>

globalScope.createError = (input: {
  statusCode: number
  statusMessage?: string
  message?: string
  data?: unknown
}) => new TestHttpError(input)
