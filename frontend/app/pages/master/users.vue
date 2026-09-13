<script setup lang="ts">
import { ROLES, ROLE_DEFINITIONS, roleLabel } from '#shared/rbac'
import { USER_STATUS, type UserRecord } from '#shared/schemas/user'

/**
 * M-11 — จัดการผู้ใช้และสิทธิ์
 *
 * หน้านี้เป็นของใหม่ ระบบเดิมไม่เคยมีการกำหนดสิทธิ์ที่ใช้งานได้จริง
 * (`UserController` มีอยู่แต่ไม่มีการตรวจสิทธิ์ใด ๆ และตาราง RBAC ของ Yii2 ไม่เคยถูกสร้าง)
 *
 * แก้ได้เฉพาะระดับสิทธิ์และสถานะ — ชื่อ ตำแหน่ง และสังกัด เป็นข้อมูลจาก SSO
 * ที่ถูกเขียนทับทุกครั้งที่ผู้ใช้เข้าสู่ระบบ
 */

useHead({ title: 'ผู้ใช้และสิทธิ์' })

const auth = useAuthStore()
const toast = useNotify()
const { csrf } = useCsrf()

const list = useListQuery<
  UserRecord,
  { username: string; name: string; offLocCode: string; role: string }
>({
  endpoint: '/api/users',
  defaultFilters: { username: '', name: '', offLocCode: '', role: '' },
  defaultSort: 'id',
})

const { data: officeData } = await useFetch<{
  offices: Array<{ code: string; desc: string | null }>
}>('/api/users/offices')

/** USelect ไม่รับค่าว่าง '' เป็นตัวเลือก จึงใช้ค่า ALL แทน "ทั้งหมด" แล้วแปลงกลับตอนกรอง */
const ALL = '__all__'

const officeItems = computed(() => [
  { label: 'ทุกสังกัด', value: ALL },
  ...(officeData.value?.offices ?? []).map((office) => ({
    label: office.desc ?? office.code,
    value: office.code,
  })),
])

const roleItems = [
  { label: 'ทุกระดับ', value: ALL },
  ...ROLE_DEFINITIONS.map((definition) => ({
    label: definition.label,
    value: String(definition.value),
  })),
]

function allAware(key: 'offLocCode' | 'role') {
  return computed({
    get: () => list.filters[key] || ALL,
    set: (value: string) => {
      list.filters[key] = value === ALL ? '' : value
    },
  })
}

const officeFilter = allAware('offLocCode')
const roleFilter = allAware('role')

function roleColor(role: number): DataTableBadgeColor {
  if (role >= ROLES.ADMIN) return 'primary'
  if (role >= ROLES.SUPERVISOR) return 'info'
  return 'neutral'
}

const columns: DataTableColumn<UserRecord>[] = [
  { key: 'username', label: 'ชื่อผู้ใช้', sortable: true, cellClass: 'whitespace-nowrap tabular-nums' },
  {
    key: 'fullName',
    label: 'ชื่อ-นามสกุล',
    cellClass: 'font-medium text-highlighted',
    format: (row) => row.fullName || '—',
  },
  { key: 'positionDesc', label: 'ตำแหน่ง' },
  { key: 'offLocDesc', label: 'สังกัด', format: (row) => row.offLocDesc ?? row.offLocCode ?? '—' },
  {
    key: 'role',
    label: 'สิทธิ์',
    sortable: true,
    badge: (row) => ({ label: roleLabel(row.role), color: roleColor(row.role) }),
  },
  {
    key: 'mfaEnabled',
    label: 'MFA',
    badge: (row) =>
      row.mfaEnabled
        ? { label: 'เปิดแล้ว', color: 'success' }
        : { label: 'ยังไม่เปิด', color: 'neutral' },
  },
  {
    key: 'status',
    label: 'สถานะ',
    sortable: true,
    badge: (row) =>
      row.status === USER_STATUS.ACTIVE
        ? { label: 'ใช้งานได้', color: 'success' }
        : { label: 'ปิดใช้งาน', color: 'error' },
  },
]

