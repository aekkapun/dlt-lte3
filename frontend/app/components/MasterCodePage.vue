<script setup lang="ts">
import type { MasterCode, MasterCodeInput } from '#shared/schemas/master-code'

/**
 * หน้าจัดการ master code แบบใช้ซ้ำได้
 *
 * แทน `views/type-check/index.php` + `_columns.php` + `_form.php` + `view.php`
 * และคู่แฝดของมันใน `views/open-time/` ซึ่งเหมือนกันทุกบรรทัด (Phase 0 DUP-2)
 */

const props = defineProps<{
  /** id ของ dashboard panel */
  panelId: string
  /** base path ของ API เช่น '/api/type-checks' */
  endpoint: string
  /** ชื่อสั้นที่ใช้ในข้อความ เช่น 'ประเภทรถที่รับตรวจสภาพ' */
  label: string
  /** หัวเรื่องเต็มของหน้า */
  heading: string
  icon?: string
}>()

const crud = useMasterCodeCrud({ endpoint: props.endpoint, label: props.label })

const columns: DataTableColumn<MasterCode>[] = [
  { key: 'code', label: 'รหัส', sortable: true, cellClass: 'text-right tabular-nums w-28' },
  { key: 'desc', label: 'คำอธิบาย', sortable: true },
]

const formOpen = ref(false)
const editing = ref<MasterCode | null>(null)

const confirmOpen = ref(false)
const pendingDelete = ref<MasterCode | null>(null)
const confirmBulkOpen = ref(false)

onMounted(() => crud.load())

function openCreate() {
  editing.value = null
  crud.fieldErrors.value = {}
  formOpen.value = true
}

function openEdit(row: MasterCode) {
  editing.value = row
  crud.fieldErrors.value = {}
  formOpen.value = true
}

async function onSubmit(input: MasterCodeInput) {
  const ok = editing.value
    ? await crud.update(editing.value.id, input)
    : await crud.create(input)
  if (ok) formOpen.value = false
}

function askDelete(row: MasterCode) {
  pendingDelete.value = row
  confirmOpen.value = true
}

async function confirmDelete() {
  if (!pendingDelete.value) return
  const ok = await crud.remove(pendingDelete.value.id)
  if (ok) {
    confirmOpen.value = false
    pendingDelete.value = null
  }
}

async function confirmBulkDelete() {
  const ok = await crud.removeSelected()
  if (ok) confirmBulkOpen.value = false
}

const deleteMessage = computed(() => {
  const row = pendingDelete.value
  if (!row) return ''
  return `ต้องการลบ "${row.desc ?? '(ไม่มีคำอธิบาย)'}" (รหัส ${row.code ?? '—'}) ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`
})
</script>

<template>
  <AppPage :id="panelId" :title="label" :icon="icon" :description="heading">
    <template #right>
      <UButton icon="i-lucide-plus" :label="`เพิ่ม${label}`" @click="openCreate" />
    </template>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <FilterBar :pending="crud.pending.value" @search="crud.search()" @reset="crud.resetFilters()">
        <UFormField label="ID" class="w-24">
          <UInput v-model="crud.filters.id" inputmode="numeric" />
        </UFormField>
        <UFormField label="รหัส" class="w-28">
          <UInput v-model="crud.filters.code" inputmode="numeric" />
        </UFormField>
        <UFormField label="คำอธิบาย" class="w-full sm:w-72">
          <UInput v-model="crud.filters.desc" icon="i-lucide-search" placeholder="ค้นหาคำอธิบาย…" />
        </UFormField>
      </FilterBar>

      <UButton
        v-if="crud.selectedIds.value.length"
        label="ลบรายการที่เลือก"
        color="error"
        variant="subtle"
        icon="i-lucide-trash-2"
        @click="confirmBulkOpen = true"
      >
        <template #trailing>
          <UKbd>{{ crud.selectedIds.value.length }}</UKbd>
        </template>
      </UButton>
    </div>

    <UAlert
      v-if="crud.loadError.value"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-x"
      :title="crud.loadError.value"
    />

    <DataTable
      v-model:selected="crud.selectedIds.value"
      :rows="crud.items.value"
      :columns="columns"
      :sort="crud.sort.value"
      :page="crud.page.value"
      :page-count="crud.pageCount.value"
      :total-count="crud.totalCount.value"
      :per-page="crud.perPage.value"
      :pending="crud.pending.value"
      selectable
      @sort-change="crud.toggleSort"
      @page-change="crud.goToPage"
      @edit="openEdit"
      @remove="askDelete"
    />

    <MasterCodeFormModal
      :open="formOpen"
      :model="editing"
      :label="label"
      :server-errors="crud.fieldErrors.value"
      :busy="crud.saving.value"
      @submit="onSubmit"
      @cancel="formOpen = false"
    />

    <ConfirmDialog
      :open="confirmOpen"
      title="ยืนยันการลบ"
      :message="deleteMessage"
      confirm-label="ลบ"
      :busy="crud.saving.value"
      @confirm="confirmDelete"
      @cancel="confirmOpen = false"
    />

    <ConfirmDialog
      :open="confirmBulkOpen"
      title="ยืนยันการลบหลายรายการ"
      :message="`ต้องการลบ ${crud.selectedIds.value.length} รายการที่เลือกใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`"
      confirm-label="ลบทั้งหมด"
      :busy="crud.saving.value"
      @confirm="confirmBulkDelete"
      @cancel="confirmBulkOpen = false"
    />
  </AppPage>
</template>
