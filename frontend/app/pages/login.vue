<script setup lang="ts">
import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
import { loginSchema, type LoginInput } from '#shared/schemas/auth'

/**
 * แทน `views/site/login.php` + SiteController::actionLogin()
 * ขั้นที่ 1: ยืนยันรหัสผ่านกับ DLT Auth MDM Gateway (`server/api/auth/login.post.ts`)
 * ขั้นที่ 2: ถ้าต้องใช้ MFA จะไปหน้า /mfa/verify หรือ /mfa/setup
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
    const result = await auth.login(event.data.username, event.data.password)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    // รับเฉพาะ path ภายในระบบ ป้องกัน open redirect
    const target = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'

    if (result.status === 'mfa') {
      await navigateTo({
        path: result.setup ? '/mfa/setup' : '/mfa/verify',
        query: target === '/' ? undefined : { redirect: target },
      })
      return
    }

    await navigateTo(target)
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
  <div class="login-page flex min-h-dvh flex-col items-center justify-center gap-8 p-4 pb-24">
    <!-- Card หลัก — glassmorphism + entrance animation -->
    <UPageCard
      variant="subtle"
      class="login-card w-full max-w-md bg-default/80 shadow-2xl shadow-black/30 ring-1 ring-white/15 backdrop-blur-xl"
    >
      <!-- Header แบรนด์ — ใหญ่ขึ้น มีแถบสีด้านบน -->
      <div class="login-header flex flex-col items-center gap-4 text-center">
        <div class="relative">
          <BrandMark size="lg" collapsed />
          <!-- Glow รอบโลโก้ -->
          <div class="absolute -inset-3 -z-10 rounded-full bg-blue-500/20 blur-xl" />
        </div>
        <div>
          <h1 class="text-xl font-bold tracking-tight text-highlighted">
            ระบบแผนที่สถานตรวจสภาพรถ
          </h1>
          <p class="mt-0.5 text-sm font-medium text-muted">กรมการขนส่งทางบก</p>
        </div>
        <!-- แถบสี DLT — เหลือง แดง ม่วง -->
        <div class="flex h-1 w-24 overflow-hidden rounded-full">
          <span class="flex-1 bg-dlt-yellow" />
          <span class="flex-1 bg-dltred-500" />
          <span class="flex-1 bg-blue-800" />
        </div>
      </div>

      <UAuthForm
        :schema="loginSchema"
        :fields="fields"
        title="เข้าสู่ระบบ"
        description="ใช้บัญชีเดียวกับระบบ MDM ของกรมการขนส่งทางบก"
        icon="i-lucide-lock-keyhole"
        :loading="busy"
        :submit="{ label: 'เข้าสู่ระบบ', block: true, size: 'lg' }"
        :ui="{ title: 'text-xl font-bold' }"
        @submit="onSubmit"
      >
        <template #validation>
          <UAlert
            v-if="generalError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-x"
            :title="generalError"
            class="login-error"
          />
        </template>
      </UAuthForm>
    </UPageCard>

    <!-- ลิงก์ดูแผนที่ — ปรับให้เด่นขึ้น -->
    <p class="login-map-link flex items-center gap-2 text-sm font-medium text-white/90">
      <span class="flex size-8 items-center justify-center rounded-full bg-white/10 backdrop-blur">
        <UIcon name="i-lucide-map" class="size-4" />
      </span>
      <NuxtLink
        to="/map"
        class="underline underline-offset-4 decoration-white/40 transition-colors hover:decoration-white hover:text-white"
      >
        ดูแผนที่สถานตรวจสภาพรถโดยไม่ต้องเข้าสู่ระบบ
      </NuxtLink>
    </p>
  </div>
</template>

<style scoped>
/* ─── Entrance animations ─── */
.login-card {
  animation: card-enter 0.9s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.login-header {
  animation: fade-up 0.7s ease-out 0.3s both;
}

.login-map-link {
  animation: fade-up 0.6s ease-out 0.8s both;
}

.login-error {
  animation: shake 0.4s ease-out;
}

@keyframes card-enter {
  from {
    opacity: 0;
    transform: translateY(32px) scale(0.97);
    filter: blur(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: blur(0);
  }
}

@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(5px); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .login-card,
  .login-header,
  .login-map-link {
    animation-duration: 0.01ms !important;
  }
}
</style>
