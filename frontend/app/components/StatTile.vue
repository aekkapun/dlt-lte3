<script setup lang="ts">
/**
 * ตัวเลขสรุปเดี่ยว — ไม่ใช่กราฟ (รูปแบบ HomeStats ของ dashboard template)
 *
 * ข้อมูลชิ้นเดียวไม่ต้องมีแกนหรือสี ตัวเลขคือสารทั้งหมด
 * ป้ายกำกับและตัวเลขใช้สีตัวอักษรปกติ ไม่ใช้สีของชุดข้อมูล
 */
defineProps<{
  label: string
  value: number
  icon?: string
  unit?: string
  hint?: string
  to?: string
}>()
</script>

<template>
  <UPageCard
    :icon="icon"
    :title="label"
    :to="to"
    variant="subtle"
    :ui="{
      container: 'gap-y-1.5',
      wrapper: 'items-start',
      leading: 'p-2.5 rounded-full bg-primary/10 ring ring-inset ring-primary/25 flex-col',
      title: 'font-normal text-muted text-xs',
    }"
    class="lg:rounded-none first:rounded-l-lg last:rounded-r-lg hover:z-1"
  >
    <div class="flex items-baseline gap-2">
      <span class="text-2xl font-semibold tabular-nums text-highlighted">
        {{ value.toLocaleString('th-TH') }}
      </span>
      <span v-if="unit" class="text-sm text-muted">{{ unit }}</span>
    </div>
    <p v-if="hint" class="text-xs text-muted">{{ hint }}</p>
  </UPageCard>
</template>
