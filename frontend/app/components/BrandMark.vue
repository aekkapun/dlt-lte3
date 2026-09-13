<script setup lang="ts">
/**
 * โลโก้ของระบบ — บล็อกสีม่วง DLT ลาย grid (Digital Innovation)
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
    <span
      class="dlt-grid relative flex shrink-0 items-center justify-center rounded-md bg-primary text-white ring-2 ring-inset ring-white/10"
      :class="size === 'lg' ? 'size-14' : 'size-9'"
      aria-hidden="true"
    >
      <UIcon name="i-lucide-map-pin" :class="size === 'lg' ? 'size-7' : 'size-5'" />
      <span
        class="absolute -bottom-0.5 -right-0.5 rounded-sm bg-dlt-yellow"
        :class="size === 'lg' ? 'size-3' : 'size-2'"
      />
    </span>

    <span v-if="!collapsed" class="min-w-0 leading-tight">
      <span class="block truncate font-semibold text-highlighted">แผนที่ ตรอ.</span>
      <span class="block truncate text-xs text-muted">กรมการขนส่งทางบก</span>
    </span>
  </NuxtLink>
</template>
