<script setup lang="ts">
import type { InspectionMapPoint, InspectionPhotosResponse } from '#shared/schemas/inspection'
import { PERMISSIONS } from '#shared/rbac'

/**
 * รายละเอียดสถานตรวจสภาพรถเมื่อคลิกหมุดบนแผนที่ — แสดงรูปภาพ ข้อมูลติดต่อ และปุ่มนำทาง
 *
 * รูปมาจากข้อมูลที่เจ้าหน้าที่บันทึก (`inspection_location`) ที่จับคู่กับจุดนี้ได้
 * ข้อความทั้งหมดแสดงผ่าน interpolation ของ Vue (escape อัตโนมัติ) — ไม่ใช้ v-html
 */

const props = defineProps<{ point: InspectionMapPoint | null }>()
const open = defineModel<boolean>('open', { default: false })

const auth = useAuthStore()

const photos = ref<InspectionPhotosResponse['photos']>([])
const locationId = ref<number | null>(null)
const loading = ref(false)
const failed = ref(false)

const lightboxOpen = ref(false)
const lightboxIndex = ref(0)
const activeIndex = ref(0)

/** กันผลลัพธ์ของหมุดก่อนหน้าทับหมุดที่เพิ่งคลิก */
let requestSeq = 0

watch(
  () => props.point?.id,
  async (id) => {
    photos.value = []
    locationId.value = null
    failed.value = false
    activeIndex.value = 0
    if (!id) return

    const seq = ++requestSeq
    loading.value = true
    try {
      const res = await $fetch<InspectionPhotosResponse>(`/api/inspections/${id}/photos`)
      if (seq !== requestSeq) return
      photos.value = res.photos
      locationId.value = res.locationId
    } catch {
      if (seq === requestSeq) failed.value = true
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  },
  { immediate: true },
)

const lightboxPhotos = computed(() =>
  photos.value.map((p, i) => ({ url: p.url, thumbnailUrl: p.thumbnailUrl, caption: `${props.point?.name ?? 'รูปภาพ'} (${i + 1})` })),
)

const directionsUrl = computed(() =>
  props.point
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${props.point.lat},${props.point.lng}`)}`
    : '#',
)

/** เบอร์โทรอาจมีหลายเบอร์คั่นด้วย , หรือ / — ใช้เบอร์แรกสำหรับปุ่มโทร */
const firstPhone = computed(() => {
  const raw = props.point?.tel ?? ''
  const first = raw.split(/[,/;]| หรือ /)[0]?.replace(/[^\d+]/g, '') ?? ''
  return first.length >= 9 ? first : null
})

const canEdit = computed(() => !!locationId.value && auth.can(PERMISSIONS.LOCATION_UPDATE))

const details = computed(() =>
  [
    { icon: 'i-lucide-map-pin', label: 'ที่อยู่', value: props.point?.address || null },
    { icon: 'i-lucide-car', label: 'ประเภทที่รับตรวจ', value: props.point?.type_check ?? null },
    { icon: 'i-lucide-clock', label: 'เวลาทำการ', value: props.point?.open_time ?? null },
    { icon: 'i-lucide-phone', label: 'โทรศัพท์', value: props.point?.tel ?? null },
  ].filter((d) => d.value),
)

function openLightbox(i: number) {
  lightboxIndex.value = i
  lightboxOpen.value = true
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="point?.name ?? 'สถานตรวจสภาพรถ'"
    :description="point?.province ?? undefined"
    :ui="{ content: 'sm:max-w-xl', body: 'p-0 sm:p-0 overflow-x-hidden' }"
  >
    <template #body>
      <!-- รูปภาพ -->
      <div class="relative bg-elevated">
        <USkeleton v-if="loading" class="aspect-[16/10] w-full rounded-none" />

        <template v-else-if="photos.length">
          <UCarousel
            v-slot="{ item, index }"
            :items="photos"
            :arrows="photos.length > 1"
            :dots="photos.length > 1"
            class="w-full"
            :ui="{
              item: 'basis-full',
              prev: 'start-3 sm:start-3',
              next: 'end-3 sm:end-3',
              dots: 'bottom-3',
              dot: 'size-2 bg-white/60 data-[state=active]:bg-white',
            }"
            @select="(i: number) => (activeIndex = i)"
          >
            <button
              type="button"
              class="block aspect-[16/10] w-full cursor-zoom-in"
              :aria-label="`ดูรูปที่ ${index + 1} ขนาดเต็ม`"
              @click="openLightbox(index)"
            >
              <img
                :src="item.thumbnailUrl"
                :alt="`${point?.name ?? ''} รูปที่ ${index + 1}`"
                class="size-full object-cover"
                :loading="index === 0 ? 'eager' : 'lazy'"
                draggable="false"
              />
            </button>
          </UCarousel>

          <UBadge
            color="neutral"
            variant="solid"
            class="pointer-events-none absolute right-3 top-3 bg-black/60 text-white"
            icon="i-lucide-images"
            :label="`${activeIndex + 1} / ${photos.length}`"
          />
        </template>

        <div v-else class="flex aspect-[5/2] flex-col items-center justify-center gap-1 text-dimmed">
          <UIcon name="i-lucide-image-off" class="size-8" />
          <span class="text-sm">{{ failed ? 'โหลดรูปไม่สำเร็จ' : 'ยังไม่มีรูปของสถานที่นี้' }}</span>
        </div>
      </div>

      <!-- ข้อมูล -->
      <dl class="space-y-3 p-4 sm:p-6">
        <div v-for="d in details" :key="d.label" class="flex gap-3">
          <UIcon :name="d.icon" class="mt-0.5 size-5 shrink-0 text-primary" />
          <div class="min-w-0">
            <dt class="text-xs text-muted">{{ d.label }}</dt>
            <dd class="whitespace-pre-line break-words text-highlighted">{{ d.value }}</dd>
          </div>
        </div>
        <p v-if="!details.length" class="text-sm text-muted">ไม่มีข้อมูลเพิ่มเติม</p>
      </dl>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center gap-2">
        <UButton
          v-if="canEdit"
          :to="`/locations/${locationId}`"
          icon="i-lucide-pencil"
          label="แก้ไขข้อมูล"
          color="neutral"
          variant="ghost"
        />
        <div class="ms-auto flex flex-wrap gap-2">
          <UButton
            v-if="firstPhone"
            :to="`tel:${firstPhone}`"
            icon="i-lucide-phone"
            label="โทร"
            color="neutral"
            variant="outline"
          />
          <UButton
            :to="directionsUrl"
            target="_blank"
            rel="noopener noreferrer"
            icon="i-lucide-navigation"
            label="นำทาง"
          />
        </div>
      </div>
    </template>
  </UModal>

  <PhotoLightbox
    v-model:open="lightboxOpen"
    v-model:index="lightboxIndex"
    :photos="lightboxPhotos"
    :title="point?.name ?? undefined"
  />
</template>
