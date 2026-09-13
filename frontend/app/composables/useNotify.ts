/**
 * แจ้งเตือนแบบ toast — ห่อ `useToast()` ของ Nuxt UI
 *
 * แทน Pinia store `toast` + `AppToast.vue` เดิม (ซึ่งแทน Yii2 session flash + sweetalert2)
 * คง API เดิม `success / error / warning / info (title, message?)` ไว้ หน้าต่าง ๆ จึงเปลี่ยนแค่ชื่อ
 *
 * ต้องเรียกใน `<script setup>` — `useToast()` อาศัย Nuxt context ซึ่งหายไปหลัง `await`
 * ตัวที่คืนไปจับ instance ไว้แล้ว จึงเรียก `.success()` หลัง await ได้ปลอดภัย
 */
export function useNotify() {
  const toast = useToast()

  function push(
    color: 'success' | 'error' | 'warning' | 'info',
    icon: string,
    title: string,
    description?: string,
    duration = 5000,
  ) {
    toast.add({ title, description, color, icon, duration })
  }

  return {
    success: (title: string, message?: string) =>
      push('success', 'i-lucide-circle-check', title, message),
    error: (title: string, message?: string) =>
      push('error', 'i-lucide-circle-x', title, message, 8000),
    warning: (title: string, message?: string) =>
      push('warning', 'i-lucide-triangle-alert', title, message, 7000),
    info: (title: string, message?: string) => push('info', 'i-lucide-info', title, message),
  }
}
