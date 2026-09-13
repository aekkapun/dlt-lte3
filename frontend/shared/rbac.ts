/**
 * M-11 — RBAC ของระบบ DLT_INSPECTION_LOCATOR
 *
 * ═══ ทำไมออกแบบแบบนี้ ═══
 *
 * ตรวจฐานข้อมูลจริง (`vehicle_inspection_map` บน localhost) แล้วพบว่า:
 *   - ตาราง `auth_item`, `auth_item_child`, `auth_assignment`, `auth_rule` ของ Yii2 RBAC
 *     **ไม่มีอยู่จริง** ทั้งที่ `config/web.php` ตั้ง `DbManager` ไว้
 *     → ไม่มี permission matrix เดิมให้ย้าย ต้องออกแบบใหม่ทั้งหมด
 *   - `user.role` เป็น `smallint` ที่มี **DEFAULT = 10**
 *     → ผู้ใช้ใหม่ที่มาจาก SSO จะได้สิทธิ์ระดับเจ้าหน้าที่โดยอัตโนมัติ
 *     (`AuthService` ไม่เคย set ค่า `role` เลย จึงพึ่ง default ของคอลัมน์นี้)
 *   - ผู้ใช้ทั้ง 3 คนในระบบมี `role = 99` และ `offLocCode = '00100'` เหมือนกันหมด
 *
 * จึงเลือก **เก็บสิทธิ์ไว้ในคอลัมน์ `user.role` เดิม** แล้วนิยาม permission matrix ไว้ในโค้ด
 * แทนการสร้างตาราง RBAC ใหม่ เหตุผล:
 *   1. เข้ากับ SSO ที่มีอยู่ — ผู้ใช้ใหม่ได้สิทธิ์เริ่มต้นทันทีโดยไม่ต้อง seed ตารางใด
 *   2. ตรวจสิทธิ์ได้จาก JWT โดยไม่ต้อง query ฐานข้อมูลทุก request
 *   3. matrix อยู่ในไฟล์เดียว ทดสอบได้ และ review ได้ในรูปแบบ diff
 *
 * ไฟล์นี้ใช้ร่วมกันทั้ง client (`app/middleware`) และ server (`server/utils/auth.ts`)
 * แต่ **การบังคับใช้จริงอยู่ฝั่ง server เท่านั้น** (กฎข้อ 8)
 */

/** ระดับสิทธิ์ — ค่าตรงกับคอลัมน์ `user.role` (smallint) */
export const ROLES = {
  /** ผู้ใช้ทั่วไปที่ยังไม่เข้าสู่ระบบ — ไม่ได้เก็บใน user.role */
  GUEST: 0,
  /** เจ้าหน้าที่สำนักงานขนส่ง — ดูแลข้อมูล ตรอ. เฉพาะพื้นที่ที่สำนักงานตนรับผิดชอบ */
  OFFICER: 10,
  /** หัวหน้างาน / ส่วนกลาง — ดูแลข้อมูล ตรอ. ได้ทุกพื้นที่ */
  SUPERVISOR: 50,
  /** ผู้ดูแลระบบ — จัดการผู้ใช้และการตั้งค่าระบบได้ */
  ADMIN: 99,
} as const

export type RoleValue = (typeof ROLES)[keyof typeof ROLES]

export interface RoleDefinition {
  value: RoleValue
  key: string
  label: string
  description: string
}

/** รายละเอียดของแต่ละ role สำหรับแสดงในหน้าจัดการผู้ใช้ */
export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    value: ROLES.OFFICER,
    key: 'officer',
    label: 'เจ้าหน้าที่',
    description: 'บันทึกและแก้ไขข้อมูล ตรอ. เฉพาะพื้นที่ที่สำนักงานของตนรับผิดชอบ',
  },
  {
    value: ROLES.SUPERVISOR,
    key: 'supervisor',
    label: 'หัวหน้างาน / ส่วนกลาง',
    description: 'บันทึก แก้ไข และลบข้อมูล ตรอ. ได้ทุกพื้นที่ทั่วประเทศ',
  },
  {
    value: ROLES.ADMIN,
    key: 'admin',
    label: 'ผู้ดูแลระบบ',
    description: 'สิทธิ์ทั้งหมด รวมถึงจัดการผู้ใช้ ตั้งค่าระบบ และดูบันทึกการใช้งาน',
  },
]

/**
 * รายการสิทธิ์ทั้งหมดในระบบ
 *
 * ตั้งชื่อแบบ `<ทรัพยากร>:<การกระทำ>` เพื่อให้ค้นหาจากโค้ดได้ง่าย
 */
