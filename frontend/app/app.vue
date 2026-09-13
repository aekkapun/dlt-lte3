<script setup lang="ts">
import { th } from '@nuxt/ui/locale'

const config = useRuntimeConfig()

useHead({
  titleTemplate: (title?: string) =>
    title ? `${title} | ${config.public.appName}` : config.public.appName,
  meta: [{ key: 'theme-color', name: 'theme-color', content: '#6D28D9' }],
})
</script>

<template>
  <UApp :locale="th" :toaster="{ position: 'top-right' }">
    <NuxtLoadingIndicator color="#6D28D9" />

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
