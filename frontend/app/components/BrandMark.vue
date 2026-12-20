<script setup lang="ts">
/**
 * โลโก้ของระบบ — ใช้โลโก้กรมการขนส่งทางบก
 * ใช้ในแถบข้างและหน้าเข้าสู่ระบบ
 */
withDefaults(defineProps<{ collapsed?: boolean; size?: 'md' | 'lg' }>(), {
  collapsed: false,
  size: 'md',
})
</script>

<template>
  <NuxtLink
    to="/"
    class="flex min-w-0 items-center gap-2.5 rounded-md"
    :class="collapsed ? 'justify-center' : ''"
    aria-label="ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) — หน้าหลัก"
  >
    <img
      src="https://tss.dlt.go.th/dlt-logo.png"
      alt="กรมการขนส่งทางบก"
      :class="size === 'lg' ? 'size-14' : 'size-9'"
      class="shrink-0 rounded-md object-contain"
    />

    <span v-if="!collapsed" class="min-w-0 leading-tight">
      <span class="block truncate font-semibold text-highlighted">แผนที่ ตรอ.</span>
      <span class="block truncate text-xs text-muted">กรมการขนส่งทางบก</span>
    </span>
  </NuxtLink>
</template>
