<script setup lang="ts">
import {
  inspectionLocationInputSchema,
  type InspectionLocationInput,
  type InspectionLocationWithRelations,
} from '#shared/schemas/inspection-location'
import { hasUsableCoords } from '#shared/coords'

/**
 * M-6 — ฟอร์มข้อมูลสถานตรวจสภาพรถ (หน้าบันทึกใหม่และหน้าแก้ไขใช้ร่วมกัน)
 *
 * แทน `views/location/_form.php` ทั้งไฟล์
 *
 * จัดเป็น 3 ขั้นในหน้าเดียว มีเครื่องหมายบอกความครบถ้วนของแต่ละขั้น:
 *   1. ข้อมูลทั่วไป   2. ตำแหน่งบนแผนที่   3. รูปภาพ
 * บนจอกว้าง ข้อมูลอยู่ซ้าย แผนที่และรูปอยู่ขวา — กรอกและปักหมุดได้โดยไม่ต้องเลื่อนไปมา
 *
 * validate ด้วย Zod schema ตัวเดียวกับที่ server ใช้ — server validate ซ้ำเสมอ (กฎข้อ 8)
 */

const props = defineProps<{
  /** null = โหมดสร้างใหม่ */
  model: InspectionLocationWithRelations | null
  serverErrors: Record<string, string[]>
  busy: boolean
  submitLabel?: string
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
const photoCount = ref(props.model?.photoCount ?? 0)
const photoManager = useTemplateRef<{
  uploadQueued: (ref: string) => Promise<number>
  queuedCount: number
  busy: boolean
}>('photoManager')

/** สำเนาค่าล่าสุดที่บันทึกแล้ว — ใช้ตรวจว่ามีการแก้ไขที่ยังไม่บันทึก */
const snapshot = ref('')

// ตัวเลือก dropdown — แทน ArrayHelper::map(...) ที่ระบบเดิม query ตรงจาก view
// ห้าม await ที่นี่: async setup ทำให้ template ref ของหน้าแม่ได้ proxy ก่อน defineExpose ทำงาน
// (หน้าแม่เรียก markSaved/dirty ไม่ได้) — Nuxt ยังรอข้อมูลตอน SSR ผ่าน onServerPrefetch
const { data: typeChecks } = useFetch<Array<{ code: number | null; desc: string | null }>>(
  '/api/type-checks/options',
)
const { data: openTimes } = useFetch<Array<{ code: number | null; desc: string | null }>>(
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

    if (model) {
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
      photoCount.value = model.photoCount
    }

    snapshot.value = JSON.stringify(form)
  },
  { immediate: true },
)

const dirty = computed(() => JSON.stringify(form) !== snapshot.value)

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

// ---- ความครบถ้วนของแต่ละขั้น ----
const infoComplete = computed(
  () =>
    !!form.name.trim() &&
    !!form.addr.trim() &&
    !!form.loc_code &&
    !!form.type_check &&
    !!form.opentime &&
    !!form.opentime_etc.trim(),
)
const locationComplete = computed(
  () => hasUsableCoords(numberOrNull(form.lat), numberOrNull(form.lng)) && !!form.google_place.trim(),
)
const photosComplete = computed(() => photoCount.value > 0 || (photoManager.value?.queuedCount ?? 0) > 0)

function scrollToFirstError() {
  nextTick(() => {
    document.querySelector('[aria-invalid="true"], [data-error="true"]')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  })
}

function onSubmit() {
  if (props.busy) return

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
    scrollToFirstError()
    return
  }

  emit('submit', parsed.data)
}

defineShortcuts({
  meta_s: { usingInput: true, handler: () => onSubmit() },
})

/** หน้าแม่เรียกหลังบันทึกสำเร็จ — ถือว่าค่าปัจจุบันเป็นค่าล่าสุด */
function markSaved() {
  snapshot.value = JSON.stringify(form)
}

defineExpose({
  dirty,
  markSaved,
  uploadQueued: (ref: string) => photoManager.value?.uploadQueued(ref) ?? Promise.resolve(0),
  queuedPhotos: computed(() => photoManager.value?.queuedCount ?? 0),
})

