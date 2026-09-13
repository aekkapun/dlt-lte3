<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import type * as Leaflet from 'leaflet'
import type { LandmarkHit } from '#shared/gis'
import { isInThailand, isLegacyDefaultCoords, parseCoordinates } from '#shared/coords'

/**
 * M-6 — ปักหมุดตำแหน่ง ตรอ. บนแผนที่ของกรม (DLT GIS Center)
 *
 * แทน `pigolab\locationpicker\CoordinatesPicker` ใน `views/location/_form.php:78-114`
 *
 * วิธีปักหมุด (เลือกได้ตามสะดวก):
 *  1. คลิกบนแผนที่ หรือลากหมุด
 *  2. เลื่อนแผนที่ให้เป้ากลางจออยู่ตรงร้าน แล้วกด "ปักหมุดตรงกลาง" — สะดวกบนมือถือ
 *  3. ค้นหาชื่อสถานที่จากข้อมูล NOSTRA ของกรม
 *  4. วางพิกัดหรือลิงก์ Google Maps
 *  5. ใช้ตำแหน่งปัจจุบันของอุปกรณ์
 */

const props = withDefaults(
  defineProps<{
    lat: number | null
    lng: number | null
    /** ชื่อสถานที่ — เติมให้อัตโนมัติเมื่อเลือกผลการค้นหา */
    placeName?: string
    height?: string
    disabled?: boolean
  }>(),
  { placeName: '', height: '420px', disabled: false },
)

const emit = defineEmits<{
  'update:lat': [value: number | null]
  'update:lng': [value: number | null]
  'update:placeName': [value: string]
}>()

/** มุมมองเริ่มต้นเมื่อยังไม่มีหมุด — เห็นทั้งประเทศ */
const OVERVIEW_CENTER: [number, number] = [13.7563309, 100.5017651]
const OVERVIEW_ZOOM = 6
const PIN_ZOOM = 17
const SEARCH_MIN_LENGTH = 2
const SEARCH_DEBOUNCE_MS = 400

const { loadLeaflet, createBasemap, createPinIcon } = useDltMap()
const toast = useNotify()

const mapContainer = ref<HTMLDivElement | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const basemapFailed = ref(false)
const locating = ref(false)
const fullscreen = ref(false)
const coordInput = ref('')

let L: typeof Leaflet | null = null
let map: Leaflet.Map | null = null
let marker: Leaflet.Marker | null = null

const hasPin = computed(() => props.lat !== null && props.lng !== null)
const legacyPin = computed(() => isLegacyDefaultCoords(props.lat, props.lng))
const outsideThailand = computed(
  () => hasPin.value && !isInThailand(props.lat as number, props.lng as number),
)

// ---- ปักหมุด ----
function emitPosition(lat: number, lng: number) {
  emit('update:lat', Number(lat.toFixed(7)))
  emit('update:lng', Number(lng.toFixed(7)))
}

function ensureMarker(lat: number, lng: number): Leaflet.Marker {
  if (marker) {
    marker.setLatLng([lat, lng])
    return marker
  }

  marker = L!.marker([lat, lng], {
    icon: createPinIcon(L!),
    draggable: !props.disabled,
    autoPan: true,
    title: 'ลากหมุดไปยังตำแหน่งของสถานตรวจสภาพรถ',
    keyboard: false,
  }).addTo(map!)

  marker.on('dragend', () => {
    const p = marker!.getLatLng()
    emitPosition(p.lat, p.lng)
  })

  return marker
}

function placePin(lat: number, lng: number, options: { fly?: boolean; zoom?: number } = {}) {
  if (!map || props.disabled) return
  ensureMarker(lat, lng)
  emitPosition(lat, lng)

  if (options.fly) {
    map.flyTo([lat, lng], Math.max(options.zoom ?? PIN_ZOOM, map.getZoom()), { duration: 0.6 })
  }
}