const editing = ref<UserRecord | null>(null)
const form = reactive<{ role: number; status: number }>({ role: 0, status: USER_STATUS.ACTIVE })

/** URadioGroup / USelect อนุมานชนิดค่าจาก items แบบแคบ — ห่อ computed ให้ฟอร์มเก็บเป็น number */
const roleModel = computed({
  get: () => form.role as (typeof roleRadioItems)[number]['value'],
  set: (value: number) => {
    form.role = value
  },
})

const statusModel = computed({
  get: () => form.status as (typeof statusItems)[number]['value'],
  set: (value: number) => {
    form.status = value
  },
})
const saving = ref(false)
const formError = ref('')

const roleRadioItems = ROLE_DEFINITIONS.map((definition) => ({
  label: definition.label,
  description: definition.description,
  value: definition.value,
}))

const statusItems = [
  { label: 'ใช้งานได้', value: USER_STATUS.ACTIVE },
  { label: 'ปิดใช้งาน', value: USER_STATUS.DELETED },
]

function openEdit(row: UserRecord) {
  editing.value = row
  form.role = row.role
  form.status = row.status
  formError.value = ''
}

const editingSelf = computed(() => editing.value?.id === auth.user?.id)

async function save() {
  if (!editing.value) return

  saving.value = true
  formError.value = ''

  try {
    await $fetch(`/api/users/${editing.value.id}`, {
      method: 'PUT',
      headers: { 'csrf-token': csrf },
      body: { role: form.role, status: form.status },
    })

    toast.success(
      'บันทึกสำเร็จ',
      `ปรับสิทธิ์ของ ${editing.value.fullName || editing.value.username} แล้ว`,
    )
    editing.value = null
    await list.load()
  } catch (err) {
    formError.value = readApiMessage(err, 'ไม่สามารถบันทึกได้')
  } finally {
    saving.value = false
  }
}

const mfaResetOpen = ref(false)
const mfaResetting = ref(false)

async function resetMfa() {
  if (!editing.value) return

  mfaResetting.value = true

  try {
    await $fetch(`/api/users/${editing.value.id}/mfa-reset`, {
      method: 'POST',
      headers: { 'csrf-token': csrf },
    })

    toast.success(
      'รีเซ็ต MFA แล้ว',
      `${editing.value.fullName || editing.value.username} ต้องตั้งค่าการยืนยันตัวตนสองขั้นตอนใหม่`,
    )
    editing.value = { ...editing.value, mfaEnabled: false }
    mfaResetOpen.value = false
    await list.load()
  } catch (err) {
    toast.error('รีเซ็ตไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถรีเซ็ต MFA ได้'))
  } finally {
    mfaResetting.value = false
  }
}

function onEditOpenChange(value: boolean) {
  if (!value && !saving.value) editing.value = null
}

onMounted(() => list.load())
</script>

