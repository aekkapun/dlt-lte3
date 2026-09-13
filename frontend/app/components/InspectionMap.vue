<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import type * as Leaflet from 'leaflet'
import type { InspectionMapPoint } from '#shared/schemas/inspection'

/**
 * M-4 — แผนที่สถานตรวจสภาพรถ บนแผนที่ฐานของกรม (DLT GIS Center)
 *
 * แทน `views/inspection/all-map.php` (และ `find.php` ซึ่งเป็นไฟล์เดียวกันเกือบทั้งหมด)
 *
 * ความต่างที่สำคัญจากระบบเดิม:
 *  - ใช้ Leaflet + NOSTRA basemap ของกรม แทน Google Maps — ไม่มี API key ฝั่ง client
 *  - เนื้อหาใน popup สร้างด้วย DOM API และ `textContent`
 *    ไม่ใช่การต่อ string เป็น HTML → ไม่มีทางเกิด XSS ได้เลย (แก้ Phase 0 SEC-5 ที่ต้นเหตุ)
 *  - แสดงหมุดเฉพาะจุดที่อยู่ในกรอบแผนที่ปัจจุบัน สูงสุด `maxMarkers` จุด
 *    ของเดิมสร้าง marker ทุกแถวพร้อมกันตั้งแต่ฝั่ง server (~4,000 จุด) ทำให้หน้าค้าง
 */

const props = withDefaults(
  defineProps<{
    points: readonly InspectionMapPoint[]
    height?: string
    /** จำนวนหมุดสูงสุดที่วาดพร้อมกัน */
    maxMarkers?: number
  }>(),
  {
    height: '640px',
    maxMarkers: 500,
  },
)

/** ศูนย์กลางเริ่มต้น — ค่าเดียวกับระบบเดิม (views/inspection/all-map.php:22) */
const DEFAULT_CENTER: [number, number] = [14.1868722, 100.8088285]
const DEFAULT_ZOOM = 10

const { loadLeaflet, createBasemap } = useDltMap()

const container = ref<HTMLDivElement | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const basemapFailed = ref(false)
const visibleCount = ref(0)
const truncated = ref(false)

let L: typeof Leaflet | null = null
let map: Leaflet.Map | null = null
let markerLayer: Leaflet.LayerGroup | null = null
let renderer: Leaflet.Canvas | null = null

/** หมุดที่วาดอยู่ — เก็บตามวัตถุของจุด เพื่อไม่ต้องลบแล้ววาดใหม่ทุกครั้งที่เลื่อนแผนที่ */
const drawn = new Map<InspectionMapPoint, Leaflet.CircleMarker>()

/** สร้างเนื้อหา popup ด้วย DOM — ไม่มีการต่อ HTML จากข้อมูลผู้ใช้ */
function buildInfoContent(point: InspectionMapPoint): HTMLElement {
  const root = document.createElement('div')
  root.className = 'max-w-xs space-y-1'

  const title = document.createElement('h3')
  title.className = 'font-semibold text-base'
  title.textContent = point.name ?? '(ไม่ระบุชื่อ)'
  root.appendChild(title)

  const rows: Array<[string, string | null]> = [
    ['ที่อยู่', point.address || null],
    ['ประเภทที่ตรวจ', point.type_check],
    ['โทร', point.tel],
  ]

  for (const [label, value] of rows) {
    if (!value) continue
    const p = document.createElement('p')
    p.className = 'm-0'
    const strong = document.createElement('strong')
    strong.textContent = `${label}: `
    p.appendChild(strong)
    p.appendChild(document.createTextNode(value))
    root.appendChild(p)
  }

  // ลิงก์นำทางยังชี้ไป Google Maps เพราะ GIS Center ไม่มีบริการนำทาง
  const link = document.createElement('a')
  link.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${point.lat},${point.lng}`)}`
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.className = 'inline-block mt-2 font-semibold text-(--ui-primary) underline'
  link.textContent = 'นำทางไปยังสถานที่นี้'
  root.appendChild(link)

  return root
}

function createMarker(point: InspectionMapPoint): Leaflet.CircleMarker {
  const marker = L!.circleMarker([point.lat, point.lng], {
    renderer: renderer!,
    radius: 7,
    color: '#ffffff',
    weight: 2,
    fillColor: '#6d28d9',
    fillOpacity: 0.9,
  })

  marker.bindTooltip(point.name ?? '', { direction: 'top', offset: [0, -6] })
  marker.bindPopup(() => buildInfoContent(point), { maxWidth: 320 })

  return marker
}