function pinAtCenter() {
  if (!map) return
  const c = map.getCenter()
  placePin(c.lat, c.lng)
  if (map.getZoom() < 15) toast.info('ปักหมุดแล้ว', 'ซูมเข้าใกล้ขึ้นเพื่อความแม่นยำ')
}

function clearPin() {
  marker?.remove()
  marker = null
  emit('update:lat', null)
  emit('update:lng', null)
}

function applyPastedCoords() {
  const parsed = parseCoordinates(coordInput.value)

  if (!parsed) {
    toast.warning('อ่านพิกัดไม่ได้', 'วางในรูปแบบ 13.7563, 100.5018 หรือลิงก์จาก Google Maps')
    return
  }

  placePin(parsed.lat, parsed.lng, { fly: true })
  coordInput.value = ''

  if (!isInThailand(parsed.lat, parsed.lng)) {
    toast.warning('พิกัดอยู่นอกประเทศไทย', 'ตรวจสอบว่าไม่ได้สลับละติจูดกับลองจิจูด')
  }
}

/** วางข้อความในช่องพิกัด — ปักหมุดทันทีถ้าอ่านได้ ไม่ต้องกดปุ่ม */
function onCoordPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text') ?? ''
  if (!parseCoordinates(text)) return
  event.preventDefault()
  coordInput.value = text
  applyPastedCoords()
}

function useMyLocation() {
  if (!navigator.geolocation) {
    toast.warning('อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง')
    return
  }

  locating.value = true

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      locating.value = false
      placePin(pos.coords.latitude, pos.coords.longitude, { fly: true })
      if (pos.coords.accuracy > 50) {
        toast.info(
          'ตำแหน่งอาจคลาดเคลื่อน',
          `ความแม่นยำประมาณ ${Math.round(pos.coords.accuracy)} เมตร — ลากหมุดปรับได้`,
        )
      }
    },
    () => {
      locating.value = false
      toast.error('อ่านตำแหน่งไม่ได้', 'กรุณาอนุญาตการเข้าถึงตำแหน่งในเบราว์เซอร์')
    },
    { enableHighAccuracy: true, timeout: 10_000 },
  )
}

defineShortcuts({
  escape: () => {
    if (fullscreen.value) fullscreen.value = false
  },
})

// ---- ค้นหาสถานที่ (NOSTRA) ----
const searchTerm = ref('')
const results = shallowRef<LandmarkHit[]>([])
const picked = shallowRef<LandmarkHit | undefined>(undefined)
const searching = ref(false)
const searchMessage = ref('')
const searchAvailable = ref(true)
let searchTimer: ReturnType<typeof setTimeout> | null = null
let searchSeq = 0

