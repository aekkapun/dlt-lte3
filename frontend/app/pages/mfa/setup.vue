<script setup lang="ts">
/**
 * ตั้งค่าการยืนยันตัวตนสองขั้นตอนครั้งแรก — บังคับสำหรับระดับสิทธิ์ที่กำหนด (ค่าเริ่มต้น: ผู้ดูแลระบบ)
 * ยังไม่ถือว่าเข้าสู่ระบบจนกว่าจะยืนยันรหัสแรกสำเร็จ
 */
definePageMeta({ layout: 'blank' })
useHead({ title: 'ตั้งค่าการยืนยันตัวตนสองขั้นตอน' })

const auth = useAuthStore()
const route = useRoute()

async function onDone() {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
  await navigateTo(redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/')
}

async function onCancel() {
  await auth.cancelMfa()
  await navigateTo('/login')
}
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-6 p-4 pb-24">
    <UPageCard variant="subtle" class="w-full max-w-lg bg-default/95 shadow-2xl shadow-black/25 ring-white/20 backdrop-blur">
      <div class="flex flex-col items-center gap-3 text-center">
        <div class="rounded-full bg-primary/10 p-3 text-primary">
          <UIcon name="i-lucide-shield-plus" class="size-7" />
        </div>
        <div>
          <h1 class="text-xl font-semibold text-highlighted">ตั้งค่าการยืนยันตัวตนสองขั้นตอน</h1>
          <p class="mt-1 text-sm text-muted">
            ระดับสิทธิ์ของบัญชีนี้ต้องใช้รหัสจากโทรศัพท์ทุกครั้งที่เข้าสู่ระบบ
            ใช้เวลาตั้งค่าประมาณ 1 นาที
          </p>
        </div>
      </div>

      <MfaSetupPanel @done="onDone" />

      <UButton
        label="ยกเลิกและกลับไปหน้าเข้าสู่ระบบ"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        block
        @click="onCancel"
      />
    </UPageCard>
  </div>
</template>
