import { describe, expect, it } from 'vitest'
import {
  PERMISSIONS,
  ROLES,
  ROLE_DEFINITIONS,
  can,
  isOfficeScoped,
  permissionsOf,
  roleLabel,
  type Permission,
} from '#shared/rbac'

/**
 * M-11 — ทดสอบ permission matrix
 *
 * ไม่ใช่ parity test เพราะระบบเดิม **ไม่มี RBAC ที่ทำงานจริง**
 * (ตาราง auth_item ของ Yii2 ไม่เคยถูกสร้างในฐานข้อมูล)
 * ทุกเคสที่นี่คือพฤติกรรมใหม่ที่ต้องล็อกไว้ไม่ให้เปลี่ยนโดยไม่ตั้งใจ
 */

/** ตารางสิทธิ์ที่คาดหวังของแต่ละระดับ — เขียนซ้ำโดยไม่พึ่ง GRANTED_BY_ROLE เพื่อให้จับ regression ได้จริง */
const EXPECTED: Array<{ role: number; label: string; allowed: Permission[]; denied: Permission[] }> =
  [
    {
      role: ROLES.GUEST,
      label: 'ผู้ที่ยังไม่เข้าสู่ระบบ',
      allowed: [PERMISSIONS.MAP_VIEW],
      denied: [
        PERMISSIONS.INSPECTION_VIEW,
        PERMISSIONS.LOCATION_VIEW,
        PERMISSIONS.LOCATION_CREATE,
        PERMISSIONS.LOCATION_UPDATE,
        PERMISSIONS.LOCATION_DELETE,
        PERMISSIONS.UPLOAD_CREATE,
        PERMISSIONS.UPLOAD_DELETE,
        PERMISSIONS.MASTER_VIEW,
        PERMISSIONS.MASTER_MANAGE,
        PERMISSIONS.CONFIG_MANAGE,
        PERMISSIONS.USER_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.AUDIT_VIEW,
      ],
    },
    {
      role: ROLES.OFFICER,
      label: 'เจ้าหน้าที่',
      allowed: [
        PERMISSIONS.MAP_VIEW,
        PERMISSIONS.INSPECTION_VIEW,
        PERMISSIONS.LOCATION_VIEW,
        PERMISSIONS.LOCATION_CREATE,
        PERMISSIONS.LOCATION_UPDATE,
        PERMISSIONS.UPLOAD_CREATE,
        PERMISSIONS.UPLOAD_DELETE,
        PERMISSIONS.MASTER_VIEW,
      ],
      denied: [
        // เจ้าหน้าที่ลบ ตรอ. ไม่ได้ เพราะการลบพารูปภาพทั้งหมดไปด้วยและย้อนกลับไม่ได้
        PERMISSIONS.LOCATION_DELETE,
        PERMISSIONS.MASTER_MANAGE,
        PERMISSIONS.CONFIG_MANAGE,
        PERMISSIONS.USER_MANAGE,
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.AUDIT_VIEW,
      ],
    },
    {
      role: ROLES.SUPERVISOR,
      label: 'หัวหน้างาน / ส่วนกลาง',
      allowed: [
        PERMISSIONS.MAP_VIEW,
        PERMISSIONS.INSPECTION_VIEW,
        PERMISSIONS.LOCATION_VIEW,
        PERMISSIONS.LOCATION_CREATE,
        PERMISSIONS.LOCATION_UPDATE,
        PERMISSIONS.LOCATION_DELETE,
        PERMISSIONS.UPLOAD_CREATE,
        PERMISSIONS.UPLOAD_DELETE,
        PERMISSIONS.MASTER_VIEW,
        PERMISSIONS.DASHBOARD_VIEW,
      ],
      denied: [
        // หัวหน้างานยังแตะการตั้งค่าระบบและบัญชีผู้ใช้ไม่ได้
        PERMISSIONS.MASTER_MANAGE,
        PERMISSIONS.CONFIG_MANAGE,
        PERMISSIONS.USER_MANAGE,
        PERMISSIONS.AUDIT_VIEW,
      ],
    },
    {
      role: ROLES.ADMIN,
      label: 'ผู้ดูแลระบบ',
      allowed: Object.values(PERMISSIONS),
      denied: [],
    },
  ]

describe('M-11: permission matrix', () => {
  for (const entry of EXPECTED) {
    describe(`${entry.label} (role = ${entry.role})`, () => {
      for (const permission of entry.allowed) {
        it(`อนุญาต ${permission}`, () => expect(can(entry.role, permission)).toBe(true))
      }
      for (const permission of entry.denied) {
        it(`ปฏิเสธ ${permission}`, () => expect(can(entry.role, permission)).toBe(false))
      }
    })
  }
})

