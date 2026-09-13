<script setup lang="ts">
import {
  configInputSchema,
  isAuthCriticalCode,
  type ConfigInput,
  type ConfigItem,
} from '#shared/schemas/config'

/**
 * M-7 — จัดการการตั้งค่าระบบ
 *
 * แทน `ConfigController` ทั้ง controller (view ของมันไม่เคยถูกสร้างขึ้นในระบบเดิม
 * โฟลเดอร์ `views/config/` ไม่มีอยู่ ทุก action จึงล้มเหลว)
 *
 * ⚠️ `A001` และ `A002` ควบคุมระบบยืนยันตัวตนทั้งหมด — มีขั้นตอนยืนยันเพิ่มก่อนบันทึก
 */

useHead({ title: 'การตั้งค่าระบบ' })

const toast = useNotify()
const { csrf } = useCsrf()

const list = useListQuery<ConfigItem, { code: string; desc: string; value: string }>({
  endpoint: '/api/configs',
  defaultFilters: { code: '', desc: '', value: '' },
  defaultSort: 'code',
})

const columns: DataTableColumn<ConfigItem>[] = [
  {
    key: 'code',
    label: 'รหัส',
    sortable: true,
    cellClass: 'font-semibold whitespace-nowrap w-24 text-highlighted',
  },
  { key: 'desc', label: 'คำอธิบาย', sortable: true },
  { key: 'value', label: 'ค่า', sortable: true, cellClass: 'break-all font-mono text-xs' },
]

const formOpen = ref(false)
const editing = ref<ConfigItem | null>(null)
const form = reactive({ code: '', desc: '', value: '' })
const fieldErrors = ref<Record<string, string[]>>({})
const saving = ref(false)
const confirmAuthChange = ref(false)

const pendingDelete = ref<ConfigItem | null>(null)

const affectsAuth = computed(
  () => isAuthCriticalCode(form.code) || isAuthCriticalCode(editing.value?.code ?? null),
)

function openCreate() {
  editing.value = null
  Object.assign(form, { code: '', desc: '', value: '' })
  fieldErrors.value = {}
  confirmAuthChange.value = false
  formOpen.value = true
}

function openEdit(row: ConfigItem) {
  editing.value = row
  Object.assign(form, {
    code: row.code ?? '',
    desc: row.desc ?? '',
    value: row.value ?? '',
  })
  fieldErrors.value = {}
  confirmAuthChange.value = false
  formOpen.value = true
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'csrf-token': csrf }
  if (affectsAuth.value && confirmAuthChange.value) headers['x-confirm-auth-change'] = 'yes'
  return headers
}

