import { z } from 'zod'

/** รหัสจากแอป Authenticator (6 หลัก) หรือรหัสสำรอง (`xxxxx-xxxxx`) */
export const mfaCodeSchema = z.object({
  code: z
    .string({ required_error: 'กรุณากรอกรหัสยืนยัน' })
    .trim()
    .min(6, 'กรุณากรอกรหัสยืนยันให้ครบ')
    .max(20, 'รหัสยืนยันไม่ถูกต้อง'),
})

export type MfaCodeInput = z.infer<typeof mfaCodeSchema>

/** สถานะ MFA ของผู้ใช้ที่ส่งให้ client */
export interface MfaStatus {
  /** ระบบเปิดใช้ MFA หรือไม่ */
  available: boolean
  /** ผู้ใช้เปิดใช้งานแล้ว */
  enabled: boolean
  /** ระดับสิทธิ์ของผู้ใช้บังคับให้ใช้ MFA (ปิดเองไม่ได้) */
  required: boolean
  enabledAt: string | null
  backupCodesRemaining: number
}

export interface PendingMfaState {
  /** true = ต้องตั้งค่า MFA ครั้งแรก · false = กรอกรหัสยืนยัน */
  setup: boolean
  /** เวลาที่เหลือ (มิลลิวินาที) */
  expiresInMs: number
}

export interface MfaSetupResponse {
  qrDataUrl: string
  manualKey: string
  accountName: string
  issuer: string
}
