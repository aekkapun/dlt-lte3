<script setup lang="ts">
/**
 * กล่องยืนยันการทำรายการ — UModal ของ Nuxt UI
 * แทน `data-confirm` ของ Yii2 และ modal ยืนยันของ hoaaah/yii2-ajaxcrud
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    message: string
    confirmLabel?: string
    cancelLabel?: string
    busy?: boolean
    /** สีปุ่มยืนยัน — ค่าเริ่มต้นเป็นการลบ (error) */
    color?: 'error' | 'primary'
  }>(),
  {
    title: 'ยืนยันการทำรายการ',
    confirmLabel: 'ตกลง',
    cancelLabel: 'ยกเลิก',
    busy: false,
    color: 'error',
  },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()

function onOpenChange(value: boolean) {
  if (!value && !props.busy) emit('cancel')
}
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :dismissible="!busy"
    :close="!busy"
    :ui="{ footer: 'justify-end' }"
    @update:open="onOpenChange"
  >
    <template #body>
      <div class="flex gap-3">
        <UIcon
          :name="color === 'error' ? 'i-lucide-triangle-alert' : 'i-lucide-circle-help'"
          class="mt-0.5 size-5 shrink-0"
          :class="color === 'error' ? 'text-error' : 'text-primary'"
        />
        <p class="whitespace-pre-line text-default">{{ message }}</p>
      </div>
    </template>

    <template #footer>
      <UButton
        :label="cancelLabel"
        color="neutral"
        variant="subtle"
        :disabled="busy"
        @click="emit('cancel')"
      />
      <UButton
        :label="confirmLabel"
        :color="color"
        :loading="busy"
        @click="emit('confirm')"
      />
    </template>
  </UModal>
</template>
