<script setup lang="ts">
/**
 * แถบตัวกรองเหนือตาราง — แทน `_search.php` / filterModel ของ GridView
 *
 * ช่องกรองวางผ่าน slot ค้นหาเมื่อกด Enter หรือปุ่มค้นหา
 * (ไม่ยิง API ทุกครั้งที่พิมพ์ เหมือนพฤติกรรมของหน้าค้นหาเดิม)
 */
defineProps<{ pending?: boolean }>()

const emit = defineEmits<{ search: []; reset: [] }>()
</script>

<template>
  <form
    class="flex flex-wrap items-end gap-2"
    role="search"
    @submit.prevent="emit('search')"
  >
    <slot />

    <div class="flex gap-1.5">
      <UButton
        type="submit"
        label="ค้นหา"
        icon="i-lucide-search"
        color="primary"
        variant="soft"
        :loading="pending"
      />
      <UButton
        label="ล้าง"
        icon="i-lucide-rotate-ccw"
        color="neutral"
        variant="ghost"
        @click="emit('reset')"
      />
    </div>
  </form>
</template>