<template>
  <AppPage
    id="users"
    title="ผู้ใช้และสิทธิ์"
    icon="i-lucide-users"
    description="บัญชีถูกสร้างอัตโนมัติเมื่อเจ้าหน้าที่เข้าสู่ระบบผ่าน SSO ของกรม — ระบบนี้ปรับได้เฉพาะสิทธิ์และสถานะ"
  >
    <UPageGrid class="gap-3 sm:grid-cols-3">
      <UPageCard
        v-for="definition in ROLE_DEFINITIONS"
        :key="definition.value"
        :title="definition.label"
        :description="definition.description"
        variant="subtle"
        :icon="
          definition.value >= ROLES.ADMIN
            ? 'i-lucide-shield-check'
            : definition.value >= ROLES.SUPERVISOR
              ? 'i-lucide-globe'
              : 'i-lucide-building'
        "
        :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary', description: 'text-xs' }"
      />
    </UPageGrid>

    <FilterBar :pending="list.pending.value" @search="list.search()" @reset="list.resetFilters()">
      <UFormField label="ชื่อผู้ใช้" class="w-44">
        <UInput v-model="list.filters.username" />
      </UFormField>
      <UFormField label="ชื่อ-นามสกุล" class="w-full sm:w-56">
        <UInput v-model="list.filters.name" icon="i-lucide-search" class="w-full" />
      </UFormField>
      <UFormField label="สังกัด" class="w-full sm:w-60">
        <USelect v-model="officeFilter" :items="officeItems" class="w-full" />
      </UFormField>
      <UFormField label="สิทธิ์" class="w-48">
        <USelect v-model="roleFilter" :items="roleItems" class="w-full" />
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
      :removable="false"
      edit-label="กำหนดสิทธิ์"
      @sort-change="list.toggleSort"
      @page-change="list.goToPage"
      @edit="openEdit"
    />

    <UModal
      :open="editing !== null"
      title="กำหนดสิทธิ์ผู้ใช้"
      :dismissible="!saving"
      :close="!saving"
      @update:open="onEditOpenChange"
    >
      <template #body>
        <form v-if="editing" id="user-form" class="space-y-4" novalidate @submit.prevent="save">
          <UUser
            :name="editing.fullName || editing.username"
            :description="`${editing.username} · ${editing.offLocDesc ?? editing.offLocCode ?? 'ไม่ระบุสังกัด'}`"
            :avatar="{ icon: 'i-lucide-user' }"
            size="lg"
            class="rounded-lg bg-elevated/50 p-3"
          />

          <UAlert
            v-if="formError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-x"
            :title="formError"
          />

          <UAlert
            v-if="editingSelf"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="นี่คือบัญชีของคุณเอง"
            description="ระบบไม่อนุญาตให้ลดสิทธิ์หรือปิดใช้งานบัญชีตนเอง"
          />

          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default px-3 py-2"
          >
            <div class="flex items-center gap-2 text-sm">
              <UIcon name="i-lucide-smartphone" class="size-4 text-muted" />
              <span class="text-default">การยืนยันตัวตนสองขั้นตอน</span>
              <UBadge
                :label="editing.mfaEnabled ? 'เปิดแล้ว' : 'ยังไม่เปิด'"
                :color="editing.mfaEnabled ? 'success' : 'neutral'"
                variant="subtle"
              />
            </div>
            <UButton
              v-if="editing.mfaEnabled"
              label="รีเซ็ต MFA"
              icon="i-lucide-rotate-ccw"
              color="error"
              variant="ghost"
              size="sm"
              @click="mfaResetOpen = true"
            />
          </div>

          <URadioGroup
            v-model="roleModel"
            legend="ระดับสิทธิ์"
            :items="roleRadioItems"
            variant="card"
          />

          <UFormField
            label="สถานะบัญชี"
            help="บัญชีที่ปิดใช้งานจะเข้าสู่ระบบครั้งถัดไปไม่ได้ แต่ผู้ที่เข้าสู่ระบบอยู่แล้วจะใช้งานต่อได้จนกว่าการเข้าสู่ระบบครั้งนั้นจะหมดอายุ (ไม่เกิน 8 ชั่วโมง)"
          >
            <USelect v-model="statusModel" :items="statusItems" class="w-full" />
          </UFormField>
        </form>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            label="ยกเลิก"
            color="neutral"
            variant="subtle"
            :disabled="saving"
            @click="editing = null"
          />
          <UButton type="submit" form="user-form" label="บันทึก" :loading="saving" />
        </div>
      </template>
    </UModal>
    <ConfirmDialog
      :open="mfaResetOpen"
      title="รีเซ็ตการยืนยันตัวตนสองขั้นตอน"
      :message="`ใช้เมื่อ ${editing?.fullName || editing?.username || ''} ทำโทรศัพท์หายและไม่มีรหัสสำรอง
ผู้ใช้ต้องตั้งค่า MFA ใหม่ และระบบจะบันทึกว่าคุณเป็นผู้รีเซ็ต`"
      confirm-label="รีเซ็ต MFA"
      :busy="mfaResetting"
      @confirm="resetMfa"
      @cancel="mfaResetOpen = false"
    />
  </AppPage>
</template>
