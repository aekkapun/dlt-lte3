<script setup lang="ts">
/**
 * โครงหน้าหลักตาม Nuxt UI dashboard template
 * https://dashboard-template.nuxt.dev/
 *
 * แถบข้างพับ/ขยายได้ + ค้นหาเมนู (Ctrl+K) + เมนูผู้ใช้
 * แต่ละหน้าวาง `UDashboardPanel` ของตัวเองเป็นเนื้อหาหลัก
 */

const open = ref(false)

const { sections, sidebarItems } = useAppNavigation()

const items = computed(() => sidebarItems(() => (open.value = false)))

const searchGroups = computed(() =>
  sections.value.map((section) => ({
    id: section.id,
    label: section.label,
    items: section.links.map((link) => ({
      label: link.label,
      suffix: link.description,
      icon: link.icon,
      to: link.to,
    })),
  })),
)
</script>

<template>
  <UDashboardGroup unit="rem">
    <UDashboardSidebar
      id="default"
      v-model:open="open"
      collapsible
      resizable
      :default-size="17"
      :min-size="14"
      :max-size="24"
      class="bg-elevated/25"
      :ui="{ footer: 'lg:border-t lg:border-default' }"
    >
      <template #header="{ collapsed }">
        <BrandMark :collapsed="collapsed" />
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton
          :collapsed="collapsed"
          label="ค้นหาเมนู…"
          class="bg-transparent ring-default"
        />

        <UNavigationMenu
          :collapsed="collapsed"
          :items="items"
          orientation="vertical"
          tooltip
          popover
        />

        <div v-if="!collapsed" class="mt-auto px-2.5 pb-1 text-xs leading-relaxed text-dimmed">
          กรมการขนส่งทางบก<br />Department of Land Transport
        </div>
      </template>

      <template #footer="{ collapsed }">
        <UserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <UDashboardSearch
      :groups="searchGroups"
      placeholder="พิมพ์ชื่อเมนูที่ต้องการ…"
      :color-mode="false"
    />

    <slot />
  </UDashboardGroup>
</template>