/** วาดเฉพาะจุดที่อยู่ในกรอบแผนที่ปัจจุบัน — เพิ่ม/ลบเฉพาะส่วนที่เปลี่ยน */
function renderVisibleMarkers() {
  if (!map || !markerLayer) return

  const bounds = map.getBounds().pad(0.1)
  const candidates = props.points.filter((p) => bounds.contains([p.lat, p.lng]))

  truncated.value = candidates.length > props.maxMarkers
  const shown = new Set(candidates.slice(0, props.maxMarkers))
  visibleCount.value = shown.size

  for (const [point, marker] of drawn) {
    // หมุดที่เปิด popup อยู่ต้องคงไว้ ไม่งั้น popup จะปิดเองตอนแผนที่เลื่อนตาม autoPan
    if (!shown.has(point) && !marker.isPopupOpen()) {
      markerLayer.removeLayer(marker)
      drawn.delete(point)
    }
  }

  for (const point of shown) {
    if (drawn.has(point)) continue
    const marker = createMarker(point)
    markerLayer.addLayer(marker)
    drawn.set(point, marker)
  }
}

function clearMarkers() {
  markerLayer?.clearLayers()
  drawn.clear()
}

/** ขยายมุมมองให้ครอบคลุมทุกจุดที่มี */
function fitToPoints() {
  if (!map || !L || props.points.length === 0) return

  if (props.points.length === 1) {
    map.setView([props.points[0]!.lat, props.points[0]!.lng], 16)
    return
  }

  const bounds = L.latLngBounds(props.points.map((p) => [p.lat, p.lng] as [number, number]))
  map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 })
}

async function initMap() {
  try {
    L = await loadLeaflet()
  } catch (err) {
    status.value = 'error'
    errorMessage.value = `โหลดแผนที่ไม่สำเร็จ: ${(err as Error).message}`
    return
  }

  if (!container.value) return

  map = L.map(container.value, {
    center: DEFAULT_CENTER,
    zoom: DEFAULT_ZOOM,
    preferCanvas: true,
  })

  createBasemap(L, () => {
    basemapFailed.value = true
  }).addTo(map)

  L.control.scale({ imperial: false }).addTo(map)

  // วาดหมุดหลายร้อยจุดบน canvas เดียว เร็วกว่าสร้าง DOM element ต่อจุด
  renderer = L.canvas({ padding: 0.5 })
  markerLayer = L.layerGroup().addTo(map)

  map.on('moveend', renderVisibleMarkers)

  status.value = 'ready'

  await nextTick()
  map.invalidateSize()

  fitToPoints()
  renderVisibleMarkers()
}

onMounted(initMap)

// แถบข้างพับ/ขยาย หรือหน้าต่างเปลี่ยนขนาด — Leaflet ต้องคำนวณขนาดใหม่ ไม่งั้น tile ขาดเป็นช่อง
useResizeObserver(container, () => {
  map?.invalidateSize({ debounceMoveend: true })
})

watch(
  () => props.points,
  () => {
    if (status.value !== 'ready') return
    clearMarkers()
    fitToPoints()
    renderVisibleMarkers()
  },
)

onBeforeUnmount(() => {
  map?.off()
  map?.remove()
  map = null
  markerLayer = null
  drawn.clear()
})
</script>

<template>
  <UAlert
    v-if="status === 'error'"
    color="error"
    variant="subtle"
    icon="i-lucide-map-pin-off"
    :title="errorMessage"
  />

  <div v-else class="dlt-map relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-default">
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
    <div class="min-h-0 flex-1" :style="{ minHeight: height }">
      <div ref="container" class="h-full w-full" />
    </div>

    <p class="flex flex-wrap items-center gap-x-2 border-t border-default bg-elevated/40 px-4 py-2 text-xs text-muted">
      <span>
        แสดง {{ visibleCount.toLocaleString('th-TH') }} จุด
        จากทั้งหมด {{ points.length.toLocaleString('th-TH') }} จุด
      </span>
      <span v-if="truncated" class="text-warning">
        · มีจุดในกรอบนี้มากกว่าที่แสดงได้ กรุณาขยายแผนที่เข้าเพื่อดูให้ครบ
      </span>
    </p>
  </div>
</template>
