<script setup lang="ts">
/**
 * ความปลอดภัยของบัญชี — เปิด/ปิดการยืนยันตัวตนสองขั้นตอน
 *
 * รหัสผ่านจัดการที่ระบบ MDM ของกรม ไม่ได้อยู่ในระบบนี้
 */
useHead({ title: 'ความปลอดภัยของบัญชี' })

const auth = useAuthStore()
const toast = useNotify()

const setupOpen = ref(false)
const disableOpen = ref(false)
const disableBusy = ref(false)
const disableError = ref<string | null>(null)
const disableInput = ref<{ clear: () => void } | null>(null)

const status = computed(() => auth.mfa)

onMounted(() => auth.fetchUser({ force: true }))

async function onSetupDone() {
  setupOpen.value = false
  toast.success('เปิดใช้งานแล้ว', 'การเข้าสู่ระบบครั้งถัดไปจะต้องกรอกรหัสจากแอป')
}

async function onDisable(code: string) {
  disableBusy.value = true
  disableError.value = null
  try {
    await useNuxtApp().$csrfFetch('/api/mfa/disable', { method: 'POST', body: { code } })
    disableOpen.value = false
    await auth.fetchUser({ force: true })
    toast.success('ปิดการยืนยันตัวตนสองขั้นตอนแล้ว')
  } catch (err) {
    disableError.value = readApiMessage(err, 'รหัสยืนยันไม่ถูกต้อง')
    disableInput.value?.clear()
  } finally {
    disableBusy.value = false
  }
}

function openDisable() {
  disableError.value = null
  disableOpen.value = true
}
</script>

<template>
  <AppPage
    id="account-security"
    title="ความปลอดภัยของบัญชี"
    icon="i-lucide-shield-check"
    description="รหัสผ่านใช้บัญชีเดียวกับระบบ MDM ของกรม — เปลี่ยนรหัสผ่านได้ที่ระบบ MDM"
  >
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <UPageCard
        title="บัญชีผู้ใช้"
        variant="subtle"
        icon="i-lucide-user"
        :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary' }"
      >
        <UUser
          :name="auth.user?.fullName || auth.user?.username"
          :description="`${auth.user?.username} · ${auth.roleLabel} · ${auth.user?.offLocDesc ?? auth.user?.offLocCode ?? 'ไม่ระบุสังกัด'}`"
          :avatar="{ icon: 'i-lucide-user' }"
          size="lg"
        />
      </UPageCard>

      <UPageCard
        title="การยืนยันตัวตนสองขั้นตอน (MFA)"
        description="ใช้รหัส 6 หลักจากแอป Google Authenticator หรือ Microsoft Authenticator เพิ่มจากรหัสผ่าน"
        variant="subtle"
        icon="i-lucide-smartphone"
        :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary' }"
      >
        <UAlert
          v-if="status && !status.available"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          title="ผู้ดูแลระบบปิดการใช้งาน MFA ทั้งระบบ"
        />

        <template v-else-if="status">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <UBadge
                  :label="status.enabled ? 'เปิดใช้งาน' : 'ยังไม่เปิดใช้'"
                  :color="status.enabled ? 'success' : 'warning'"
                  variant="subtle"
                />
                <UBadge v-if="status.required" label="บังคับสำหรับระดับสิทธิ์นี้" color="primary" variant="outline" />
              </div>
              <p v-if="status.enabled" class="text-sm text-muted">
                เปิดใช้เมื่อ {{ status.enabledAt ? new Date(status.enabledAt.replace(' ', 'T')).toLocaleString('th-TH') : '—' }}
                · เหลือรหัสสำรอง {{ status.backupCodesRemaining }} รหัส
              </p>
            </div>

            <UButton
              v-if="!status.enabled"
              icon="i-lucide-shield-plus"
              label="เปิดใช้งาน"
              @click="setupOpen = true"
            />
            <UButton
              v-else-if="!status.required"
              icon="i-lucide-shield-off"
              label="ปิดการใช้งาน"
              color="error"
              variant="outline"
              @click="openDisable"
            />
          </div>

          <UAlert
            v-if="status.enabled && status.backupCodesRemaining <= 2"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="รหัสสำรองใกล้หมด"
            :description="
              status.required
                ? 'ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต แล้วตั้งค่าใหม่เพื่อรับรหัสสำรองชุดใหม่'
                : 'ปิดแล้วเปิดใช้งานใหม่เพื่อรับรหัสสำรองชุดใหม่'
            "
          />
        </template>
      </UPageCard>
    </div>

    <UModal v-model:open="setupOpen" title="เปิดใช้การยืนยันตัวตนสองขั้นตอน" :dismissible="false">
      <template #body>
        <MfaSetupPanel v-if="setupOpen" @done="onSetupDone" />
      </template>
    </UModal>

    <UModal v-model:open="disableOpen" title="ปิดการยืนยันตัวตนสองขั้นตอน" :dismissible="!disableBusy">
      <template #body>
        <div class="flex flex-col gap-4">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="บัญชีจะปลอดภัยน้อยลง"
            description="กรอกรหัสจากแอปหรือรหัสสำรองเพื่อยืนยันว่าเป็นเจ้าของบัญชี"
          />
          <MfaCodeInput
            ref="disableInput"
            :busy="disableBusy"
            :error="disableError"
            allow-backup
            submit-label="ปิดการใช้งาน"
            @submit="onDisable"
          />
        </div>
      </template>
    </UModal>
  </AppPage>
</template>
