/**
 * กันข้อมูลหาย — เตือนก่อนออกจากหน้าเมื่อยังมีการแก้ไขที่ไม่ได้บันทึก
 * ครอบคลุมทั้งการเปลี่ยนหน้าในแอป และการปิด/รีเฟรชแท็บ
 *
 * ใช้ `router.beforeEach` แทน `onBeforeRouteLeave` เพราะทดสอบแล้วว่า leave guard
 * ไม่ถูกเรียกในหน้าที่ใช้ composable นี้ภายใต้ `<NuxtPage>`
 */
export function useUnsavedGuard(isDirty: () => boolean) {
  const router = useRouter()
  const bypass = ref(false)

  let removeGuard: (() => void) | undefined

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (bypass.value || !isDirty()) return
    event.preventDefault()
    event.returnValue = ''
  }

  onMounted(() => {
    const pagePath = router.currentRoute.value.path

    removeGuard = router.beforeEach((to, from) => {
      // สนใจเฉพาะการออกจากหน้านี้ — ไม่รวมการเปลี่ยน query/hash ในหน้าเดิม
      if (from.path !== pagePath || to.path === pagePath) return true
      if (bypass.value || !isDirty()) return true
      return window.confirm('มีการแก้ไขที่ยังไม่บันทึก ต้องการออกจากหน้านี้หรือไม่?')
    })

    window.addEventListener('beforeunload', onBeforeUnload)
  })

  onBeforeUnmount(() => {
    removeGuard?.()
    window.removeEventListener('beforeunload', onBeforeUnload)
  })

  /** เรียกก่อนเปลี่ยนหน้าหลังบันทึกสำเร็จ */
  function allowLeave() {
    bypass.value = true
  }

  return { allowLeave }
}
