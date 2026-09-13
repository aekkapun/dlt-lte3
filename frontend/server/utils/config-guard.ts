import type { H3Event } from 'h3'
import { isAuthCriticalCode, type ConfigInput } from '#shared/schemas/config'

/**
 * มาตรการป้องกันเพิ่มสำหรับการตั้งค่าที่กระทบระบบยืนยันตัวตน (`A001`, `A002`)
 *
 * เหตุผล: ถ้าแก้ `A002` ให้ชี้ไปเซิร์ฟเวอร์ของผู้โจมตี ระบบจะส่งชื่อผู้ใช้และรหัสผ่าน
 * ของเจ้าหน้าที่ทุกคนไปให้ทันที และถ้าตั้ง `A001 = 'N'` จะข้าม SSO ไปใช้ hash ในเครื่อง
 * ทั้งสองกรณีเป็นการยึดระบบได้ทันที (Phase 0 SEC-1)
 *
 * ระบบเดิมเปิดให้ผู้ที่ไม่ได้ login แก้ได้เลย ที่นี่มีสามชั้น:
 *   1. ต้องเป็นผู้ดูแลระบบ (ตรวจที่ endpoint)
 *   2. ต้องส่ง header ยืนยันเจตนา `x-confirm-auth-change: yes`
 *   3. ค่าที่จะบันทึกต้องผ่านการตรวจรูปแบบ (A002 ต้องเป็น https และไม่ชี้เข้าเครือข่ายภายใน)
 */

const CONFIRM_HEADER = 'x-confirm-auth-change'

export function assertAuthConfigChangeAllowed(
  event: H3Event,
  input: ConfigInput,
  existingCode?: string | null,
): void {
  const affectsAuth = isAuthCriticalCode(input.code) || isAuthCriticalCode(existingCode ?? null)

  if (!affectsAuth) return

  if (getRequestHeader(event, CONFIRM_HEADER) !== 'yes') {
    throw createError({
      statusCode: 428,
      statusMessage: 'Precondition Required',
      message:
        'การตั้งค่านี้ควบคุมระบบยืนยันตัวตนของทั้งระบบ ต้องยืนยันเจตนาก่อนบันทึก',
      data: { requiresConfirmation: true, code: input.code ?? existingCode },
    })
  }

  const code = (input.code ?? existingCode ?? '').trim().toUpperCase()

  if (code === 'A002') {
    const problem = validateAuthEndpoint(input.value)

    if (problem) {
      throw createError({
        statusCode: 422,
        statusMessage: 'Unprocessable Entity',
        message: problem,
        data: { errors: { value: [problem] } },
      })
    }
  }

  if (code === 'A001') {
    const value = (input.value ?? '').trim().toUpperCase()

    if (value !== 'Y' && value !== 'N') {
      throw createError({
        statusCode: 422,
        statusMessage: 'Unprocessable Entity',
        message: "ค่าของ A001 ต้องเป็น 'Y' (ใช้ SSO) หรือ 'N' (ใช้รหัสผ่านในเครื่อง) เท่านั้น",
        data: {
          errors: {
            value: ["ต้องเป็น 'Y' หรือ 'N' เท่านั้น"],
          },
        },
      })
    }
  }
}

/** บันทึก log แยกต่างหากเมื่อมีการแก้การตั้งค่าที่กระทบ auth */
export function logAuthConfigChange(
  event: H3Event,
  username: string,
  code: string | null,
  before: string | null,
  after: string | null,
): void {
  if (!isAuthCriticalCode(code)) return

  console.warn(
    JSON.stringify({
      level: 'warn',
      ts: new Date().toISOString(),
      ip: getClientIp(event),
      event: 'auth_config_changed',
      username,
      code,
      before,
      after,
    }),
  )
}
