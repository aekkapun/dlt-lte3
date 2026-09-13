import { z } from 'zod'
import { ASSIGNABLE_ROLES } from '../rbac'
import { paginationQuerySchema } from './pagination'

/**
 * M-11 — Schema ของตาราง `user` สำหรับหน้าจัดการผู้ใช้
 *
 * ⚠️ ระบบนี้ **ไม่สร้างและไม่ลบบัญชีผู้ใช้เอง** — บัญชีถูกสร้างอัตโนมัติเมื่อเจ้าหน้าที่
 * เข้าสู่ระบบผ่าน SSO ของกรม (`AuthService::upsertFromSso()`) และข้อมูลชื่อ/ตำแหน่ง/สังกัด
 * ถูกเขียนทับจาก SSO ทุกครั้งที่ login
 *
 * หน้าจัดการผู้ใช้จึงแก้ได้เพียง 2 ฟิลด์ที่ SSO ไม่ได้เป็นเจ้าของ:
 *   - `role`   ระดับสิทธิ์ในระบบนี้
 *   - `status` เปิด/ปิดการใช้งานบัญชี
 *
 * (ดูข้อจำกัดสำคัญของ `status` ในหมายเหตุของ endpoint)
 */

export const USER_STATUS = {
  DELETED: 0,
  ACTIVE: 10,
} as const

export const userSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  id_no: z.string().nullable(),
  role: z.number().int(),
  status: z.number().int(),
  title: z.string().nullable(),
  name: z.string().nullable(),
  surname: z.string().nullable(),
  fullName: z.string(),
  positionDesc: z.string().nullable(),
  offLocCode: z.string().nullable(),
  offLocDesc: z.string().nullable(),
  orgFullNameDes: z.string().nullable(),
  created_at: z.number().int().nullable(),
  updated_at: z.number().int().nullable(),
  /** เปิดใช้การยืนยันตัวตนสองขั้นตอนแล้ว */
  mfaEnabled: z.boolean(),
})

/** payload ของการแก้ไข — จำกัดเฉพาะฟิลด์ที่ระบบนี้เป็นเจ้าของ */
export const userUpdateSchema = z.object({
  role: z
    .number({ invalid_type_error: 'ระดับสิทธิ์ไม่ถูกต้อง' })
    .int()
    .refine((value) => (ASSIGNABLE_ROLES as readonly number[]).includes(value), {
      message: 'ระดับสิทธิ์ไม่ถูกต้อง',
    }),
  status: z
    .number({ invalid_type_error: 'สถานะไม่ถูกต้อง' })
    .int()
    .refine((value) => value === USER_STATUS.ACTIVE || value === USER_STATUS.DELETED, {
      message: 'สถานะต้องเป็น 0 (ปิดใช้งาน) หรือ 10 (ใช้งานได้)',
    }),
})

export const userFilterSchema = z.object({
  id: z.string().trim().optional(),
  username: z.string().optional(),
  name: z.string().optional(),
  offLocCode: z.string().optional(),
  role: z.string().trim().optional(),
})

export const userListQuerySchema = paginationQuerySchema.merge(userFilterSchema)

export type UserRecord = z.infer<typeof userSchema>
export type UserUpdateInput = z.infer<typeof userUpdateSchema>
export type UserListQuery = z.infer<typeof userListQuerySchema>
