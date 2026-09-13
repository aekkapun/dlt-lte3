<script setup lang="ts">
import type { MfaSetupResponse } from '#shared/schemas/mfa'
import type { AuthUser } from '#shared/types'

/**
 * ตั้งค่าการยืนยันตัวตนสองขั้นตอน — 3 ขั้น
 *   1. สแกน QR code ด้วยแอป Authenticator (หรือพิมพ์รหัสเอง)
 *   2. กรอกรหัส 6 หลักแรกเพื่อยืนยันว่าตั้งค่าสำเร็จ
 *   3. บันทึกรหัสสำรอง (แสดงครั้งเดียว)
 *
 * ใช้ทั้งตอนเข้าสู่ระบบครั้งแรก (บังคับ) และในหน้าความปลอดภัยของบัญชี (สมัครใจ)
 */
const emit = defineEmits<{ done: [] }>()

const auth = useAuthStore()
const toast = useNotify()

const step = ref<'scan' | 'codes'>('scan')
const setup = ref<MfaSetupResponse | null>(null)
const loading = ref(true)
const loadError = ref<string | null>(null)
const busy = ref(false)
const codeError = ref<string | null>(null)
const backupCodes = ref<string[]>([])
const savedCodes = ref(false)
const codeInput = ref<{ clear: () => void } | null>(null)

async function start() {
  loading.value = true
  loadError.value = null
  try {
    setup.value = await useNuxtApp().$csrfFetch<MfaSetupResponse>('/api/mfa/setup', { method: 'POST' })
  } catch (err) {
    loadError.value = readApiMessage(err, 'ไม่สามารถเริ่มตั้งค่าได้ กรุณาลองใหม่อีกครั้ง')
  } finally {
    loading.value = false
  }
}

async function confirm(code: string) {
  busy.value = true
  codeError.value = null
  try {
    const res = await useNuxtApp().$csrfFetch<{ user: AuthUser; backupCodes: string[] }>(
      '/api/mfa/enable',
      { method: 'POST', body: { code } },
    )
    backupCodes.value = res.backupCodes
    step.value = 'codes'
  } catch (err) {
    codeError.value = readApiMessage(err, 'รหัสยืนยันไม่ถูกต้อง')
    codeInput.value?.clear()
  } finally {
    busy.value = false
  }
}

const codesText = computed(() =>
  [
    'รหัสสำรองสำหรับการยืนยันตัวตนสองขั้นตอน',
    `ระบบ: ${setup.value?.issuer ?? ''} · บัญชี: ${setup.value?.accountName ?? ''}`,
    'แต่ละรหัสใช้ได้ครั้งเดียว — เก็บไว้ในที่ปลอดภัย',
    '',
    ...backupCodes.value.map((code, i) => `${i + 1}. ${code}`),
  ].join('\n'),
)

async function copyCodes() {
  try {
    await navigator.clipboard.writeText(codesText.value)
    savedCodes.value = true
    toast.success('คัดลอกแล้ว', 'วางรหัสสำรองไว้ในที่ปลอดภัย')
  } catch {
    toast.error('คัดลอกไม่สำเร็จ', 'กรุณาจดรหัสด้วยตนเอง')
  }
}

function downloadCodes() {
  const blob = new Blob([codesText.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'dlt-inspection-locator-backup-codes.txt'
  link.click()
  URL.revokeObjectURL(url)
  savedCodes.value = true
}

async function finish() {
  await auth.fetchUser({ force: true })
  emit('done')
}

onMounted(start)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="loading" class="flex flex-col items-center gap-3 py-6">
      <USkeleton class="size-60 rounded-lg" />
      <USkeleton class="h-4 w-48" />
    </div>

    <UAlert
      v-else-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      :title="loadError"
      :actions="[{ label: 'ลองใหม่', color: 'error', variant: 'outline', onClick: start }]"
    />

    <template v-else-if="setup && step === 'scan'">
      <ol class="flex flex-col gap-5">
        <li class="flex flex-col gap-3">
          <p class="flex items-start gap-2 text-sm text-default">
            <UBadge label="1" color="primary" variant="subtle" class="shrink-0 rounded-full" />
            <span>
              เปิดแอป <strong>Google Authenticator</strong> หรือ <strong>Microsoft Authenticator</strong>
              แล้วสแกน QR code นี้
            </span>
          </p>

          <div class="flex justify-center">
            <img
              :src="setup.qrDataUrl"
              alt="QR code สำหรับเพิ่มบัญชีในแอป Authenticator"
              class="size-60 rounded-lg border border-default bg-white p-2"
            />
          </div>

          <UCollapsible>
            <UButton
              variant="link"
              color="neutral"
              size="sm"
              icon="i-lucide-keyboard"
              label="สแกนไม่ได้? พิมพ์รหัสเอง"
              class="mx-auto flex"
            />
            <template #content>
              <div class="mt-2 rounded-lg bg-elevated/60 p-3 text-center">
                <p class="text-xs text-muted">บัญชี {{ setup.accountName }} · ประเภท Time-based</p>
                <p class="mt-1 select-all break-all font-mono text-base tracking-wider text-highlighted">
                  {{ setup.manualKey }}
                </p>
              </div>
            </template>
          </UCollapsible>
        </li>

        <li class="flex flex-col gap-3">
          <p class="flex items-start gap-2 text-sm text-default">
            <UBadge label="2" color="primary" variant="subtle" class="shrink-0 rounded-full" />
            <span>กรอกรหัส 6 หลักที่แสดงในแอป เพื่อยืนยันว่าตั้งค่าสำเร็จ</span>
          </p>

          <MfaCodeInput
            ref="codeInput"
            :busy="busy"
            :error="codeError"
            submit-label="เปิดใช้งาน"
            @submit="confirm"
          />
        </li>
      </ol>
    </template>

    <template v-else-if="step === 'codes'">
      <UAlert
        color="success"
        variant="subtle"
        icon="i-lucide-shield-check"
        title="เปิดใช้การยืนยันตัวตนสองขั้นตอนแล้ว"
        description="บันทึกรหัสสำรองด้านล่างไว้ในที่ปลอดภัย ใช้เข้าสู่ระบบได้เมื่อไม่มีโทรศัพท์ รหัสจะแสดงเพียงครั้งนี้ครั้งเดียว"
      />

      <ul class="grid grid-cols-2 gap-2 rounded-lg border border-default bg-elevated/40 p-4 font-mono">
        <li
          v-for="(code, index) in backupCodes"
          :key="code"
          class="flex items-baseline gap-2 text-highlighted"
        >
          <span class="w-4 text-right text-xs text-dimmed">{{ index + 1 }}</span>
          <span class="tracking-wider">{{ code }}</span>
        </li>
      </ul>

      <div class="flex flex-wrap gap-2">
        <UButton icon="i-lucide-copy" label="คัดลอก" color="neutral" variant="outline" @click="copyCodes" />
        <UButton
          icon="i-lucide-download"
          label="ดาวน์โหลด .txt"
          color="neutral"
          variant="outline"
          @click="downloadCodes"
        />
      </div>

      <UCheckbox v-model="savedCodes" label="ฉันบันทึกรหัสสำรองไว้แล้ว" />

      <UButton label="เสร็จสิ้น" block size="lg" :disabled="!savedCodes" @click="finish" />
    </template>
  </div>
</template>
