<script setup lang="ts">
import type { InspectionLocationWithRelations } from '#shared/schemas/inspection-location'
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-6 — รายการสถานตรวจสภาพรถที่เจ้าหน้าที่บันทึกเอง
 * แทน `views/location/index.php` + `LocationController::actionIndex()`
 */

useHead({ title: 'จัดการข้อมูลสถานตรวจสภาพรถ' })

const auth = useAuthStore()
const toast = useNotify()
const { csrf } = useCsrf()

const list = useListQuery<
  InspectionLocationWithRelations,
  { name: string; lic_no: string; loc_code: string; type_check: string }
>({
  endpoint: '/api/inspection-locations',
  defaultFilters: { name: '', lic_no: '', loc_code: '', type_check: '' },
  defaultSort: 'name',
})

const columns: DataTableColumn<InspectionLocationWithRelations>[] = [
  { key: 'name', label: 'ชื่อสถานตรวจสภาพรถ', sortable: true, cellClass: 'font-medium text-highlighted' },
  {
    key: 'locFullDesc',
    label: 'ตำบล อำเภอ จังหวัด',
    format: (row) => row.locFullDesc ?? row.loc_code ?? '—',
  },
  {
    key: 'typeCheckDesc',
    label: 'ประเภทที่รับตรวจ',
    format: (row) => row.typeCheckDesc ?? row.type_check ?? '—',
  },
  {
    key: 'coords',
    label: 'พิกัด',
    cellClass: 'whitespace-nowrap tabular-nums text-muted',
    format: (row) => `${row.lat}, ${row.lng}`,
    badge: (row) =>
      row.lat !== null && row.lng !== null ? null : { label: 'ยังไม่มีพิกัด', color: 'warning' },
  },
  {
    key: 'photoCount',
    label: 'รูปภาพ',
    cellClass: 'text-right tabular-nums w-20',
    format: (row) => `${row.photoCount}`,
  },
]

const canDelete = computed(() => auth.can(PERMISSIONS.LOCATION_DELETE))

const pendingDelete = ref<InspectionLocationWithRelations | null>(null)
const deleting = ref(false)

async function confirmDelete() {
  const target = pendingDelete.value

  if (!target) return

  deleting.value = true

  try {
    const res = await $fetch<{ deletedFiles: number }>(`/api/inspection-locations/${target.id}`, {
      method: 'DELETE',
      headers: { 'csrf-token': csrf },
    })

    toast.success('ลบสำเร็จ', `ลบ ${target.name} และรูปภาพ ${res.deletedFiles} ไฟล์เรียบร้อยแล้ว`)

    pendingDelete.value = null
    await list.load()
  } catch (err) {
    toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบข้อมูลได้'))
  } finally {
    deleting.value = false
  }
}

onMounted(() => list.load())
</script>

<template>
  <AppPage id="locations" title="จัดการข้อมูล ตรอ." icon="i-lucide-building-2">
    <template #right>
      <UButton
        v-if="auth.can(PERMISSIONS.LOCATION_CREATE)"
        to="/locations/new"
        icon="i-lucide-plus"
        label="บันทึกข้อมูลใหม่"
      />
    </template>

    <template #toolbar>
      <p class="py-1 text-sm text-muted">
        <template v-if="auth.officeScoped">
          แสดงเฉพาะพื้นที่ที่สำนักงาน {{ auth.user?.offLocDesc ?? auth.user?.offLocCode }} รับผิดชอบ
        </template>
        <template v-else>แสดงข้อมูลทุกพื้นที่</template>
        <template v-if="!canDelete">
          · การลบข้อมูลสงวนไว้สำหรับหัวหน้างานขึ้นไป เนื่องจากจะลบรูปภาพทั้งหมดไปพร้อมกัน
        </template>
      </p>
    </template>

    <FilterBar :pending="list.pending.value" @search="list.search()" @reset="list.resetFilters()">
      <UFormField label="ชื่อสถานตรวจสภาพรถ" class="w-full sm:w-64">
        <UInput v-model="list.filters.name" icon="i-lucide-search" class="w-full" />
      </UFormField>
      <UFormField label="เลขที่ใบอนุญาต" class="w-40">
        <UInput v-model="list.filters.lic_no" />
      </UFormField>
      <UFormField label="รหัสพื้นที่" class="w-32">
        <UInput v-model="list.filters.loc_code" />
      </UFormField>
      <UFormField label="ประเภทที่รับตรวจ" class="w-32">
        <UInput v-model="list.filters.type_check" />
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
      :removable="canDelete"
      @sort-change="list.toggleSort"
      @page-change="list.goToPage"
      @edit="navigateTo(`/locations/${$event.id}`)"
      @remove="pendingDelete = $event"
    />

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="ยืนยันการลบ"
      :message="`ต้องการลบ ${pendingDelete?.name ?? ''} พร้อมรูปภาพ ${pendingDelete?.photoCount ?? 0} ไฟล์ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`"
      confirm-label="ลบ"
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />
  </AppPage>
</template>
