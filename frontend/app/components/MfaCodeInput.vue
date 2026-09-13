<script setup lang="ts">
/**
 * ช่องกรอกรหัส MFA — รหัส 6 หลักจากแอป Authenticator หรือรหัสสำรอง `xxxxx-xxxxx`
 * ส่ง `submit` เมื่อกรอกครบ 6 หลัก (ไม่ต้องกดปุ่ม) หรือกดยืนยันรหัสสำรอง
 */
const props = withDefaults(
  defineProps<{
    busy?: boolean
    error?: string | null
    /** อนุญาตให้สลับไปกรอกรหัสสำรอง */
    allowBackup?: boolean
    submitLabel?: string
  }>(),
  { busy: false, error: null, allowBackup: false, submitLabel: 'ยืนยัน' },
)

const emit = defineEmits<{ submit: [code: string] }>()

const digits = ref<string[]>([])
const useBackup = ref(false)
const backupCode = ref('')

const totpCode = computed(() => digits.value.join(''))

function submitTotp() {
  if (props.busy || !/^\d{6}$/.test(totpCode.value)) return
  emit('submit', totpCode.value)
}

function submitBackup() {
  const code = backupCode.value.trim()
  if (props.busy || code.length < 10) return
  emit('submit', code)
}

/** ล้างช่องหลังส่งไม่ผ่าน — ให้กรอกรหัสใหม่ได้ทันที */
function clear() {
  digits.value = []
  backupCode.value = ''
}

defineExpose({ clear })
</script>

<template>
  <div class="flex flex-col items-center gap-4">
    <template v-if="!useBackup">
      <UPinInput
        v-model="digits"
        :length="6"
        otp
        size="xl"
        autofocus
        :disabled="busy"
        :highlight="!!error"
        :color="error ? 'error' : 'primary'"
        aria-label="รหัสยืนยัน 6 หลักจากแอป Authenticator"
        :ui="{ base: 'size-12 text-xl font-semibold tabular-nums' }"
        @complete="submitTotp"
      />

      <UButton
        :label="submitLabel"
        block
        size="lg"
        :loading="busy"
        :disabled="totpCode.length !== 6"
        @click="submitTotp"
      />
    </template>

    <form v-else class="flex w-full flex-col gap-3" @submit.prevent="submitBackup">
      <UFormField label="รหัสสำรอง" help="รหัส 10 ตัวอักษรที่ได้รับตอนเปิดใช้งาน ใช้ได้ครั้งเดียว">
        <UInput
          v-model="backupCode"
          placeholder="xxxxx-xxxxx"
          autocomplete="one-time-code"
          autofocus
          size="lg"
          class="w-full font-mono"
          :disabled="busy"
        />
      </UFormField>
      <UButton type="submit" :label="submitLabel" block size="lg" :loading="busy" />
    </form>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      :title="error"
      class="w-full"
    />

    <UButton
      v-if="allowBackup"
      variant="link"
      color="neutral"
      size="sm"
      :label="useBackup ? 'ใช้รหัสจากแอป Authenticator' : 'ไม่มีโทรศัพท์? ใช้รหัสสำรอง'"
      @click="useBackup = !useBackup; clear()"
    />
  </div>
</template>
