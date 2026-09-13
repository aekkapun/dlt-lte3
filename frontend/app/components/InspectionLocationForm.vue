<script setup lang="ts">
import {
  inspectionLocationInputSchema,
  type InspectionLocationInput,
  type InspectionLocationWithRelations,
} from '#shared/schemas/inspection-location'

/**
 * M-6 — ฟอร์มข้อมูลสถานตรวจสภาพรถ
 *
 * แทน `views/location/_form.php` ทั้งไฟล์
 * (ActiveForm + Select2 ×3 + CoordinatesPicker + FileInput)
 *
 * validate ด้วย Zod schema ตัวเดียวกับที่ server ใช้ — server validate ซ้ำเสมอ (กฎข้อ 8)
 */

const props = defineProps<{
  /** null = โหมดสร้างใหม่ */
  model: InspectionLocationWithRelations | null
  serverErrors: Record<string, string[]>
  busy: boolean
}>()

const emit = defineEmits<{ submit: [value: InspectionLocationInput]; cancel: [] }>()

interface FormState {
  name: string
  addr: string
  loc_code: string
  type_check: string
  opentime: string
  opentime_etc: string
  google_place: string
  lic_no: string
  exp_date: string
  exp_year: string
  exp_re: string
  tambon: string
  amphur: string
  province: string
  province_ab: string
  tel: string
  permit_name: string
  lat: number | null
  lng: number | null
}

function emptyForm(): FormState {
  return {
    name: '',
    addr: '',
    loc_code: '',
    type_check: '',
    opentime: '',
    opentime_etc: '',
    google_place: '',
    lic_no: '',
    exp_date: '',
    exp_year: '',
    exp_re: '',
    tambon: '',
    amphur: '',
    province: '',
    province_ab: '',
    tel: '',
    permit_name: '',
    lat: null,
    lng: null,
  }
}

const form = reactive<FormState>(emptyForm())
const clientErrors = ref<Record<string, string[]>>({})
const showOptional = ref(false)

// ตัวเลือก dropdown — แทน ArrayHelper::map(...) ที่ระบบเดิม query ตรงจาก view
const { data: typeChecks } = await useFetch<Array<{ code: number | null; desc: string | null }>>(
  '/api/type-checks/options',
)
const { data: openTimes } = await useFetch<Array<{ code: number | null; desc: string | null }>>(
  '/api/open-times/options',
)

function toItems(options: Array<{ code: number | null; desc: string | null }> | null | undefined) {
  return (options ?? [])
    .filter((option) => option.code !== null)
    .map((option) => ({ label: option.desc ?? String(option.code), value: String(option.code) }))
}

const typeCheckItems = computed(() => toItems(typeChecks.value))
const openTimeItems = computed(() => toItems(openTimes.value))

/** USelect ไม่รับค่าว่าง '' — ใช้ undefined แทน "ยังไม่เลือก" แล้วแปลงกลับเป็น '' ในฟอร์ม */
function selectModel(key: 'type_check' | 'opentime') {
  return computed({
    get: () => form[key] || undefined,
    set: (value: string | undefined) => {
      form[key] = value ?? ''
    },
  })
}

const typeCheckModel = selectModel('type_check')
const openTimeModel = selectModel('opentime')

watch(
  () => props.model,
  (model) => {
    Object.assign(form, emptyForm())

    if (!model) return

    Object.assign(form, {
      name: model.name ?? '',
      addr: model.addr ?? '',
      loc_code: model.loc_code ?? '',
      type_check: model.type_check ?? '',
      opentime: model.opentime ?? '',
      opentime_etc: model.opentime_etc ?? '',
      google_place: model.google_place ?? '',
      lic_no: model.lic_no ?? '',
      exp_date: model.exp_date ?? '',
      exp_year: model.exp_year ?? '',
      exp_re: model.exp_re ?? '',
      tambon: model.tambon ?? '',
      amphur: model.amphur ?? '',
      province: model.province ?? '',
      province_ab: model.province_ab ?? '',
      tel: model.tel ?? '',
      permit_name: model.permit_name ?? '',
      lat: model.lat,
      lng: model.lng,
    })
  },
  { immediate: true },
)