async function runSearch(q: string) {
  const seq = ++searchSeq
  searching.value = true
  searchMessage.value = ''

  try {
    const res = await $fetch<{ results: LandmarkHit[] }>('/api/gis/landmarks', {
      query: { q, limit: 10 },
    })
    if (seq !== searchSeq) return
    results.value = res.results
    if (!res.results.length) searchMessage.value = 'ไม่พบสถานที่ที่ตรงกับคำค้น'
  } catch (err) {
    if (seq !== searchSeq) return
    results.value = []
    const code = (err as { statusCode?: number }).statusCode
    if (code === 503) searchAvailable.value = false
    else searchMessage.value = code === 429 ? 'ค้นหาบ่อยเกินไป กรุณารอสักครู่' : 'ค้นหาสถานที่ไม่สำเร็จ'
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

watch(searchTerm, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = value.trim()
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
  placePin(hit.lat, hit.lng, { fly: true })
  emit('update:placeName', hit.name)
}

const searchEmptyText = computed(() => {
  if (searchTerm.value.trim().length < SEARCH_MIN_LENGTH) {
    return 'พิมพ์ชื่อสถานที่หรือถนนอย่างน้อย 2 ตัวอักษร'
  }
  if (searching.value) return 'กำลังค้นหา…'
  return searchMessage.value || 'ไม่พบสถานที่ที่ตรงกับคำค้น'
})

// ---- แผนที่ ----
async function initMap() {
  try {
    L = await loadLeaflet()
  } catch (err) {
    status.value = 'error'
    errorMessage.value = `โหลดแผนที่ไม่สำเร็จ: ${(err as Error).message}`
    return
  }

  if (!mapContainer.value) return

  const start: [number, number] = hasPin.value ? [props.lat!, props.lng!] : OVERVIEW_CENTER

  map = L.map(mapContainer.value, {
    center: start,
    zoom: hasPin.value && !legacyPin.value ? PIN_ZOOM : OVERVIEW_ZOOM,
    zoomControl: false,
  })

  L.control.zoom({ position: 'bottomright' }).addTo(map)
  createBasemap(L, () => (basemapFailed.value = true)).addTo(map)
  L.control.scale({ imperial: false }).addTo(map)

  if (hasPin.value) ensureMarker(props.lat!, props.lng!)

  map.on('click', (e: Leaflet.LeafletMouseEvent) => {
    placePin(e.latlng.lat, e.latlng.lng)
  })

  status.value = 'ready'
  await nextTick()
  map.invalidateSize()
}

onMounted(initMap)

useResizeObserver(mapContainer, () => {
  map?.invalidateSize({ debounceMoveend: true })
})

// ค่าถูกแก้จากช่องละติจูด/ลองจิจูดโดยตรง
watch(
  () => [props.lat, props.lng] as const,
  ([lat, lng]) => {
    if (status.value !== 'ready' || !map) return

    if (lat === null || lng === null) {
      marker?.remove()
      marker = null
      return
    }

    const current = marker?.getLatLng()
    if (current && Math.abs(current.lat - lat) < 1e-7 && Math.abs(current.lng - lng) < 1e-7) return

    ensureMarker(lat, lng)
    if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 15))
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

watch(fullscreen, async () => {
  await nextTick()
  map?.invalidateSize()
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
  map?.off()
  map?.remove()
  map = null
  marker = null
})
</script>

<template>
  <div class="flex flex-col gap-3" :class="fullscreen ? 'fixed inset-0 z-[70] bg-default p-3 sm:p-4' : ''">
    <!-- ค้นหา / วางพิกัด -->
    <div class="flex flex-wrap items-center gap-2">
      <UInputMenu
        v-if="searchAvailable"
        v-model="picked"
        v-model:search-term="searchTerm"
        :items="results"
        label-key="name"
        description-key="street"
        ignore-filter
        :loading="searching"
        :disabled="disabled"
        icon="i-lucide-search"
        placeholder="ค้นหาชื่อสถานที่หรือถนน (NOSTRA)"
        class="min-w-0 flex-1 basis-64"
        @update:model-value="selectResult"
      >
        <template #empty>
          <span class="text-muted">{{ searchEmptyText }}</span>
        </template>
      </UInputMenu>

      <!-- ไม่ใช้ <form> เพราะคอมโพเนนต์นี้อยู่ในฟอร์มหลัก — form ซ้อนกันจะทำให้ Enter ไปบันทึกฟอร์มหลักแทน -->
      <div class="flex min-w-0 flex-1 basis-56 gap-1">
        <UInput
          v-model="coordInput"
          icon="i-lucide-clipboard-paste"
          placeholder="วางพิกัด หรือลิงก์ Google Maps"
          :disabled="disabled"
          class="min-w-0 flex-1"
          @paste="onCoordPaste"
          @keydown.enter.prevent="applyPastedCoords"
        />
        <UButton
          type="button"
          label="ปัก"
          color="neutral"
          variant="outline"
          :disabled="disabled || !coordInput"
          @click="applyPastedCoords"
        />
      </div>
    </div>

    <UAlert
      v-if="status === 'error'"
      color="error"
      variant="subtle"
      icon="i-lucide-map-pin-off"
      :title="errorMessage"
    />

    <div
      v-else
      class="dlt-map relative overflow-hidden rounded-xl border border-default"
      :class="fullscreen ? 'min-h-0 flex-1' : ''"
    >
      <div :style="fullscreen ? { height: '100%' } : { height }">
        <div ref="mapContainer" class="h-full w-full" />
      </div>

      <!-- เป้ากลางจอ -->
      <div class="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center" aria-hidden="true">
        <div class="relative size-8 opacity-70">
          <span class="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-primary" />
          <span class="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-primary" />
          <span
            class="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-default"
          />
        </div>
      </div>

      <div
        v-if="status === 'loading'"
        class="absolute inset-0 z-[1000] flex items-center justify-center gap-2 bg-default/80 text-muted"
      >
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
        กำลังโหลดแผนที่…
      </div>

      <!-- ปุ่มลอยบนแผนที่ -->
      <div class="absolute left-2 top-2 z-[800] flex flex-col gap-1.5">
        <UTooltip :text="fullscreen ? 'ย่อแผนที่ (Esc)' : 'ขยายเต็มจอ'">
          <UButton
            :icon="fullscreen ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2'"
            color="neutral"
            variant="solid"
            square
            class="shadow-md"
            :aria-label="fullscreen ? 'ย่อแผนที่' : 'ขยายแผนที่เต็มจอ'"
            @click="fullscreen = !fullscreen"
          />
        </UTooltip>
        <UTooltip text="ใช้ตำแหน่งปัจจุบัน">
          <UButton
            icon="i-lucide-locate-fixed"
            color="neutral"
            variant="solid"
            square
            class="shadow-md"
            aria-label="ใช้ตำแหน่งปัจจุบัน"
            :loading="locating"
            :disabled="disabled"
            @click="useMyLocation"
          />
        </UTooltip>
      </div>

      <div class="absolute bottom-3 left-1/2 z-[800] -translate-x-1/2">
        <UButton
          icon="i-lucide-map-pin-plus"
          label="ปักหมุดตรงกลาง"
          class="rounded-full shadow-lg"
          :disabled="disabled || status !== 'ready'"
          @click="pinAtCenter"
        />
      </div>

      <UBadge
        v-if="basemapFailed"
        color="error"
        variant="solid"
        class="absolute left-1/2 top-3 z-[1000] -translate-x-1/2"
        role="status"
      >
        โหลดแผนที่ฐานไม่สำเร็จบางส่วน
      </UBadge>
    </div>

    <!-- สถานะหมุด -->
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p v-if="hasPin" class="flex items-center gap-1.5 text-default">
        <UIcon name="i-lucide-map-pin" class="size-4 text-primary" />
        <span class="font-mono tabular-nums">{{ lat?.toFixed(6) }}, {{ lng?.toFixed(6) }}</span>
      </p>
      <p v-else class="flex items-center gap-1.5 text-muted">
        <UIcon name="i-lucide-mouse-pointer-click" class="size-4" />
        คลิกบนแผนที่ หรือเลื่อนให้เป้าตรงร้านแล้วกด "ปักหมุดตรงกลาง"
      </p>

      <UButton
        v-if="hasPin"
        label="ล้างหมุด"
        icon="i-lucide-x"
        size="xs"
        color="neutral"
        variant="ghost"
        :disabled="disabled"
        @click="clearPin"
      />
    </div>

    <UAlert
      v-if="legacyPin"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="พิกัดนี้เป็นค่าเริ่มต้นของระบบเดิม"
      description="ตำแหน่งยังไม่ได้ปักจริง (อยู่กลางกรุงเทพฯ) — ค้นหาหรือปักหมุดใหม่ที่ตำแหน่งร้าน"
    />
    <UAlert
      v-else-if="outsideThailand"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="พิกัดอยู่นอกประเทศไทย"
      description="ตรวจสอบว่าไม่ได้สลับละติจูดกับลองจิจูด"
    />
  </div>
</template>
