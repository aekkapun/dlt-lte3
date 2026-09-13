import { z } from 'zod'

/**
 * แปลงจาก Yii2 `models/LoginForm.php:26-36`
 *   [['username', 'password'], 'required'],
 *   ['rememberMe', 'boolean'],
 */
export const loginSchema = z.object({
  // required_error — ฟอร์มเริ่มต้นด้วยค่า undefined ถ้าไม่ระบุ zod จะตอบข้อความภาษาอังกฤษ "Required"
  username: z
    .string({ required_error: 'กรุณากรอกชื่อผู้ใช้งาน' })
    .trim()
    .min(1, 'กรุณากรอกชื่อผู้ใช้งาน')
    .max(255),
  password: z.string({ required_error: 'กรุณากรอกรหัสผ่าน' }).min(1, 'กรุณากรอกรหัสผ่าน').max(255),
})

export type LoginInput = z.infer<typeof loginSchema>

/** รูปแบบข้อมูลผู้ใช้ที่ส่งกลับให้ client (ไม่มี password_hash / token) */
export const authUserSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  role: z.number().int(),
  fullName: z.string(),
  offLocCode: z.string().nullable(),
  offLocDesc: z.string().nullable(),
})
