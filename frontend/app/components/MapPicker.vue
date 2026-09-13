<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import type * as Leaflet from 'leaflet'
import type { LandmarkHit } from '#shared/gis'

/**
 * M-6 — เลือกพิกัดบนแผนที่ของกรม (DLT GIS Center)
 *
 * แทน `pigolab\locationpicker\CoordinatesPicker` ใน `views/location/_form.php:78-114`
 * ซึ่งผูก input ผ่าน jQuery selector (`$('#inspectionlocation-lat')`) จากฝั่ง PHP
 * ที่นี่ใช้ v-model ตามปกติของ Vue จึงไม่มีการอ้าง id ของ DOM ข้ามชั้น
 *
 * กล่องค้นหาใช้ข้อมูลสถานที่สำคัญของ NOSTRA ผ่าน `/api/gis/landmarks`
 * แทน Google Places Autocomplete
 */

const props = withDefaults(
  defineProps<{
    lat: number | null
    lng: number | null
    /** ชื่อสถานที่ — ใช้เติมอัตโนมัติเมื่อเลือกผลลัพธ์จากกล่องค้นหา */
    placeName?: string
    height?: string
    disabled?: boolean
  }>(),
  {
    placeName: '',
    height: '400px',
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:lat': [value: number | null]
  'update:lng': [value: number | null]
  'update:placeName': [value: string]
}>()

/** ค่าเริ่มต้นเดียวกับระบบเดิม (กรุงเทพมหานคร) — views/location/_form.php:103-104 */
const DEFAULT_POSITION: [number, number] = [13.7563309, 100.5017651]
const SEARCH_MIN_LENGTH = 2
const SEARCH_DEBOUNCE_MS = 400

const { loadLeaflet, createBasemap, createPinIcon } = useDltMap()

const mapContainer = ref<HTMLDivElement | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const basemapFailed = ref(false)
const locating = ref(false)

let map: Leaflet.Map | null = null
let marker: Leaflet.Marker | null = null

// ---- กล่องค้นหาสถานที่ (UInputMenu ค้นหาฝั่ง server) ----
const searchTerm = ref('')
const results = shallowRef<LandmarkHit[]>([])
/** ผลลัพธ์ที่เลือกล่าสุด — ให้ช่องค้นหาแสดงชื่อสถานที่ที่เลือกไว้ */
const picked = shallowRef<LandmarkHit | undefined>(undefined)
const searching = ref(false)
const searchMessage = ref('')
const searchAvailable = ref(true)
let searchTimer: ReturnType<typeof setTimeout> | null = null
let searchSeq = 0

function currentPosition(): [number, number] {
  return props.lat !== null && props.lng !== null ? [props.lat, props.lng] : DEFAULT_POSITION
}

function setPosition(lat: number, lng: number) {
  emit('update:lat', Number(lat.toFixed(7)))
  emit('update:lng', Number(lng.toFixed(7)))
}

function moveTo(lat: number, lng: number, zoom = 17) {
  marker?.setLatLng([lat, lng])
  map?.setView([lat, lng], Math.max(zoom, map.getZoom()))
  setPosition(lat, lng)
}

async function runSearch(q: string) {
  const seq = ++searchSeq
  searching.value = true
  searchMessage.value = ''

  try {
    const res = await $fetch<{ results: LandmarkHit[] }>('/api/gis/landmarks', {
      query: { q, limit: 10 },
    })

    // ผลของคำค้นเก่าที่ตอบกลับช้ากว่า ต้องไม่ทับผลของคำค้นล่าสุด
    if (seq !== searchSeq) return

    results.value = res.results
    if (res.results.length === 0) searchMessage.value = 'ไม่พบสถานที่ที่ตรงกับคำค้น'
  } catch (err) {
    if (seq !== searchSeq) return

    const statusCode = (err as { statusCode?: number }).statusCode
    results.value = []

    if (statusCode === 503) {
      searchAvailable.value = false
    } else if (statusCode === 429) {
      searchMessage.value = 'ค้นหาบ่อยเกินไป กรุณารอสักครู่'
    } else {
      searchMessage.value = 'ค้นหาสถานที่ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
    }
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

watch(searchTerm, (value) => {
  if (searchTimer) clearTimeout(searchTimer)

  const q = value.trim()

  // ช่องค้นหาแสดงชื่อที่เลือกไว้แล้ว — ไม่ต้องค้นซ้ำ
  if (picked.value && q === picked.value.name) return

  if (q.length < SEARCH_MIN_LENGTH) {
    searchSeq++
    searching.value = false
    searchMessage.value = ''
    return
  }

  searchTimer = setTimeout(() => runSearch(q), SEARCH_DEBOUNCE_MS)
})

function selectResult(hit: LandmarkHit | undefined) {
  if (!hit) return
  picked.value = hit
  if (searchTimer) clearTimeout(searchTimer)
  searchSeq++
  searching.value = false
  moveTo(hit.lat, hit.lng)
  emit('update:placeName', hit.name)
}

const searchEmptyText = computed(() => {
  if (searchTerm.value.trim().length < SEARCH_MIN_LENGTH) return 'พิมพ์ชื่อสถานที่หรือถนนอย่างน้อย 2 ตัวอักษร'
  if (searching.value) return 'กำลังค้นหา…'
  return searchMessage.value || 'ไม่พบสถานที่ที่ตรงกับคำค้น'
})

// ---- แผนที่ ----
async function initMap() {
  let L: typeof Leaflet

  try {
    L = await loadLeaflet()
  } catch (err) {
    status.value = 'error'
    errorMessage.value = `โหลดแผนที่ไม่สำเร็จ: ${(err as Error).message}`
    return
  }

  if (!mapContainer.value) return

  const position = currentPosition()

  map = L.map(mapContainer.value, {
    center: position,
    zoom: props.lat !== null ? 17 : 12,
  })

  createBasemap(L, () => {
    basemapFailed.value = true
  }).addTo(map)

  L.control.scale({ imperial: false }).addTo(map)

  marker = L.marker(position, {
    icon: createPinIcon(L),
    draggable: !props.disabled,
    autoPan: true,
    title: 'ลากหมุดไปยังตำแหน่งของสถานตรวจสภาพรถ',
    keyboard: false,
  }).addTo(map)

  marker.on('dragend', () => {
    const p = marker!.getLatLng()
    setPosition(p.lat, p.lng)
  })

  // คลิกบนแผนที่เพื่อย้ายหมุด — สะดวกกว่าการลากบนจอเล็ก
  map.on('click', (e: Leaflet.LeafletMouseEvent) => {
    if (props.disabled) return
    marker!.setLatLng(e.latlng)
    setPosition(e.latlng.lat, e.latlng.lng)
  })

  status.value = 'ready'

  await nextTick()
  map.invalidateSize()
}

/** ย้ายหมุดไปยังตำแหน่งปัจจุบันของผู้ใช้ */
function useMyLocation() {
  if (!navigator.geolocation) return

  locating.value = true
  errorMessage.value = ''

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false
      moveTo(pos.coords.latitude, pos.coords.longitude)
    },
    () => {
      locating.value = false
      errorMessage.value =
        'ไม่สามารถอ่านตำแหน่งปัจจุบันได้ กรุณาอนุญาตการเข้าถึงตำแหน่งในเบราว์เซอร์'
    },
    { enableHighAccuracy: true, timeout: 10_000 },
  )
}

onMounted(initMap)

// แถบข้างพับ/ขยาย หรือหน้าต่างเปลี่ยนขนาด — Leaflet ต้องคำนวณขนาดใหม่ ไม่งั้น tile ขาดเป็นช่อง
useResizeObserver(mapContainer, () => {
  map?.invalidateSize({ debounceMoveend: true })
})

// ซิงก์เมื่อค่าถูกแก้จากช่องกรอกตัวเลขโดยตรง
watch(
  () => [props.lat, props.lng] as const,
  ([lat, lng]) => {
    if (status.value !== 'ready' || !marker || !map || lat === null || lng === null) return

    const p = marker.getLatLng()

    if (Math.abs(p.lat - lat) < 1e-7 && Math.abs(p.lng - lng) < 1e-7) return

    marker.setLatLng([lat, lng])
    map.setView([lat, lng], map.getZoom())
  },
)

watch(
  () => props.disabled,
  (disabled) => {
    if (!marker?.dragging) return
    if (disabled) marker.dragging.disable()
    else marker.dragging.enable()
  },
)

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
  map?.off()
  map?.remove()
  map = null
  marker = null
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-end gap-2">
      <UFormField
        v-if="searchAvailable"
        label="ค้นหาสถานที่ (ข้อมูล NOSTRA ของกรม)"
        class="min-w-0 flex-1"
      >
        <UInputMenu
          v-model="picked"
          v-model:search-term="searchTerm"
          :items="results"
          label-key="name"
          description-key="street"
          ignore-filter
          :loading="searching"
          :disabled="disabled"
          icon="i-lucide-search"
          placeholder="พิมพ์ชื่อสถานที่หรือถนน แล้วเลือกจากรายการ"
          class="w-full"
          @update:model-value="selectResult"
        >
          <template #empty>
            <span class="text-muted">{{ searchEmptyText }}</span>
          </template>
        </UInputMenu>
      </UFormField>

      <UButton
        icon="i-lucide-locate-fixed"
        :label="locating ? 'กำลังหาตำแหน่ง…' : 'ใช้ตำแหน่งปัจจุบัน'"
        color="neutral"
        variant="outline"
        :loading="locating"
        :disabled="disabled"
        @click="useMyLocation"
      />
    </div>

    <p class="text-xs text-muted">ลากหมุดหรือคลิกบนแผนที่เพื่อกำหนดตำแหน่งของสถานตรวจสภาพรถ</p>

    <UAlert
      v-if="status === 'error'"
      color="error"
      variant="subtle"
      icon="i-lucide-map-pin-off"
      :title="errorMessage"
      :style="{ minHeight: height }"
    />

    <div v-else class="dlt-map relative overflow-hidden rounded-lg border border-default">
      <div
        v-if="status === 'loading'"
        class="absolute inset-0 z-[1000] flex items-center justify-center gap-2 bg-default/80 text-muted"
      >
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
        กำลังโหลดแผนที่…
      </div>

      <UBadge
        v-if="basemapFailed"
        color="error"
        variant="solid"
        class="absolute left-1/2 top-3 z-[1000] -translate-x-1/2"
        role="status"
      >
        โหลดแผนที่ฐานจาก DLT GIS Center ไม่สำเร็จบางส่วน
      </UBadge>

      <!-- ขนาดอยู่ที่ wrapper — element ที่ส่งให้ Leaflet ต้องไม่มี binding แบบ dynamic -->
      <div :style="{ height }">
        <div ref="mapContainer" class="h-full w-full" />
      </div>
    </div>

    <p v-if="status === 'ready' && errorMessage" class="text-xs text-error">
      {{ errorMessage }}
    </p>
  </div>
</template>
