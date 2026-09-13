<script setup lang="ts">
import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
import { loginSchema, type LoginInput } from '#shared/schemas/auth'

/**
 * แทน `views/site/login.php` + SiteController::actionLogin()
 * ยืนยันตัวตนผ่าน SSO ของกรมที่ `server/api/auth/login.post.ts`
 */

definePageMeta({ layout: 'blank' })
useHead({ title: 'เข้าสู่ระบบ' })

const auth = useAuthStore()
const route = useRoute()

const generalError = ref<string | null>(null)
const busy = ref(false)

const fields: AuthFormField[] = [
  {
    name: 'username',
    type: 'text',
    label: 'ชื่อผู้ใช้งาน',
    placeholder: 'ชื่อผู้ใช้งานระบบ MDM ของกรม',
    autocomplete: 'username',
    required: true,
  },
  {
    name: 'password',
    type: 'password',
    label: 'รหัสผ่าน',
    placeholder: 'รหัสผ่าน',
    autocomplete: 'current-password',
    required: true,
  },
]

async function onSubmit(event: FormSubmitEvent<LoginInput>) {
  generalError.value = null
  busy.value = true

  try {
    await auth.login(event.data.username, event.data.password)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    // รับเฉพาะ path ภายในระบบ ป้องกัน open redirect
    await navigateTo(redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/')
  } catch (err) {
    generalError.value =
      (err as { data?: { message?: string } })?.data?.message ??
      'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
    <UPageCard variant="subtle" class="w-full max-w-md bg-default/90 backdrop-blur">
      <div class="flex flex-col items-center gap-3 text-center">
        <BrandMark size="lg" collapsed />
        <div>
          <p class="text-lg font-semibold text-highlighted">ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.)</p>
          <p class="text-sm text-muted">กรมการขนส่งทางบก</p>
        </div>
      </div>

      <UAuthForm
        :schema="loginSchema"
        :fields="fields"
        title="เข้าสู่ระบบ"
        description="ใช้บัญชีเดียวกับระบบ MDM ของกรมการขนส่งทางบก"
        icon="i-lucide-lock-keyhole"
        :loading="busy"
        :submit="{ label: 'เข้าสู่ระบบ', block: true }"
        :ui="{ title: 'text-xl' }"
        @submit="onSubmit"
      >
        <template #validation>
          <UAlert
            v-if="generalError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-x"
            :title="generalError"
          />
        </template>
      </UAuthForm>
    </UPageCard>

    <p class="flex items-center gap-1.5 text-xs text-muted">
      <UIcon name="i-lucide-map" class="size-4" />
      <NuxtLink to="/map" class="underline-offset-2 hover:underline">
        ดูแผนที่สถานตรวจสภาพรถโดยไม่ต้องเข้าสู่ระบบ
      </NuxtLink>
    </p>
  </div>
</template>
