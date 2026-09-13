<script setup lang="ts">
/**
 * ขั้นที่สองของการเข้าสู่ระบบ — กรอกรหัสจากแอป Authenticator หรือรหัสสำรอง
 */
definePageMeta({ layout: 'blank' })
useHead({ title: 'ยืนยันตัวตนสองขั้นตอน' })

const auth = useAuthStore()
const route = useRoute()
const toast = useNotify()

const busy = ref(false)
const error = ref<string | null>(null)
const codeInput = ref<{ clear: () => void } | null>(null)

function redirectTarget(): string {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
  // รับเฉพาะ path ภายในระบบ ป้องกัน open redirect
  return redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'
}

async function onSubmit(code: string) {
  busy.value = true
  error.value = null

  try {
    const res = await auth.verifyMfa(code)

    if (res.method === 'backup') {
      toast.warning(
        'ใช้รหัสสำรองแล้ว',
        `เหลือรหัสสำรอง ${res.backupCodesRemaining} รหัส — ถ้าใกล้หมด ให้ตั้งค่าใหม่ที่หน้าความปลอดภัยของบัญชี`,
      )
    }

    await navigateTo(redirectTarget())
  } catch (err) {
    const data = (err as { data?: { data?: { restart?: boolean } } }).data

    if (data?.data?.restart || (err as { statusCode?: number }).statusCode === 401) {
      await auth.fetchUser({ force: true })

      if (!auth.pendingMfa) {
        toast.error('ต้องเข้าสู่ระบบใหม่', readApiMessage(err, 'หมดเวลายืนยันตัวตน'))
        await navigateTo('/login')
        return
      }
    }

    error.value = readApiMessage(err, 'รหัสยืนยันไม่ถูกต้อง')
    codeInput.value?.clear()
  } finally {
    busy.value = false
  }
}

async function onCancel() {
  await auth.cancelMfa()
  await navigateTo('/login')
}
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-6 p-4 pb-24">
    <UPageCard variant="subtle" class="w-full max-w-md bg-default/95 shadow-2xl shadow-black/25 ring-white/20 backdrop-blur">
      <div class="flex flex-col items-center gap-3 text-center">
        <div class="rounded-full bg-primary/10 p-3 text-primary">
          <UIcon name="i-lucide-smartphone" class="size-7" />
        </div>
        <div>
          <h1 class="text-xl font-semibold text-highlighted">ยืนยันตัวตนสองขั้นตอน</h1>
          <p class="mt-1 text-sm text-muted">
            เปิดแอป Authenticator แล้วกรอกรหัส 6 หลักของ "DLT แผนที่ ตรอ."
          </p>
        </div>
      </div>

      <MfaCodeInput
        ref="codeInput"
        :busy="busy"
        :error="error"
        allow-backup
        submit-label="เข้าสู่ระบบ"
        @submit="onSubmit"
      />

      <UButton
        label="ยกเลิกและกลับไปหน้าเข้าสู่ระบบ"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        block
        :disabled="busy"
        @click="onCancel"
      />
    </UPageCard>

    <p class="max-w-md text-center text-sm text-white/85">
      ทำโทรศัพท์หายและไม่มีรหัสสำรอง? ติดต่อผู้ดูแลระบบเพื่อรีเซ็ตการยืนยันตัวตนสองขั้นตอน
    </p>
  </div>
</template>
