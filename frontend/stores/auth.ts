import { defineStore } from 'pinia'
import { ROLES, isOfficeScoped, type Permission } from '#shared/rbac'
import type { AuthUser } from '#shared/types'

/**
 * สถานะผู้ใช้ฝั่ง client
 *
 * เก็บเฉพาะข้อมูลแสดงผล — **token อยู่ใน httpOnly cookie เท่านั้น**
 * JavaScript อ่านไม่ได้และไม่ควรอ่าน (กฎข้อ 3)
 *
 * store นี้ใช้ตัดสินใจเรื่อง UI เท่านั้น ไม่ใช่ security boundary
 * การตรวจสิทธิ์จริงอยู่ที่ `server/utils/auth.ts` ทุก endpoint
 */

interface MeResponse {
  user: AuthUser | null
  role: number
  roleLabel: string
  permissions: Permission[]
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const permissions = ref<Permission[]>([])
  const roleLabel = ref('ผู้เยี่ยมชม')
  const loaded = ref(false)

  const isLoggedIn = computed(() => user.value !== null)
  const role = computed(() => user.value?.role ?? ROLES.GUEST)

  /** ผู้ใช้เห็นข้อมูลเฉพาะสำนักงานตนเองหรือไม่ — ใช้แสดงข้อความกำกับในหน้ารายการ */
  const officeScoped = computed(() => isLoggedIn.value && isOfficeScoped(role.value))

  /** ตรวจสิทธิ์เพื่อซ่อน/แสดงองค์ประกอบใน UI */
  function can(permission: Permission): boolean {
    return permissions.value.includes(permission)
  }

  function applyMe(res: MeResponse) {
    user.value = res.user
    permissions.value = res.permissions
    roleLabel.value = res.roleLabel
  }

  /**
   * ดึงข้อมูลผู้ใช้จาก cookie — เรียกครั้งเดียวต่อ session ของหน้า
   *
   * ⚠️ ตอน SSR ต้องส่ง header `cookie` ของ request ที่เข้ามาต่อไปให้ `/api/auth/me` ด้วย
   * `$fetch` ไม่แนบ cookie ให้อัตโนมัติเหมือน `useFetch` — ถ้าไม่ส่ง ฝั่ง server
   * จะเห็นผู้ใช้เป็น guest เสมอ แล้ว middleware จะเด้งไปหน้า login ทุกครั้งที่โหลดหน้าเต็ม
   * ทั้งที่ผู้ใช้ login อยู่จริง
   *
   * ผู้เรียกเป็นคนส่ง `headers` เข้ามา (ไม่เรียก `useRequestHeaders()` ที่นี่)
   * เพราะ action ของ store ไม่ได้อยู่ใน Nuxt context เสมอไป — middleware ซึ่งอยู่ใน
   * context ที่ถูกต้องเป็นคนอ่าน header แล้วส่งต่อมา
   */
  async function fetchUser(options: { force?: boolean; headers?: HeadersInit } = {}): Promise<void> {
    if (loaded.value && !options.force) return
    try {
      applyMe(await $fetch<MeResponse>('/api/auth/me', { headers: options.headers }))
    } catch {
      user.value = null
      permissions.value = []
      roleLabel.value = 'ผู้เยี่ยมชม'
    } finally {
      loaded.value = true
    }
  }

  async function login(username: string, password: string): Promise<void> {
    await $fetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    })
    // ดึง permission ที่คำนวณจาก role จริงหลัง login สำเร็จ (ฝั่ง client เบราว์เซอร์ส่ง cookie เอง)
    await fetchUser({ force: true })
  }

  async function logout(): Promise<void> {
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      user.value = null
      permissions.value = []
      roleLabel.value = 'ผู้เยี่ยมชม'
      loaded.value = true
    }
  }

  return {
    user,
    permissions,
    roleLabel,
    loaded,
    isLoggedIn,
    role,
    officeScoped,
    can,
    fetchUser,
    login,
    logout,
  }
})