async function onSubmit() {
  fieldErrors.value = {}

  const parsed = configInputSchema.safeParse({ ...form })

  if (!parsed.success) {
    const grouped: Record<string, string[]> = {}
    for (const issue of parsed.error.errors) {
      const key = issue.path.length ? String(issue.path[0]) : '_'
      ;(grouped[key] ??= []).push(issue.message)
    }
    fieldErrors.value = grouped
    return
  }

  if (affectsAuth.value && !confirmAuthChange.value) {
    fieldErrors.value = { _: ['กรุณาติ๊กยืนยันก่อนบันทึกการตั้งค่าที่กระทบระบบยืนยันตัวตน'] }
    return
  }

  saving.value = true

  try {
    const body: ConfigInput = parsed.data

    if (editing.value) {
      await $fetch(`/api/configs/${editing.value.id}`, {
        method: 'PUT',
        headers: buildHeaders(),
        body,
      })
    } else {
      await $fetch('/api/configs', { method: 'POST', headers: buildHeaders(), body })
    }

    toast.success('บันทึกสำเร็จ', 'บันทึกการตั้งค่าเรียบร้อยแล้ว')
    formOpen.value = false
    await list.load()
  } catch (err) {
    fieldErrors.value = readApiFieldErrors(err)
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกการตั้งค่าได้'))
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  const target = pendingDelete.value

  if (!target) return

  saving.value = true

  try {
    await $fetch(`/api/configs/${target.id}`, {
      method: 'DELETE',
      headers: { 'csrf-token': csrf },
    })

    toast.success('ลบสำเร็จ', 'ลบการตั้งค่าเรียบร้อยแล้ว')
    pendingDelete.value = null
    await list.load()
  } catch (err) {
    toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบการตั้งค่าได้'))
  } finally {
    saving.value = false
  }
}

function onFormOpenChange(value: boolean) {
  if (!value && !saving.value) formOpen.value = false
}

onMounted(() => list.load())
</script>

<template>
  <AppPage id="config" title="ตั้งค่าระบบ" icon="i-lucide-settings">
    <template #right>
      <UButton icon="i-lucide-plus" label="เพิ่มการตั้งค่า" @click="openCreate" />
    </template>

    <UAlert
      color="error"
      variant="subtle"
      icon="i-lucide-shield-alert"
      title="ข้อควรระวัง"
    >
      <template #description>
        รหัส <strong>A002</strong> คือ URL ของระบบยืนยันตัวตน และ <strong>A001</strong>
        คือสวิตช์เปิด/ปิดการใช้ SSO การแก้ค่าผิดจะทำให้เจ้าหน้าที่ทั้งระบบเข้าใช้งานไม่ได้
        หรือส่งรหัสผ่านไปยังปลายทางที่ไม่ถูกต้อง ระบบจะบันทึก audit log ทุกครั้งที่มีการแก้ไข
      </template>
    </UAlert>

    <FilterBar :pending="list.pending.value" @search="list.search()" @reset="list.resetFilters()">
      <UFormField label="รหัส" class="w-28">
        <UInput v-model="list.filters.code" />
      </UFormField>
      <UFormField label="คำอธิบาย" class="w-full sm:w-64">
        <UInput v-model="list.filters.desc" icon="i-lucide-search" class="w-full" />
      </UFormField>
      <UFormField label="ค่า" class="w-full sm:w-64">
        <UInput v-model="list.filters.value" class="w-full" />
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
      @sort-change="list.toggleSort"
      @page-change="list.goToPage"
      @edit="openEdit"
      @remove="pendingDelete = $event"
    />

    <UModal
      :open="formOpen"
      :title="editing ? 'แก้ไขการตั้งค่า' : 'เพิ่มการตั้งค่า'"
      :dismissible="!saving"
      :close="!saving"
      @update:open="onFormOpenChange"
    >
      <template #body>
        <form id="config-form" class="space-y-4" novalidate @submit.prevent="onSubmit">
          <UAlert
            v-for="m in fieldErrors._ ?? []"
            :key="m"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-x"
            :title="m"
          />

          <UFormField label="รหัส" required :error="fieldErrors.code?.[0]">
            <UInput v-model="form.code" :maxlength="5" class="w-full" />
          </UFormField>

          <UFormField label="คำอธิบาย" :error="fieldErrors.desc?.[0]">
            <UInput v-model="form.desc" :maxlength="120" class="w-full" />
          </UFormField>

          <UFormField label="ค่า" :error="fieldErrors.value?.[0]">
            <UInput v-model="form.value" :maxlength="150" class="w-full" />
          </UFormField>

          <UAlert
            v-if="affectsAuth"
            color="error"
            variant="outline"
            icon="i-lucide-key-round"
            title="การตั้งค่านี้ควบคุมระบบยืนยันตัวตนของทั้งระบบ"
          >
            <template #description>
              <UCheckbox
                v-model="confirmAuthChange"
                color="error"
                class="mt-2"
                label="ข้าพเจ้าเข้าใจว่าการแก้ค่านี้อาจทำให้เจ้าหน้าที่ทั้งระบบเข้าใช้งานไม่ได้ และยืนยันที่จะบันทึก"
              />
            </template>
          </UAlert>
        </form>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            label="ยกเลิก"
            color="neutral"
            variant="subtle"
            :disabled="saving"
            @click="formOpen = false"
          />
          <UButton type="submit" form="config-form" label="บันทึก" :loading="saving" />
        </div>
      </template>
    </UModal>

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="ยืนยันการลบ"
      :message="`ต้องการลบการตั้งค่า ${pendingDelete?.code ?? ''} (${pendingDelete?.desc ?? ''}) ใช่หรือไม่?`"
      confirm-label="ลบ"
      :busy="saving"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />
  </AppPage>
</template>
