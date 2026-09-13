<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * เมนูผู้ใช้ท้ายแถบข้าง — ตามรูปแบบ UserMenu ของ dashboard template
 * แสดงชื่อ ระดับสิทธิ์ สังกัด ธีมสว่าง/มืด และออกจากระบบ
 */
defineProps<{ collapsed?: boolean }>()

const auth = useAuthStore()
const colorMode = useColorMode()

/** อักษรย่อจากชื่อไทย — ข้ามคำนำหน้าที่ติดกับชื่อ */
const initials = computed(() => {
  const name = (auth.user?.fullName ?? '')
    .replace(/^(นางสาว|นาย|นาง|น\.ส\.|ว่าที่ร้อยตรี|ดร\.)/, '')
    .trim()
  return name.slice(0, 1) || 'ผ'
})

async function onLogout() {
  await auth.logout()
  await navigateTo('/login')
}

const items = computed<DropdownMenuItem[][]>(() => [
  [
    {
      type: 'label',
      label: auth.user?.fullName || auth.user?.username || '',
      description: `${auth.roleLabel} · ${auth.user?.offLocDesc ?? auth.user?.offLocCode ?? 'ไม่ระบุสังกัด'}`,
      avatar: { text: initials.value },
    },
  ],
  [
    {
      label: 'ความปลอดภัยของบัญชี',
      icon: 'i-lucide-shield-check',
      to: '/account/security',
      badge:
        auth.mfa?.available && !auth.mfa.enabled
          ? { label: 'ยังไม่เปิด MFA', color: 'warning' as const, variant: 'subtle' as const }
          : undefined,
    },
    {
      label: 'การแสดงผล',
      icon: 'i-lucide-sun-moon',
      children: [
        {
          label: 'สว่าง',
          icon: 'i-lucide-sun',
          type: 'checkbox',
          checked: colorMode.value === 'light',
          onSelect(e: Event) {
            e.preventDefault()
            colorMode.preference = 'light'
          },
        },
        {
          label: 'มืด',
          icon: 'i-lucide-moon',
          type: 'checkbox',
          checked: colorMode.value === 'dark',
          onSelect(e: Event) {
            e.preventDefault()
            colorMode.preference = 'dark'
          },
        },
      ],
    },
  ],
  [
    {
      label: 'ออกจากระบบ',
      icon: 'i-lucide-log-out',
      color: 'error',
      onSelect: onLogout,
    },
  ],
])
</script>

<template>
  <UButton
    v-if="!auth.user"
    to="/login"
    :label="collapsed ? undefined : 'เข้าสู่ระบบ'"
    icon="i-lucide-log-in"
    color="primary"
    block
    :square="collapsed"
    aria-label="เข้าสู่ระบบ"
  />

  <UDropdownMenu
    v-else
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{ content: collapsed ? 'w-72' : 'w-(--reka-dropdown-menu-trigger-width) min-w-72' }"
  >
    <UButton
      :avatar="{ text: initials, ui: { root: 'bg-primary/10', fallback: 'text-primary font-semibold' } }"
      :label="collapsed ? undefined : auth.user.fullName || auth.user.username"
      :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
      color="neutral"
      variant="ghost"
      block
      :square="collapsed"
      class="data-[state=open]:bg-elevated"
      :ui="{ trailingIcon: 'text-dimmed', label: 'truncate' }"
    />
  </UDropdownMenu>
</template>
