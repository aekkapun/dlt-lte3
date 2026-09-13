<script setup lang="ts">
import type { NuxtError } from '#app'
import { th } from '@nuxt/ui/locale'

const props = defineProps<{ error: NuxtError }>()

const messages: Record<number, { title: string; description: string }> = {
  403: { title: 'ไม่มีสิทธิ์เข้าถึง', description: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้ กรุณาติดต่อผู้ดูแลระบบ' },
  404: { title: 'ไม่พบหน้าที่ต้องการ', description: 'หน้านี้อาจถูกย้ายหรือไม่มีอยู่ในระบบ' },
}

const localized = computed(() => {
  const known = props.error.statusCode ? messages[props.error.statusCode] : undefined

  return {
    statusCode: props.error.statusCode,
    statusMessage: known?.title ?? 'เกิดข้อผิดพลาด',
    message: props.error.message || known?.description || 'กรุณาลองใหม่อีกครั้ง',
  }
})

useHead({ title: localized.value.statusMessage, htmlAttrs: { lang: 'th' } })
</script>

<template>
  <UApp :locale="th">
    <UError
      :error="localized"
      :clear="{ label: 'กลับหน้าหลัก', color: 'primary' }"
      redirect="/"
    />
  </UApp>
</template>