/** ข้อความ error แรกของฟิลด์ (client ก่อน แล้วตามด้วย server) */
function errorFor(field: keyof FormState): string | undefined {
  return [...(clientErrors.value[field] ?? []), ...(props.serverErrors[field] ?? [])][0]
}

/** ช่องตัวเลขคืน '' เมื่อผู้ใช้ลบค่า — แปลงเป็น null ให้ตรงกับ schema */
function numberOrNull(value: unknown): number | null {
  if (value === '' || value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const OPTIONAL_FIELDS = [
  'lic_no',
  'exp_date',
  'exp_year',
  'exp_re',
  'tambon',
  'amphur',
  'province',
  'province_ab',
  'permit_name',
]

// เปิดส่วนข้อมูลเพิ่มเติมอัตโนมัติถ้า server ส่ง error ของฟิลด์ในนั้นกลับมา
watch(
  () => props.serverErrors,
  (errors) => {
    if (OPTIONAL_FIELDS.some((f) => errors[f])) showOptional.value = true
  },
)

function onSubmit() {
  clientErrors.value = {}

  const parsed = inspectionLocationInputSchema.safeParse({
    ...form,
    lat: numberOrNull(form.lat),
    lng: numberOrNull(form.lng),
  })

  if (!parsed.success) {
    const grouped: Record<string, string[]> = {}
    for (const issue of parsed.error.errors) {
      const key = issue.path.length ? String(issue.path[0]) : '_'
      ;(grouped[key] ??= []).push(issue.message)
    }
    clientErrors.value = grouped

    if (OPTIONAL_FIELDS.some((f) => grouped[f])) showOptional.value = true

    return
  }

  emit('submit', parsed.data)
}
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="onSubmit">
    <UPageCard
      title="ข้อมูลสถานตรวจสภาพรถ"
      icon="i-lucide-building-2"
      variant="subtle"
      :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary', container: 'gap-y-5' }"
    >
      <UFormField label="ชื่อสถานตรวจสภาพรถ" required :error="errorFor('name')">
        <UInput v-model="form.name" :maxlength="255" class="w-full" />
      </UFormField>

      <div class="grid gap-4 md:grid-cols-2">
        <UFormField label="รายละเอียดที่ตั้ง ถนน ซอย" required :error="errorFor('addr')">
          <UInput v-model="form.addr" :maxlength="255" class="w-full" />
        </UFormField>

        <LocationAutocomplete
          v-model="form.loc_code"
          :initial-text="model?.locFullDesc ?? ''"
          label="ตำบล อำเภอ จังหวัด"
          required
          :error="errorFor('loc_code') ?? ''"
        />
      </div>

      <div class="grid gap-4 md:grid-cols-3">
        <UFormField label="เบอร์โทร" :error="errorFor('tel')">
          <UInput v-model="form.tel" type="tel" :maxlength="120" icon="i-lucide-phone" class="w-full" />
        </UFormField>

        <UFormField
          label="ประเภทรถ ที่รับตรวจสภาพ"
          required
          :error="errorFor('type_check')"
          class="md:col-span-2"
        >
          <USelect
            v-model="typeCheckModel"
            :items="typeCheckItems"
            placeholder="— เลือกประเภทรถ —"
            class="w-full"
          />
        </UFormField>
      </div>

      <div class="grid gap-4 md:grid-cols-2">
        <UFormField label="วัน-เวลาทำการ" required :error="errorFor('opentime')">
          <USelect
            v-model="openTimeModel"
            :items="openTimeItems"
            placeholder="— เลือกวัน-เวลาทำการ —"
            class="w-full"
          />
        </UFormField>

        <UFormField label="รายละเอียดเพิ่มเติม" required :error="errorFor('opentime_etc')">
          <UInput
            v-model="form.opentime_etc"
            :maxlength="120"
            placeholder="เช่น 7.00-16.00 น."
            icon="i-lucide-clock"
            class="w-full"
          />
        </UFormField>
      </div>
    </UPageCard>

    <UPageCard
      title="ตำแหน่งบนแผนที่"
      description="แผนที่ฐานและข้อมูลสถานที่จาก DLT GIS Center"
      icon="i-lucide-map-pin"
      variant="subtle"
      :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary', container: 'gap-y-5' }"
    >
      <UFormField
        label="ชื่อสถานที่"
        required
        :error="errorFor('google_place')"
        help="เติมให้อัตโนมัติเมื่อเลือกผลการค้นหาบนแผนที่"
      >
        <UInput
          v-model="form.google_place"
          :maxlength="255"
          placeholder="ระบุชื่อสถานที่ หรือ ตำบล อำเภอ จังหวัด"
          class="w-full"
        />
      </UFormField>

      <MapPicker
        v-model:lat="form.lat"
        v-model:lng="form.lng"
        v-model:place-name="form.google_place"
      />

      <div class="grid gap-4 md:grid-cols-2">
        <UFormField label="ละติจูด" :error="errorFor('lat')">
          <UInput v-model.number="form.lat" type="number" step="0.0000001" class="w-full" />
        </UFormField>
        <UFormField label="ลองจิจูด" :error="errorFor('lng')">
          <UInput v-model.number="form.lng" type="number" step="0.0000001" class="w-full" />
        </UFormField>
      </div>
    </UPageCard>

    <UPageCard variant="subtle" :ui="{ container: 'p-0 sm:p-0' }">
      <UCollapsible v-model:open="showOptional" :unmount-on-hide="false">
        <UButton
          color="neutral"
          variant="ghost"
          block
          size="lg"
          icon="i-lucide-file-badge"
          label="ข้อมูลใบอนุญาต (ไม่บังคับ)"
          trailing-icon="i-lucide-chevron-down"
          class="justify-start px-4 py-4 sm:px-6"
          :ui="{
            label: 'font-semibold text-highlighted',
            trailingIcon: 'ms-auto transition-transform group-data-[state=open]:rotate-180',
          }"
        />

        <template #content>
          <div class="grid gap-4 border-t border-default p-4 sm:p-6 md:grid-cols-2">
            <UFormField label="เลขที่ใบอนุญาต" :error="errorFor('lic_no')">
              <UInput v-model="form.lic_no" :maxlength="120" class="w-full" />
            </UFormField>
            <UFormField label="ผู้ได้รับใบอนุญาต" :error="errorFor('permit_name')">
              <UInput v-model="form.permit_name" class="w-full" />
            </UFormField>
            <UFormField label="วันสิ้นอายุ" :error="errorFor('exp_date')">
              <UInput v-model="form.exp_date" :maxlength="120" class="w-full" />
            </UFormField>
            <UFormField label="ปีสิ้นอายุ" :error="errorFor('exp_year')">
              <UInput v-model="form.exp_year" :maxlength="50" class="w-full" />
            </UFormField>
            <UFormField label="การต่ออายุ" :error="errorFor('exp_re')">
              <UInput v-model="form.exp_re" :maxlength="50" class="w-full" />
            </UFormField>
            <UFormField label="เขตที่รับผิดชอบ" :error="errorFor('province_ab')">
              <UInput v-model="form.province_ab" :maxlength="120" class="w-full" />
            </UFormField>
            <UFormField label="ตำบล" :error="errorFor('tambon')">
              <UInput v-model="form.tambon" :maxlength="120" class="w-full" />
            </UFormField>
            <UFormField label="อำเภอ" :error="errorFor('amphur')">
              <UInput v-model="form.amphur" :maxlength="120" class="w-full" />
            </UFormField>
            <UFormField label="จังหวัด" :error="errorFor('province')">
              <UInput v-model="form.province" :maxlength="120" class="w-full" />
            </UFormField>
          </div>
        </template>
      </UCollapsible>
    </UPageCard>

    <div
      class="sticky bottom-0 z-10 -mx-4 flex flex-wrap justify-end gap-2 border-t border-default bg-default/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
    >
      <UButton
        label="ยกเลิก"
        color="neutral"
        variant="subtle"
        :disabled="busy"
        @click="emit('cancel')"
      />
      <UButton type="submit" icon="i-lucide-save" label="บันทึก" :loading="busy" />
    </div>
  </form>
</template>
