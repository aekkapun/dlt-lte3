<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'
import type {
  InspectionLocationInput,
  InspectionLocationWithRelations,
} from '#shared/schemas/inspection-location'

/**
 * M-6 / M-9 — แก้ไขข้อมูลสถานตรวจสภาพรถ พร้อมจัดการรูปภาพ
 *
 * แทน `views/location/update.php` + `views/location/view.php`
 * และ `LocationController::actionUpdate($id)`
 */

const route = useRoute()
const toast = useNotify()
const { csrf } = useCsrf()

const id = computed(() => Number(route.params.id))

const { data, error, refresh } = await useFetch<InspectionLocationWithRelations>(
  () => `/api/inspection-locations/${id.value}`,
)

useHead({ title: () => data.value?.name ?? 'แก้ไขข้อมูลสถานตรวจสภาพรถ' })

const saving = ref(false)
const serverErrors = ref<Record<string, string[]>>({})
const tab = ref<'form' | 'photos'>('form')

const tabs = computed<TabsItem[]>(() => [
  { label: 'ข้อมูลทั่วไป', icon: 'i-lucide-file-text', value: 'form' },
  {
    label: 'รูปภาพ',
    icon: 'i-lucide-images',
    value: 'photos',
    badge: { label: String(data.value?.photoCount ?? 0), color: 'neutral', variant: 'subtle' },
  },
])

const breadcrumb = computed(() => [
  { label: 'จัดการข้อมูล ตรอ.', icon: 'i-lucide-building-2', to: '/locations' },
  { label: data.value?.name ?? 'แก้ไขข้อมูล' },
])

async function onSubmit(input: InspectionLocationInput) {
  saving.value = true
  serverErrors.value = {}

  try {
    await $fetch(`/api/inspection-locations/${id.value}`, {
      method: 'PUT',
      headers: { 'csrf-token': csrf },
      body: input,
    })

    toast.success('บันทึกสำเร็จ', 'แก้ไขข้อมูลเรียบร้อยแล้ว')
    await refresh()
  } catch (err) {
    serverErrors.value = readApiFieldErrors(err)
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
  } finally {
    saving.value = false
  }
}

/** ลิงก์นำทาง — GIS Center ไม่มีบริการนำทาง จึงยังเปิดใน Google Maps */
const directionsUrl = computed(() =>
  data.value && data.value.lat !== null && data.value.lng !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${data.value.lat},${data.value.lng}`)}`
    : null,
)
</script>

<template>
  <AppPage id="location-edit" :title="data?.name ?? 'แก้ไขข้อมูล ตรอ.'" icon="i-lucide-building-2">
    <template #right>
      <UButton
        v-if="directionsUrl"
        :to="directionsUrl"
        target="_blank"
        icon="i-lucide-navigation"
        label="นำทาง"
        color="neutral"
        variant="outline"
      />
    </template>

    <template #toolbar>
      <UBreadcrumb :items="breadcrumb" />
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      title="ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ"
    />

    <div v-else-if="data" class="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="w-full" />

      <InspectionLocationForm
        v-show="tab === 'form'"
        :model="data"
        :server-errors="serverErrors"
        :busy="saving"
        @submit="onSubmit"
        @cancel="navigateTo('/locations')"
      />

      <UPageCard
        v-show="tab === 'photos'"
        title="รูปภาพสถานตรวจสภาพรถ"
        description="รูปภาพเข้าถึงได้เฉพาะผู้ที่เข้าสู่ระบบแล้ว ไม่ได้เปิดเป็นไฟล์สาธารณะ"
        variant="subtle"
      >
        <FileUploader v-if="data.ref" :ref-code="data.ref" />

        <UAlert
          v-else
          color="error"
          variant="subtle"
          icon="i-lucide-circle-x"
          title="ข้อมูลนี้ไม่มีรหัสอ้างอิงไฟล์ (ref) จึงยังเพิ่มรูปไม่ได้"
          description="กรุณาบันทึกข้อมูลอีกครั้ง"
        />
      </UPageCard>
    </div>
  </AppPage>
</template>
