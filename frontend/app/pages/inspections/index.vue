<script setup lang="ts">
import type { Inspection } from '#shared/schemas/inspection'
import { provinceLabel } from '#shared/province'

/**
 * M-5 — รายการสถานตรวจสภาพรถ
 * แทน `views/inspection/index.php` + `InspectionController::actionIndex()`
 *
 * ⚠️ หน้านี้เป็นแบบ **อ่านอย่างเดียว** — `vehicle_inspection` เป็นข้อมูลนำเข้า (คำตอบข้อ 11.3)
 */

useHead({ title: 'สถานตรวจสภาพรถ (ตรอ.)' })

const list = useListQuery<
  Inspection,
  { name: string; lic_no: string; type_check: string; province_ab: string }
>({
  endpoint: '/api/inspections',
  defaultFilters: { name: '', lic_no: '', type_check: '', province_ab: '' },
  defaultSort: 'name',
})

// คอลัมน์ตรงกับ views/inspection/_columns.php
const columns: DataTableColumn<Inspection>[] = [
  { key: 'name', label: 'สถานตรวจสภาพรถ', sortable: true, cellClass: 'font-medium text-highlighted' },
  { key: 'lic_no', label: 'เลขที่อนุญาต', sortable: true, cellClass: 'whitespace-nowrap' },
  { key: 'type_check', label: 'ประเภทรถ ที่รับตรวจสภาพ', sortable: true },
  {
    key: 'province_ab',
    label: 'จังหวัด',
    sortable: true,
    cellClass: 'whitespace-nowrap',
    // กรุงเทพฯ ถูกเก็บเป็น "สำนักงานขนส่งเขตพื้นที่N" — แสดงเป็น "กรุงเทพมหานคร เขตพื้นที่ N"
    format: (row) => (row.province_ab ? provinceLabel(row.province_ab) : '—'),
  },
]

onMounted(() => list.load())
</script>

<template>
  <AppPage
    id="inspections"
    title="รายการ ตรอ."
    icon="i-lucide-list"
    description="ข้อมูลสถานตรวจสภาพรถที่ได้รับอนุญาต (อ่านอย่างเดียว) · คลิกหัวคอลัมน์เพื่อเรียงลำดับ"
  >
    <template #right>
      <UButton to="/map" icon="i-lucide-map" label="ดูบนแผนที่" color="neutral" variant="outline" />
    </template>

    <FilterBar :pending="list.pending.value" @search="list.search()" @reset="list.resetFilters()">
      <UFormField label="ชื่อสถานตรวจสภาพรถ" class="w-full sm:w-64">
        <UInput v-model="list.filters.name" icon="i-lucide-search" class="w-full" />
      </UFormField>
      <UFormField label="เลขที่อนุญาต" class="w-40">
        <UInput v-model="list.filters.lic_no" />
      </UFormField>
      <UFormField label="ประเภทรถที่รับตรวจ" class="w-48">
        <UInput v-model="list.filters.type_check" />
      </UFormField>
      <UFormField label="จังหวัด" class="w-40">
        <UInput v-model="list.filters.province_ab" />
      </UFormField>
    </FilterBar>

    <UAlert
      v-if="list.loadError.value"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      :title="list.loadError.value"
    />

    <DataTable
      :rows="list.items.value"
      :columns="columns"
      :sort="list.sort.value"
      :page="list.page.value"
      :page-count="list.pageCount.value"
      :total-count="list.totalCount.value"
      :per-page="list.perPage.value"
      :pending="list.pending.value"
      :actions="false"
      @sort-change="list.toggleSort"
      @page-change="list.goToPage"
    />
  </AppPage>
</template>
