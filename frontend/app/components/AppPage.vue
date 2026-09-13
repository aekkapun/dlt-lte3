<script setup lang="ts">
/**
 * โครงของแต่ละหน้า — `UDashboardPanel` + `UDashboardNavbar` ตาม dashboard template
 *
 * slot:
 *  - `right`   ปุ่มทางขวาของ navbar (เช่น "เพิ่มข้อมูล")
 *  - `toolbar` แถบใต้ navbar (เช่น แท็บ หรือ breadcrumb)
 *  - default   เนื้อหาหลักของหน้า
 */
defineProps<{
  id: string
  title: string
  icon?: string
  /** คำอธิบายสั้นใต้หัวเรื่อง แสดงบนจอกว้างเท่านั้น */
  description?: string
}>()
</script>

<template>
  <UDashboardPanel :id="id">
    <template #header>
      <UDashboardNavbar :title="title" :icon="icon" :ui="{ right: 'gap-2', title: 'text-highlighted' }">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template v-if="$slots.right" #right>
          <slot name="right" />
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar v-if="$slots.toolbar || description">
        <template #left>
          <slot name="toolbar">
            <p class="py-1 text-sm text-muted">{{ description }}</p>
          </slot>
        </template>
      </UDashboardToolbar>
    </template>

    <template #body>
      <slot />
    </template>
  </UDashboardPanel>
</template>
