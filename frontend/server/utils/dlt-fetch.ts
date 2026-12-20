import tls from 'node:tls'
import { Agent, fetch as undiciFetch, type RequestInit, type Response } from 'undici'

/**
 * HTTP client สำหรับบริการของกรม (`*.dlt.go.th`) — ใช้ร่วมกันระหว่าง SSO และ GIS Center
 *
 * ปัญหา: เซิร์ฟเวอร์ `*.dlt.go.th` ไม่ส่ง intermediate certificate
 * "GlobalSign RSA OV SSL CA 2018" มาใน TLS handshake
 * PHP/curl ยังผ่านเพราะใช้ CA store ของระบบ แต่ Node ตรวจ chain ไม่ผ่าน
 * (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`) — ตรวจแล้วเกิดทั้ง tpms.dlt.go.th และ giscenter-api.dlt.go.th
 *
 * ทางแก้: แนบ intermediate (เป็นใบรับรองสาธารณะ ไม่ใช่ความลับ) ไว้ที่ `server/assets/certs`
 * แล้วสร้าง undici Agent ที่ใช้ root ของ Node + intermediate นี้
 * **ไม่ปิดการตรวจ certificate** และไม่ต้องพึ่ง `NODE_OPTIONS=--use-system-ca`
 *
 * ต้องใช้ `fetch` ของ undici คู่กับ Agent ของ undici เท่านั้น
 * (global fetch + Agent จากแพ็กเกจอื่น → `UND_ERR_INVALID_ARG`)
 */

const INTERMEDIATE_CERTS = [
  'certs/globalsign-gcc-r46-ov-tls-ca-2025.pem',
  'certs/globalsign-rsa-ov-ssl-ca-2018.pem',
]

let agentPromise: Promise<Agent> | null = null

function getAgent(): Promise<Agent> {
  agentPromise ??= (async () => {
    const storage = useStorage('assets:server')
    const ca = [...tls.rootCertificates]
    let loaded = 0

    for (const cert of INTERMEDIATE_CERTS) {
      const raw = await storage.getItemRaw(cert).catch(() => null)

      const pem = Buffer.isBuffer(raw)
        ? raw.toString('utf8')
        : raw instanceof Uint8Array
          ? Buffer.from(raw).toString('utf8')
          : typeof raw === 'string'
            ? raw
            : null

      if (pem?.includes('BEGIN CERTIFICATE')) {
        ca.push(pem)
        loaded++
      }
    }

    if (loaded === 0) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          ts: new Date().toISOString(),
          event: 'dlt_fetch_intermediate_missing',
          message: `ไม่พบ intermediate certificate — การเชื่อมต่อ *.dlt.go.th อาจล้มเหลว`,
        }),
      )
    }

    return new Agent({ connect: { ca }, connectTimeout: 10_000 })
  })()

  return agentPromise
}

export interface DltFetchOptions extends Omit<RequestInit, 'dispatcher' | 'signal'> {
  query?: Record<string, string>
  timeoutMs?: number
}

export async function dltFetch(url: string, options: DltFetchOptions = {}): Promise<Response> {
  const { query, timeoutMs = 15_000, ...init } = options
  const target = new URL(url)

  for (const [key, value] of Object.entries(query ?? {})) {
    target.searchParams.set(key, value)
  }

  return undiciFetch(target, {
    ...init,
    dispatcher: await getAgent(),
    signal: AbortSignal.timeout(timeoutMs),
  })
}

/** รหัสข้อผิดพลาดของเครือข่ายที่อ่านได้ — ใช้ใน log เท่านั้น ห้ามส่งให้ผู้ใช้ */
export function networkErrorCode(err: unknown): string {
  const e = err as { cause?: { code?: string }; name?: string; message?: string }
  if (e?.cause?.code) return e.cause.code
  if (e?.name === 'TimeoutError') return 'TIMEOUT'
  return e?.message ?? String(err)
}
