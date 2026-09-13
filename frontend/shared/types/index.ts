import { ROLES } from '../rbac'

/**
 * ประเภทข้อมูลที่ใช้ร่วมกันระหว่าง client และ server
 * (shared/types/ ถูก auto-import โดย Nuxt 4 ทั้งฝั่ง app/ และ server/)
 */

/**
 * ค่าระดับสิทธิ์ — ตรงกับคอลัมน์ `user.role`
 *
 * นิยามจริงอยู่ใน `shared/rbac.ts` พร้อม permission matrix
 * ที่นี่คงชื่อเดิม `ROLE` ไว้เพื่อไม่ให้ต้องแก้ทุกจุดที่อ้างถึง
 */
export const ROLE = {
  GUEST: ROLES.GUEST,
  USER: ROLES.OFFICER,
  OFFICER: ROLES.OFFICER,
  SUPERVISOR: ROLES.SUPERVISOR,
  ADMIN: ROLES.ADMIN,
} as const

export type RoleValue = (typeof ROLE)[keyof typeof ROLE]

/** ผู้ใช้ที่เข้าสู่ระบบแล้ว — โหลดจากตาราง `user` ทุกคำขอ (server/utils/auth.ts) */
export interface AuthUser {
  id: number
  username: string
  role: number
  fullName: string
  /** รหัสสำนักงานขนส่งต้นสังกัด — ใช้จำกัดขอบเขตข้อมูลของเจ้าหน้าที่ */
  offLocCode: string | null
  offLocDesc: string | null
}

/** ชนิดของ master code ที่รองรับ — ใช้เลือก table ใน service */
export type MasterCodeResource = 'type_check' | 'open_time'

/** action ที่บันทึกลง audit trail (PDPA — กฎข้อ 9) */
export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'bulk_delete'
  | 'mfa_enable'
  | 'mfa_disable'
  | 'mfa_reset'
