<script setup lang="ts">
import type {
  InspectionLocationInput,
  InspectionLocationWithRelations,
} from '#shared/schemas/inspection-location'
import { hasUsableCoords } from '#shared/coords'

/**
 * M-6 / M-9 — แก้ไขข้อมูลสถานตรวจสภาพรถ พร้อมจัดการรูปภาพ
 *
 * แทน `views/location/update.php` + `views/location/view.php`
 * รวมข้อมูล แผนที่ และรูปไว้ในหน้าเดียว (ไม่แยกแท็บ) — รูปอัปโหลดทันทีที่เลือก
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
const formRef = useTemplateRef<{ dirty: boolean; markSaved: () => void }>('formRef')

useUnsavedGuard(() => !!formRef.value?.dirty)

const breadcrumb = computed(() => [
  { label: 'จัดการข้อมูล ตรอ.', icon: 'i-lucide-building-2', to: '/locations' },
  { label: data.value?.name ?? 'แก้ไขข้อมูล' },
])

const pinned = computed(() => hasUsableCoords(data.value?.lat ?? null, data.value?.lng ?? null))

/** ลิงก์นำทาง — GIS Center ไม่มีบริการนำทาง จึงยังเปิดใน Google Maps */
const directionsUrl = computed(() =>
  data.value && pinned.value
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${data.value.lat},${data.value.lng}`)}`
    : null,
)

async function onSubmit(input: InspectionLocationInput) {
  saving.value = true
  serverErrors.value = {}

  try {
    await $fetch(`/api/inspection-locations/${id.value}`, {
      method: 'PUT',
      headers: { 'csrf-token': csrf },
      body: input,
    })

    formRef.value?.markSaved()
    toast.success('บันทึกสำเร็จ', 'แก้ไขข้อมูลเรียบร้อยแล้ว')
    await refresh()
  } catch (err) {
    serverErrors.value = readApiFieldErrors(err)
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppPage id="location-edit" :title="data?.name ?? 'แก้ไขข้อมูล ตรอ.'" icon="i-lucide-building-2">
    <template #toolbar>
      <UBreadcrumb :items="breadcrumb" />
    </template>

    <template #right>
      <UButton
        v-if="directionsUrl"
        :to="directionsUrl"
        target="_blank"
        icon="i-lucide-navigation"
        label="นำทาง"
        color="neutral"
        variant="outline"
        class="hidden sm:inline-flex"
      />
    </template>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      title="ไม่พบข้อมูลสถานตรวจสภาพรถที่ต้องการ"
      :actions="[{ label: 'กลับไปหน้ารายการ', to: '/locations', color: 'error', variant: 'outline' }]"
    />

    <template v-else-if="data">
      <!-- สรุปสั้น -->
      <div class="flex flex-wrap items-center gap-3 rounded-xl border border-default bg-elevated/30 p-3">
        <div class="size-16 shrink-0 overflow-hidden rounded-lg bg-elevated">
          <img
            v-if="data.coverThumbnailUrl"
            :src="data.coverThumbnailUrl"
            :alt="data.name ?? ''"
            class="size-full object-cover"
          />
          <div v-else class="flex size-full items-center justify-center text-dimmed">
            <UIcon name="i-lucide-image" class="size-6" />
          </div>
        </div>

        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold text-highlighted">{{ data.name }}</p>
          <p class="truncate text-sm text-muted">
            {{ [data.addr, data.locFullDesc].filter(Boolean).join(' · ') || 'ยังไม่ระบุที่ตั้ง' }}
          </p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <UBadge
            :icon="pinned ? 'i-lucide-map-pin' : 'i-lucide-map-pin-off'"
            :label="pinned ? 'ปักหมุดแล้ว' : 'ยังไม่ได้ปักหมุด'"
            :color="pinned ? 'success' : 'warning'"
            variant="subtle"
          />
          <UBadge
            icon="i-lucide-images"
            :label="data.photoCount ? `${data.photoCount} รูป` : 'ยังไม่มีรูป'"
            :color="data.photoCount ? 'success' : 'warning'"
            variant="subtle"
          />
        </div>
      </div>

      <UploadLinkCard :location-id="data.id" :location-name="data.name" />

      <InspectionLocationForm
        ref="formRef"
        :model="data"
        :server-errors="serverErrors"
        :busy="saving"
        @submit="onSubmit"
        @cancel="navigateTo('/locations')"
      />
    </template>
  </AppPage>
</template>
