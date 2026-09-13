import { z } from 'zod'

/**
 * DLT Auth MDM Gateway — ยืนยันตัวตนเจ้าหน้าที่ด้วยบัญชี MDM
 * https://it-asset.dlt.go.th/auth-mdm/admin/docs
 *
 * ทุกคำขอเรียกจากฝั่ง server เท่านั้น — `X-App-Secret` และ token ของ Gateway ไม่เคยไปถึงเบราว์เซอร์
 *
 * | Endpoint | Header | ผลลัพธ์ |
 * |---|---|---|
 * | POST /api/auth/login  | X-App-Id, X-App-Secret | `{ success, token, user }` — token อายุ 1 ชั่วโมง |
 * | POST /api/auth/logout | Authorization: Bearer  | token ถูก blacklist ทันที |
 *
 * ตรวจกับ Gateway จริงเมื่อ 13 ก.ย. 2569 (ไม่ส่งข้อมูลรับรอง):
 *   login ไม่มี header → 401 `{"success":false,"error":"Missing X-App-Id or X-App-Secret headers"}`
 */

/** ข้อผิดพลาดที่ไม่ใช่ความผิดของผู้ใช้ — ตั้งค่าผิด หรือ Gateway ขัดข้อง */
export class GatewayUnavailableError extends Error {
  constructor(
    message: string,
    readonly kind: 'config' | 'upstream',
  ) {
    super(message)
    this.name = 'GatewayUnavailableError'
  }
}

/** user object ที่ Gateway ส่งกลับตอน login */
export const gatewayUserSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  username: z.preprocess((v) => (v === null || v === undefined ? '' : String(v).trim()), z.string().min(1)),
  fullname: z.string().nullish(),
  position: z.string().nullish(),
  organization: z.string().nullish(),
  off_loc_code: z.union([z.string(), z.number()]).nullish(),
})

export type GatewayUser = z.infer<typeof gatewayUserSchema>

export type GatewayLoginResult =
  | { kind: 'accepted'; token: string; user: GatewayUser }
  | { kind: 'rejected' }

/**
 * แปลผลตอบกลับของ `POST /api/auth/login`
 *
 * | สถานะ | ความหมาย | ผล |
 * |---|---|---|
 * | 200 + success + token + user | สำเร็จ | `accepted` |
 * | 400 / 401 ที่ไม่เกี่ยวกับ app credentials | ชื่อผู้ใช้หรือรหัสผ่านผิด | `rejected` |
 * | 401 ที่ข้อความพูดถึง X-App-Id / X-App-Secret / app | app ยังไม่ลงทะเบียนหรือ secret ผิด | โยน `config` |
 * | 5xx หรือรูปแบบไม่ถูกต้อง | Gateway ขัดข้อง | โยน `upstream` |
 */
export function parseGatewayLogin(status: number, body: unknown): GatewayLoginResult {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const errorText = String(data.error ?? data.message ?? '')

  if (status >= 500) {
    throw new GatewayUnavailableError(`Auth Gateway HTTP ${status}: ${errorText}`, 'upstream')
  }

  if (status === 401 || status === 403) {
    const appCredentialProblem =
      /x-app|\bapp(lication)?[_ -]?(id|secret|credential)|\bapp(lication)? (not|is|disabled|inactive)/i

    if (appCredentialProblem.test(errorText)) {
      throw new GatewayUnavailableError(
        `Auth Gateway ปฏิเสธ app credentials: ${errorText}`,
        'config',
      )
    }
    return { kind: 'rejected' }
  }

  if (status === 400 || status === 422) return { kind: 'rejected' }

  if (status !== 200 || data.success !== true) {
    if (status === 200) return { kind: 'rejected' }
    throw new GatewayUnavailableError(`Auth Gateway HTTP ${status} ที่ไม่คาดคิด`, 'upstream')
  }

  const token = typeof data.token === 'string' ? data.token : ''
  const user = gatewayUserSchema.safeParse(data.user)

  if (!token || !user.success) {
    throw new GatewayUnavailableError('Auth Gateway ตอบกลับไม่มี token หรือข้อมูลผู้ใช้', 'upstream')
  }

  return { kind: 'accepted', token, user: user.data }
}

function gatewayConfig() {
  const config = useRuntimeConfig()
  const baseUrl = String(config.authGatewayUrl ?? '').replace(/\/+$/, '')

  if (!baseUrl || !config.authAppId || !config.authAppSecret) {
    throw new GatewayUnavailableError(
      'ยังไม่ได้ตั้งค่า NUXT_AUTH_GATEWAY_URL / NUXT_AUTH_APP_ID / NUXT_AUTH_APP_SECRET',
      'config',
    )
  }

  const problem = validateGatewayUrl(baseUrl, process.env.NODE_ENV === 'production')
  if (problem) throw new GatewayUnavailableError(problem, 'config')

  return { baseUrl, appId: String(config.authAppId), appSecret: String(config.authAppSecret) }
}

/**
 * Gateway ต้องเป็น https และโดเมน dlt.go.th — รหัสผ่านถูกส่งผ่าน URL นี้
 * ยกเว้น http://localhost ระหว่างพัฒนา (ใช้กับ Gateway จำลองในการทดสอบ)
 */
export function validateGatewayUrl(value: string, production: boolean): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return 'NUXT_AUTH_GATEWAY_URL ไม่ใช่ URL ที่ถูกต้อง'
  }

  const host = url.hostname.toLowerCase()
  const isLocal = host === 'localhost' || host === '127.0.0.1'

  if (!production && isLocal) return null

  if (url.protocol !== 'https:') return 'NUXT_AUTH_GATEWAY_URL ต้องเป็น https'
  if (host !== 'dlt.go.th' && !host.endsWith('.dlt.go.th')) {
    return 'NUXT_AUTH_GATEWAY_URL ต้องเป็นโดเมน dlt.go.th'
  }

  return null
}

async function readJson(res: { json(): Promise<unknown> }): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

/** ยืนยันชื่อผู้ใช้และรหัสผ่านกับ Gateway — retry ไม่เกิน 2 ครั้งเฉพาะ 5xx/เครือข่าย (ห้าม retry 401) */
export async function gatewayLogin(username: string, password: string): Promise<GatewayLoginResult> {
  const { baseUrl, appId, appSecret } = gatewayConfig()

  let lastError: unknown

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await dltFetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'X-App-Id': appId,
          'X-App-Secret': appSecret,
        },
        body: JSON.stringify({ username, password }),
        timeoutMs: 10_000,
      })

      return parseGatewayLogin(res.status, await readJson(res))
    } catch (err) {
      if (err instanceof GatewayUnavailableError && err.kind === 'config') throw err
      lastError = err
    }
  }

  if (lastError instanceof GatewayUnavailableError) throw lastError
  throw new GatewayUnavailableError(
    `ติดต่อ Auth Gateway ไม่ได้: ${networkErrorCode(lastError)}`,
    'upstream',
  )
}

/** เพิกถอน token ที่ Gateway — เรียกทุกครั้งที่ออกจากระบบหรือยกเลิกการยืนยัน MFA (ไม่โยน error) */
export async function gatewayLogout(token: string | undefined | null): Promise<void> {
  if (!token) return

  try {
    const { baseUrl } = gatewayConfig()
    const res = await dltFetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      timeoutMs: 8_000,
    })
    await res.body?.cancel()
  } catch (err) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        event: 'gateway_logout_failure',
        message: networkErrorCode(err),
      }),
    )
  }
}
