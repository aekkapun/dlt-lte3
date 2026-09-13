import type { NavigationMenuItem } from '@nuxt/ui'
import { PERMISSIONS } from '#shared/rbac'

/**
 * เมนูของระบบ — สร้างจาก permission ชุดเดียวกับที่ server ใช้ (ไม่มี matrix สองชุด)
 *
 * ใช้ร่วมกันระหว่างแถบข้าง, กล่องค้นหา (Ctrl+K) และการ์ดเมนูในหน้าหลัก
 * การซ่อนเมนูเป็นเรื่อง UX เท่านั้น — สิทธิ์จริงตรวจที่ server ทุก endpoint
 */

export interface AppNavLink {
  label: string
  to: string
  icon: string
  description: string
}

export interface AppNavSection {
  id: string
  label: string
  links: AppNavLink[]
}

export function useAppNavigation() {
  const auth = useAuthStore()

  const sections = computed<AppNavSection[]>(() => {
    const main: AppNavLink[] = []

    if (auth.isLoggedIn) {
      main.push({
        label: 'หน้าหลัก',
        to: '/',
        icon: 'i-lucide-layout-dashboard',
        description: 'ภาพรวมข้อมูลสถานตรวจสภาพรถ',
      })
    }

    main.push({
      label: 'แผนที่ ตรอ.',
      to: '/map',
      icon: 'i-lucide-map',
      description: 'ค้นหาสถานตรวจสภาพรถบนแผนที่ DLT GIS Center',
    })

    if (auth.can(PERMISSIONS.INSPECTION_VIEW)) {
      main.push({
        label: 'รายการ ตรอ.',
        to: '/inspections',
        icon: 'i-lucide-list',
        description: 'ค้นหาและเรียงลำดับข้อมูล ตรอ. ทั้งหมด',
      })
    }

    if (auth.can(PERMISSIONS.LOCATION_VIEW)) {
      main.push({
        label: 'จัดการข้อมูล ตรอ.',
        to: '/locations',
        icon: 'i-lucide-building-2',
        description: auth.officeScoped
          ? 'บันทึกและแก้ไขข้อมูล ตรอ. ในพื้นที่ที่สำนักงานของคุณรับผิดชอบ'
          : 'บันทึกและแก้ไขข้อมูล ตรอ. ได้ทุกพื้นที่',
      })
    }

    const master: AppNavLink[] = []

    if (auth.can(PERMISSIONS.MASTER_MANAGE)) {
      master.push(
        {
          label: 'ประเภทรถที่รับตรวจ',
          to: '/master/type-check',
          icon: 'i-lucide-car-front',
          description: 'จัดการรายการประเภทและขนาดน้ำหนักรถ',
        },
        {
          label: 'วัน-เวลาทำการ',
          to: '/master/open-time',
          icon: 'i-lucide-clock',
          description: 'จัดการตัวเลือกวัน-เวลาทำการของ ตรอ.',
        },
      )
    }

    const admin: AppNavLink[] = []

    if (auth.can(PERMISSIONS.USER_MANAGE)) {
      admin.push({
        label: 'ผู้ใช้และสิทธิ์',
        to: '/master/users',
        icon: 'i-lucide-users',
        description: 'กำหนดระดับสิทธิ์และสถานะของเจ้าหน้าที่',
      })
    }

    if (auth.can(PERMISSIONS.CONFIG_MANAGE)) {
      admin.push({
        label: 'ตั้งค่าระบบ',
        to: '/master/config',
        icon: 'i-lucide-settings',
        description: 'ค่าตั้งของระบบ รวมถึงการเชื่อมต่อ SSO',
      })
    }

    return [
      { id: 'main', label: 'เมนูหลัก', links: main },
      { id: 'master', label: 'ข้อมูลหลัก', links: master },
      { id: 'admin', label: 'ผู้ดูแลระบบ', links: admin },
    ].filter((section) => section.links.length > 0)
  })

  /** เมนูแถบข้าง — ข้อมูลหลักและผู้ดูแลระบบเป็นกลุ่มย่อยที่พับได้ */
  function sidebarItems(onSelect: () => void): NavigationMenuItem[] {
    return sections.value.flatMap((section): NavigationMenuItem[] => {
      const links: NavigationMenuItem[] = section.links.map((link) => ({
        label: link.label,
        to: link.to,
        icon: link.icon,
        exact: link.to === '/',
        onSelect,
      }))

      if (section.id === 'main') return links

      return [
        {
          label: section.label,
          icon: section.id === 'master' ? 'i-lucide-database' : 'i-lucide-shield-check',
          type: 'trigger',
          defaultOpen: true,
          children: links,
        },
      ]
    })
  }

  return { sections, sidebarItems }
}