describe('M-11: การสืบทอดสิทธิ์', () => {
  it('ระดับที่สูงกว่ามีสิทธิ์ครอบคลุมระดับที่ต่ำกว่าเสมอ', () => {
    const ordered = [ROLES.GUEST, ROLES.OFFICER, ROLES.SUPERVISOR, ROLES.ADMIN]

    for (let i = 1; i < ordered.length; i++) {
      const lower = new Set(permissionsOf(ordered[i - 1]!))
      const higher = new Set(permissionsOf(ordered[i]!))

      for (const permission of lower) {
        expect(higher.has(permission), `role ${ordered[i]} ต้องมี ${permission} ด้วย`).toBe(true)
      }
    }
  })

  it('ผู้ดูแลระบบมีสิทธิ์ครบทุกตัวที่นิยามไว้', () => {
    expect(new Set(permissionsOf(ROLES.ADMIN))).toEqual(new Set(Object.values(PERMISSIONS)))
  })

  it('ค่า role ที่ไม่รู้จักและต่ำกว่า 0 ได้สิทธิ์เท่าผู้เยี่ยมชม ไม่ใช่ได้ทุกสิทธิ์', () => {
    for (const role of [-1, -999]) {
      expect(permissionsOf(role)).toEqual([])
      expect(can(role, PERMISSIONS.LOCATION_UPDATE)).toBe(false)
    }
  })

  it('role ที่อยู่ระหว่างระดับได้สิทธิ์ของระดับที่ต่ำกว่าที่ใกล้ที่สุด', () => {
    // ค่า 49 ยังไม่ถึงหัวหน้างาน (50) จึงยังลบ ตรอ. ไม่ได้
    expect(can(49, PERMISSIONS.LOCATION_UPDATE)).toBe(true)
    expect(can(49, PERMISSIONS.LOCATION_DELETE)).toBe(false)
    // ค่า 98 ยังไม่ถึงผู้ดูแลระบบ (99) จึงยังจัดการผู้ใช้ไม่ได้
    expect(can(98, PERMISSIONS.DASHBOARD_VIEW)).toBe(true)
    expect(can(98, PERMISSIONS.USER_MANAGE)).toBe(false)
  })

  it('role ที่สูงกว่า 99 ยังได้สิทธิ์ครบ ไม่หลุดเป็นศูนย์', () => {
    expect(can(1000, PERMISSIONS.USER_MANAGE)).toBe(true)
  })
})

describe('M-11: การจำกัดขอบเขตตามสำนักงาน', () => {
  it('เจ้าหน้าที่ถูกจำกัดขอบเขต', () => {
    expect(isOfficeScoped(ROLES.OFFICER)).toBe(true)
  })

  it('หัวหน้างานขึ้นไปเห็นได้ทั้งประเทศ', () => {
    expect(isOfficeScoped(ROLES.SUPERVISOR)).toBe(false)
    expect(isOfficeScoped(ROLES.ADMIN)).toBe(false)
  })

  it('ค่า role เริ่มต้นของคอลัมน์ (10) ถูกจำกัดขอบเขต', () => {
    // ตรวจฐานข้อมูลจริงแล้ว: `user`.`role` มี DEFAULT = 10
    // ผู้ใช้ใหม่จาก SSO จึงเป็นเจ้าหน้าที่ที่เห็นเฉพาะสำนักงานตนเองโดยอัตโนมัติ
    expect(isOfficeScoped(10)).toBe(true)
    expect(ROLES.OFFICER).toBe(10)
  })
})

describe('M-11: ป้ายชื่อระดับสิทธิ์', () => {
  it('คืนชื่อที่ถูกต้องของแต่ละระดับ', () => {
    expect(roleLabel(ROLES.OFFICER)).toBe('เจ้าหน้าที่')
    expect(roleLabel(ROLES.SUPERVISOR)).toBe('หัวหน้างาน / ส่วนกลาง')
    expect(roleLabel(ROLES.ADMIN)).toBe('ผู้ดูแลระบบ')
  })

  it('ค่าที่ต่ำกว่าเจ้าหน้าที่ไม่ถูกจัดเป็นระดับใด', () => {
    expect(roleLabel(0)).toBe('ไม่ระบุสิทธิ์')
  })

  it('ทุก role ที่กำหนดให้ผู้ใช้ได้ มีคำอธิบายครบ', () => {
    for (const definition of ROLE_DEFINITIONS) {
      expect(definition.label.length).toBeGreaterThan(0)
      expect(definition.description.length).toBeGreaterThan(0)
    }
  })
})
