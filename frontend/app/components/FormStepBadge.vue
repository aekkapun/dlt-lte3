<script setup lang="ts">
/** ตัวเลขขั้นของฟอร์ม — เปลี่ยนเป็นเครื่องหมายถูกเมื่อกรอกขั้นนั้นครบ */
defineProps<{ step: number; complete: boolean }>()
</script>

<template>
  <span
    class="flex size-9 items-center justify-center rounded-full text-sm font-semibold transition-colors"
    :class="complete ? 'bg-success text-inverted' : 'bg-primary/10 text-primary ring ring-inset ring-primary/25'"
    :aria-label="complete ? `ขั้นที่ ${step} ครบแล้ว` : `ขั้นที่ ${step}`"
  >
    <UIcon v-if="complete" name="i-lucide-check" class="size-5" />
    <template v-else>{{ step }}</template>
  </span>
</template>
