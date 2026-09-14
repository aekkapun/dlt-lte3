import type { H3Event } from 'h3'

/**
 * session ฝั่ง server — cookie ที่ **เข้ารหัสและเซ็น** ด้วย `NUXT_AUTH_SECRET` (h3 `useSession`, iron)
 *
 * เก็บ token ของ Auth MDM Gateway ไว้ที่นี่เพื่อเพิกถอนตอนออกจากระบบ
 * เบราว์เซอร์อ่านเนื้อหาไม่ได้ (httpOnly + เข้ารหัส) และแก้ไขไม่ได้ (เซ็น)
 *
 * สถานะมี 2 แบบที่แยกกันเด็ดขาด:
 *  - `pending` — ผ่านรหัสผ่านแล้ว แต่ยังไม่ผ่าน MFA → **ยังไม่ถือว่าเข้าสู่ระบบ**
 *  - `uid`     — เข้าสู่ระบบสมบูรณ์
 */

/** อายุ session สูงสุด — 8 ชั่วโมงเท่ากับหนึ่งวันทำการ (นับจากเวลาเข้าสู่ระบบ ไม่ต่ออายุอัตโนมัติ) */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60

/** เวลาที่ให้ยืนยัน MFA หลังผ่านรหัสผ่าน */
export const PENDING_MFA_TTL_MS = 5 * 60 * 1000

/** จำนวนครั้งที่กรอกรหัส MFA ผิดได้ก่อนต้องเริ่มเข้าสู่ระบบใหม่ */
export const PENDING_MFA_MAX_ATTEMPTS = 5

export interface PendingMfa {
  uid: number
  gatewayToken: string
  /** true = ต้องตั้งค่า MFA ครั้งแรก · false = ยืนยันรหัส */
  setup: boolean
  at: number
  attempts: number
}

export interface AppSessionData {
  uid?: number
  loginAt?: number
  gatewayToken?: string
  /** true เมื่อผ่าน MFA ในการเข้าสู่ระบบครั้งนี้ */
  mfaVerified?: boolean
  pending?: PendingMfa
}

export function useAppSession(event: H3Event) {
  const config = useRuntimeConfig()

  if (!config.authSecret || String(config.authSecret).length < 32) {
    throw new Error('NUXT_AUTH_SECRET ต้องถูกกำหนดและยาวอย่างน้อย 32 ตัวอักษร')
  }

  return useSession<AppSessionData>(event, {
    name: config.authCookieName,
    password: String(config.authSecret),
    maxAge: SESSION_MAX_AGE_SECONDS,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      // จำกัดไว้ใต้ base path (เช่น /qtb-map) ไม่ส่งไปให้แอปอื่นบนโดเมนเดียวกัน
      path: appCookiePath(),
    },
  })
}

/** pending MFA ที่ยังใช้ได้ — หมดเวลาหรือผิดเกินกำหนดคืน null */
export function activePending(data: AppSessionData, nowMs = Date.now()): PendingMfa | null {
  const pending = data.pending
  if (!pending) return null
  if (nowMs - pending.at > PENDING_MFA_TTL_MS) return null
  if (pending.attempts >= PENDING_MFA_MAX_ATTEMPTS) return null
  return pending
}

/** session ที่เข้าสู่ระบบแล้วและยังไม่หมดอายุ */
export function activeLogin(data: AppSessionData, nowMs = Date.now()): number | null {
  if (typeof data.uid !== 'number' || typeof data.loginAt !== 'number') return null
  if (nowMs - data.loginAt > SESSION_MAX_AGE_SECONDS * 1000) return null
  return data.uid
}

/** เปลี่ยนจาก pending เป็นเข้าสู่ระบบสมบูรณ์ — ล้างข้อมูลเดิมก่อนเสมอ */
export async function promoteSession(
  event: H3Event,
  input: { uid: number; gatewayToken: string; mfaVerified: boolean },
): Promise<void> {
  const session = await useAppSession(event)
  await session.clear()
  const fresh = await useAppSession(event)
  await fresh.update({
    uid: input.uid,
    gatewayToken: input.gatewayToken,
    loginAt: Date.now(),
    mfaVerified: input.mfaVerified,
  })
}

/** ต้องอยู่ในขั้นยืนยัน MFA — ไม่งั้นโยน 401 (และเพิกถอน token ที่หมดเวลา) */
export async function requirePending(event: H3Event): Promise<PendingMfa> {
  const session = await useAppSession(event)
  const pending = activePending(session.data)

  if (!pending) {
    if (session.data.pending) {
      await gatewayLogout(session.data.pending.gatewayToken)
      await session.clear()
    }

    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'หมดเวลายืนยันตัวตน กรุณาเข้าสู่ระบบใหม่',
    })
  }

  return pending
}