export const PERMISSIONS = {
  /** ดูแผนที่สาธารณะ */
  MAP_VIEW: 'map:view',
  /** ดูรายการ ตรอ. ที่นำเข้าจากระบบกลาง */
  INSPECTION_VIEW: 'inspection:view',
  /** ดูข้อมูล ตรอ. ที่เจ้าหน้าที่ดูแล */
  LOCATION_VIEW: 'location:view',
  /** สร้างข้อมูล ตรอ. */
  LOCATION_CREATE: 'location:create',
  /** แก้ไขข้อมูล ตรอ. */
  LOCATION_UPDATE: 'location:update',
  /** ลบข้อมูล ตรอ. พร้อมรูปภาพทั้งหมด */
  LOCATION_DELETE: 'location:delete',
  /** อัปโหลดรูปภาพ */
  UPLOAD_CREATE: 'upload:create',
  /** ลบรูปภาพ */
  UPLOAD_DELETE: 'upload:delete',
  /** ดูข้อมูลตั้งต้น (ประเภทรถ / วัน-เวลาทำการ) */
  MASTER_VIEW: 'master:view',
  /** แก้ไขข้อมูลตั้งต้น */
  MASTER_MANAGE: 'master:manage',
  /** ดูและแก้ไขการตั้งค่าระบบ */
  CONFIG_MANAGE: 'config:manage',
  /** จัดการบัญชีผู้ใช้และกำหนดสิทธิ์ */
  USER_MANAGE: 'user:manage',
  /** ดูแดชบอร์ดสรุป */
  DASHBOARD_VIEW: 'dashboard:view',
  /** ดูบันทึกการใช้งาน (audit log) */
  AUDIT_VIEW: 'audit:view',
} as const

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/**
 * ═══ Permission Matrix ═══
 *
 * สิทธิ์ของ role หนึ่ง = สิทธิ์ของตนเอง + สิทธิ์ของ role ที่ต่ำกว่าทั้งหมด
 * (สืบทอดตามลำดับ GUEST → OFFICER → SUPERVISOR → ADMIN)
 *
 * ตารางนี้จึงระบุเฉพาะสิทธิ์ที่ **เพิ่มขึ้น** ในแต่ละระดับ
 */
const GRANTED_BY_ROLE: Array<{ role: RoleValue; grants: Permission[] }> = [
  {
    role: ROLES.GUEST,
    grants: [PERMISSIONS.MAP_VIEW],
  },
  {
    role: ROLES.OFFICER,
    grants: [
      PERMISSIONS.INSPECTION_VIEW,
      PERMISSIONS.LOCATION_VIEW,
      PERMISSIONS.LOCATION_CREATE,
      PERMISSIONS.LOCATION_UPDATE,
      PERMISSIONS.UPLOAD_CREATE,
      PERMISSIONS.UPLOAD_DELETE,
      PERMISSIONS.MASTER_VIEW,
    ],
  },
  {
    role: ROLES.SUPERVISOR,
    grants: [PERMISSIONS.LOCATION_DELETE, PERMISSIONS.DASHBOARD_VIEW],
  },
  {
    role: ROLES.ADMIN,
    grants: [
      PERMISSIONS.MASTER_MANAGE,
      PERMISSIONS.CONFIG_MANAGE,
      PERMISSIONS.USER_MANAGE,
      PERMISSIONS.AUDIT_VIEW,
    ],
  },
]

/** สิทธิ์สะสมของแต่ละระดับ คำนวณครั้งเดียวตอนโหลดโมดูล */
const PERMISSIONS_BY_ROLE: ReadonlyArray<{ role: RoleValue; permissions: ReadonlySet<Permission> }> =
  (() => {
    const accumulated = new Set<Permission>()

    return GRANTED_BY_ROLE.map(({ role, grants }) => {
      for (const permission of grants) accumulated.add(permission)
      return { role, permissions: new Set(accumulated) }
    })
  })()

/**
 * ตรวจว่าระดับสิทธิ์นี้ทำสิ่งนั้นได้หรือไม่
 *
 * @param role ค่าจาก `user.role` — ผู้ที่ยังไม่เข้าสู่ระบบให้ส่ง `ROLES.GUEST`
 */
export function can(role: number, permission: Permission): boolean {
  let allowed: ReadonlySet<Permission> | null = null

  for (const entry of PERMISSIONS_BY_ROLE) {
    if (role >= entry.role) allowed = entry.permissions
  }

  return allowed?.has(permission) ?? false
}

/** สิทธิ์ทั้งหมดที่ระดับนี้มี — ใช้ส่งให้ client เพื่อซ่อน/แสดงเมนู */
export function permissionsOf(role: number): Permission[] {
  let allowed: ReadonlySet<Permission> | null = null

  for (const entry of PERMISSIONS_BY_ROLE) {
    if (role >= entry.role) allowed = entry.permissions
  }

  return allowed ? [...allowed] : []
}

/**
 * ระดับนี้ถูกจำกัดให้เห็นเฉพาะพื้นที่ของสำนักงานตนเองหรือไม่
 *
 * เจ้าหน้าที่ (10) ถูกจำกัด — หัวหน้างาน (50) ขึ้นไปเห็นทั้งประเทศ
 *
 * การจับคู่ใช้เส้นทาง `inspection_location.loc_code`
 *   → `tabt_location.LOC_CODE`
 *   → `tabt_location.RESP_OFF_LOC_CODE`  (สำนักงานขนส่งที่รับผิดชอบตำบลนั้น)
 *   → เทียบกับ `user.offLocCode`
 *
 * ตรวจกับข้อมูลจริงแล้ว: 5,584 จาก 5,598 แถว (99.75%) มีสำนักงานรับผิดชอบที่ระบุได้
 * ครอบคลุม 184 สำนักงานทั่วประเทศ
 * (คอลัมน์ `inspection_location.province_ab` ใช้ไม่ได้ เพราะเป็น NULL ทั้ง 5,598 แถว)
 */
export function isOfficeScoped(role: number): boolean {
  return role < ROLES.SUPERVISOR
}

/** ชื่อ role ที่แสดงต่อผู้ใช้ */
export function roleLabel(role: number): string {
  const match = [...ROLE_DEFINITIONS].reverse().find((definition) => role >= definition.value)
  return match?.label ?? 'ไม่ระบุสิทธิ์'
}

/** ค่า role ที่กำหนดให้ผู้ใช้ได้ (ไม่รวม GUEST ซึ่งไม่เคยถูกเก็บลงฐานข้อมูล) */
export const ASSIGNABLE_ROLES: RoleValue[] = ROLE_DEFINITIONS.map((definition) => definition.value)
