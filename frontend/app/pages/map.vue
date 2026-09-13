<script setup lang="ts">
import type { InspectionMapPoint } from '#shared/schemas/inspection'

/**
 * M-4 — หน้าแผนที่สาธารณะ
 * แทน `views/inspection/all-map.php` + `InspectionController::actionAllMap()`
 *
 * กฎข้อ 4: ใช้ `useFetch()` ในหน้า
 */

useHead({ title: 'แผนที่สถานตรวจสภาพรถ (ตรอ.)' })

/** USelect ไม่รับค่าว่าง '' เป็นตัวเลือก จึงใช้ค่า ALL แทน "ทั้งหมด" */
const ALL = '__all__'

const filters = reactive({ province: ALL, type_check: ALL, q: '' })

/** ค่าที่ยืนยันแล้ว — เปลี่ยนเมื่อกดค้นหาเท่านั้น ไม่ยิง API ทุกครั้งที่พิมพ์ */
const applied = ref({ province: '', type_check: '', q: '' })

// รายชื่อจังหวัดมีไม่ถึงร้อยรายการ โหลดตอน SSR ได้ ทำให้ตัวกรองใช้งานได้ทันทีที่หน้าแสดง
const { data: provinceData } = await useFetch('/api/inspections/provinces')

/**
 * จุดบนแผนที่โหลดฝั่ง client เท่านั้น (`server: false`)
 *
 * เหตุผล: ข้อมูลมี 4,280 จุด ถ้าดึงตอน SSR จะถูกฝังลงใน payload ของหน้า
 * ทำให้ HTML โตเป็น ~1.3 MB ทั้งที่ตัวแผนที่ต้องรอ Leaflet โหลดฝั่ง client ก่อนอยู่ดี
 * และวาดหมุดแค่ 500 จุดที่อยู่ในกรอบที่มองเห็น
 */
const { data, pending, error, refresh } = await useFetch<{
  points: InspectionMapPoint[]
  count: number
}>('/api/inspections/map', {
  query: applied,
  server: false,
  lazy: true,
})

const points = computed(() => data.value?.points ?? [])

/** ตัวเลือกจากเซิร์ฟเวอร์เรียงและตั้งป้ายไว้แล้ว — กรุงเทพฯ (ทุกเขต) ขึ้นก่อน */
const provinceItems = computed(() => [
  { label: 'ทุกจังหวัด', value: ALL },
  ...(provinceData.value?.provinces ?? []),
])

/** ตัวเลือกประเภทที่รับตรวจ — ดึงจากชุดข้อมูลที่โหลดมาแล้ว ไม่ต้องยิง API เพิ่ม */
const typeCheckItems = computed(() => [
  { label: 'ทุกประเภท', value: ALL },
  ...[...new Set(points.value.map((p) => p.type_check).filter((t): t is string => !!t))]
    .sort()
    .map((type) => ({ label: type, value: type })),
])

function applyFilters() {
  applied.value = {
    province: filters.province === ALL ? '' : filters.province,
    type_check: filters.type_check === ALL ? '' : filters.type_check,
    q: filters.q,
  }
}

/** จุดที่คลิกบนแผนที่ — เปิดหน้าต่างรายละเอียดพร้อมรูป */
const selectedPoint = ref<InspectionMapPoint | null>(null)
const detailOpen = ref(false)

function onSelectPoint(point: InspectionMapPoint) {
  selectedPoint.value = point
  detailOpen.value = true
}

function resetFilters() {
  filters.province = ALL
  filters.type_check = ALL
  filters.q = ''
  applied.value = { province: '', type_check: '', q: '' }
}
</script>

<template>
  <AppPage id="map" title="แผนที่ ตรอ." icon="i-lucide-map">
    <template #right>
      <UBadge
        v-if="!pending && !error"
        color="primary"
        variant="subtle"
        size="lg"
        :label="`พบ ${points.length.toLocaleString('th-TH')} แห่ง`"
      />
      <UTooltip text="โหลดข้อมูลใหม่">
        <UButton
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="ghost"
          square
          aria-label="โหลดข้อมูลใหม่"
          :loading="pending"
          @click="refresh()"
        />
      </UTooltip>
    </template>

    <template #toolbar>
      <p class="py-1 text-sm text-muted">
        ค้นหาสถานตรวจสภาพรถเอกชนที่ได้รับอนุญาตจากกรมการขนส่งทางบก
      </p>
    </template>

    <FilterBar :pending="pending" @search="applyFilters" @reset="resetFilters">
      <UFormField label="จังหวัด" class="w-full sm:w-52">
        <USelectMenu
          v-model="filters.province"
          :items="provinceItems"
          value-key="value"
          :search-input="{ placeholder: 'พิมพ์ชื่อจังหวัด…' }"
          :ui="{ content: 'min-w-72' }"
          class="w-full"
        />
      </UFormField>

      <UFormField label="ประเภทที่รับตรวจ" class="w-full sm:w-72">
        <USelect v-model="filters.type_check" :items="typeCheckItems" class="w-full" />
      </UFormField>

      <UFormField label="ชื่อสถาน / ที่อยู่" class="w-full sm:w-64">
        <UInput
          v-model="filters.q"
          type="search"
          icon="i-lucide-search"
          placeholder="เช่น ตรอ. คลองหลวง"
          class="w-full"
        />
      </UFormField>
    </FilterBar>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      title="ไม่สามารถโหลดข้อมูลแผนที่ได้"
      description="กรุณาลองใหม่อีกครั้ง"
    />

    <InspectionMap
      :points="points"
      :selected-id="detailOpen ? selectedPoint?.id ?? null : null"
      height="520px"
      @select="onSelectPoint"
    />

    <InspectionDetailModal v-model:open="detailOpen" :point="selectedPoint" />
  </AppPage>
</template>