const stepUi = { leading: 'p-0 bg-transparent', container: 'gap-y-5' }
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="onSubmit">
    <div class="grid items-start gap-4 xl:grid-cols-5">
      <!-- ซ้าย: ข้อมูล -->
      <div class="flex flex-col gap-4 xl:col-span-3">
        <UPageCard variant="subtle" :ui="stepUi">
          <template #leading>
            <FormStepBadge :step="1" :complete="infoComplete" />
          </template>
          <template #title>ข้อมูลสถานตรวจสภาพรถ</template>
          <template #description>ช่องที่มีเครื่องหมาย * ต้องกรอก</template>

          <UFormField label="ชื่อสถานตรวจสภาพรถ" required :error="errorFor('name')">
            <UInput v-model="form.name" :maxlength="255" size="lg" class="w-full" placeholder="เช่น ตรอ.ตลิ่งสูงเซอร์วิส" />
          </UFormField>

          <div class="grid gap-4 md:grid-cols-2">
            <UFormField label="ที่ตั้ง (เลขที่ ถนน ซอย)" required :error="errorFor('addr')">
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

          <div class="grid gap-4 md:grid-cols-2">
            <UFormField label="ประเภทรถที่รับตรวจสภาพ" required :error="errorFor('type_check')">
              <USelect v-model="typeCheckModel" :items="typeCheckItems" placeholder="เลือกประเภทรถ" class="w-full" />
            </UFormField>

            <UFormField label="เบอร์โทร" :error="errorFor('tel')">
              <UInput v-model="form.tel" type="tel" :maxlength="120" icon="i-lucide-phone" class="w-full" />
            </UFormField>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <UFormField label="วันทำการ" required :error="errorFor('opentime')">
              <USelect v-model="openTimeModel" :items="openTimeItems" placeholder="เลือกวันทำการ" class="w-full" />
            </UFormField>

            <UFormField label="เวลาทำการ / รายละเอียด" required :error="errorFor('opentime_etc')">
              <UInput
                v-model="form.opentime_etc"
                :maxlength="120"
                placeholder="เช่น 08.00-17.00 น."
                icon="i-lucide-clock"
                class="w-full"
              />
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
      </div>

      <!-- ขวา: ตำแหน่งและรูป -->
      <div class="flex flex-col gap-4 xl:col-span-2">
        <UPageCard variant="subtle" :ui="stepUi">
          <template #leading>
            <FormStepBadge :step="2" :complete="locationComplete" />
          </template>
          <template #title>ปักหมุดตำแหน่ง</template>
          <template #description>แผนที่ฐานและข้อมูลสถานที่จาก DLT GIS Center</template>

          <MapPicker
            v-model:lat="form.lat"
            v-model:lng="form.lng"
            v-model:place-name="form.google_place"
            height="380px"
          />

          <div :data-error="!!(errorFor('lat') || errorFor('lng'))">
            <UFormField
              label="ชื่อสถานที่บนแผนที่"
              required
              :error="errorFor('google_place')"
              help="เติมให้อัตโนมัติเมื่อเลือกผลการค้นหา"
            >
              <UInput
                v-model="form.google_place"
                :maxlength="255"
                placeholder="ชื่อสถานที่ หรือ ตำบล อำเภอ จังหวัด"
                class="w-full"
              />
            </UFormField>

            <UCollapsible class="mt-2">
              <UButton
                variant="link"
                color="neutral"
                size="xs"
                icon="i-lucide-sliders-horizontal"
                label="แก้ละติจูด/ลองจิจูดเอง"
                class="px-0"
              />
              <template #content>
                <div class="mt-2 grid grid-cols-2 gap-3">
                  <UFormField label="ละติจูด" :error="errorFor('lat')">
                    <UInput v-model.number="form.lat" type="number" step="0.0000001" class="w-full" />
                  </UFormField>
                  <UFormField label="ลองจิจูด" :error="errorFor('lng')">
                    <UInput v-model.number="form.lng" type="number" step="0.0000001" class="w-full" />
                  </UFormField>
                </div>
              </template>
            </UCollapsible>
          </div>
        </UPageCard>

        <UPageCard variant="subtle" :ui="stepUi">
          <template #leading>
            <FormStepBadge :step="3" :complete="photosComplete" />
          </template>
          <template #title>รูปภาพ</template>
          <template #description>
            {{ model?.ref ? 'อัปโหลดทันทีที่เลือก — รูปแรกเป็นหน้าปก' : 'เลือกไว้ก่อนได้ จะอัปโหลดหลังกดบันทึก' }}
          </template>

          <PhotoManager ref="photoManager" :ref-code="model?.ref ?? null" @change="photoCount = $event" />
        </UPageCard>
      </div>
    </div>

    <!-- แถบบันทึก -->
    <div
      class="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-default bg-default/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
    >
      <p class="flex items-center gap-2 text-sm" role="status">
        <template v-if="dirty">
          <span class="size-2 rounded-full bg-warning" />
          <span class="text-default">มีการแก้ไขที่ยังไม่บันทึก</span>
        </template>
        <template v-else-if="model">
          <UIcon name="i-lucide-check" class="size-4 text-success" />
          <span class="text-muted">บันทึกล่าสุดแล้ว</span>
        </template>
        <span class="hidden text-xs text-dimmed md:inline">· กด Ctrl+S เพื่อบันทึก</span>
      </p>

      <div class="flex gap-2">
        <UButton label="ยกเลิก" color="neutral" variant="subtle" :disabled="busy" @click="emit('cancel')" />
        <UButton type="submit" icon="i-lucide-save" :label="submitLabel ?? 'บันทึก'" :loading="busy" />
      </div>
    </div>
  </form>
</template>
