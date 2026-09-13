<script setup lang="ts">
import type { TabtLocationOption } from '#shared/schemas/inspection'

/**
 * M-3 — แทน Select2 remote AJAX ใน `views/location/_form.php:24-41`
 *
 * ใช้ `UInputMenu` ของ Nuxt UI แบบค้นหาฝั่ง server (`ignore-filter`)
 * คงพฤติกรรมเดิม: ต้องพิมพ์อย่างน้อย 4 ตัวอักษรจึงจะเริ่มค้นหา (`minimumInputLength: 4`)
 */

const props = withDefaults(
  defineProps<{
    /** รหัสพื้นที่ที่เลือกอยู่ (LOC_CODE) */
    modelValue: string | null
    /** ข้อความของรหัสที่เลือกอยู่ — ใช้ตอนเปิดฟอร์มแก้ไข */
    initialText?: string
    label?: string
    error?: string
    required?: boolean
    disabled?: boolean
  }>(),
  {
    initialText: '',
    label: 'ตำบล อำเภอ จังหวัด',
    error: '',
    required: false,
    disabled: false,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

/** จำนวนตัวอักษรขั้นต่ำก่อนเริ่มค้นหา — ตรงกับ minimumInputLength ของ Select2 เดิม */
const MIN_INPUT_LENGTH = 4

const searchTerm = ref('')
const results = shallowRef<TabtLocationOption[]>([])
const pending = ref(false)

/**
 * ตัวเลือกที่เลือกไว้ — ต้องอยู่ใน items เสมอ ไม่งั้น UInputMenu หาข้อความมาแสดงไม่ได้
 * (ตอนเปิดฟอร์มแก้ไข ผลการค้นหายังว่าง แต่มีรหัสและข้อความจาก server แล้ว)
 */
const selected = shallowRef<TabtLocationOption | null>(
  props.modelValue ? { id: props.modelValue, text: props.initialText || props.modelValue } : null,
)

watch(
  () => [props.modelValue, props.initialText] as const,
  ([value, text]) => {
    if (!value) {
      selected.value = null
    } else if (selected.value?.id !== value) {
      selected.value = results.value.find((o) => o.id === value) ?? { id: value, text: text || value }
    }
  },
)

const items = computed(() => {
  const current = selected.value
  if (!current || results.value.some((o) => o.id === current.id)) return results.value
  return [current, ...results.value]
})

let debounceTimer: ReturnType<typeof setTimeout> | undefined
let requestSeq = 0

async function runSearch(q: string) {
  const seq = ++requestSeq
  pending.value = true
  try {
    const res = await $fetch<{ results: TabtLocationOption[] }>('/api/locations/search', {
      query: { q },
    })
    // ทิ้งผลลัพธ์ที่มาช้ากว่าคำค้นล่าสุด
    if (seq !== requestSeq) return
    results.value = res.results
  } catch {
    if (seq !== requestSeq) return
    results.value = []
  } finally {
    if (seq === requestSeq) pending.value = false
  }
}

watch(searchTerm, (value) => {
  clearTimeout(debounceTimer)

  const q = value.trim()

  if (q.length < MIN_INPUT_LENGTH) {
    requestSeq++
    pending.value = false
    return
  }

  debounceTimer = setTimeout(() => runSearch(q), 250)
})

function onUpdate(value: string | null | undefined) {
  const id = value ?? null
  selected.value = id ? (items.value.find((o) => o.id === id) ?? null) : null
  emit('update:modelValue', id)
}

const emptyText = computed(() => {
  const q = searchTerm.value.trim()
  if (q.length < MIN_INPUT_LENGTH) return `พิมพ์อีก ${MIN_INPUT_LENGTH - q.length} ตัวอักษรเพื่อค้นหา`
  if (pending.value) return 'กำลังค้นหา…'
  return 'ไม่พบพื้นที่ที่ตรงกับคำค้น'
})

onBeforeUnmount(() => clearTimeout(debounceTimer))
</script>

<template>
  <UFormField
    :label="label"
    :required="required"
    :error="error || undefined"
    :help="error ? undefined : `พิมพ์อย่างน้อย ${MIN_INPUT_LENGTH} ตัวอักษร เช่น คลองหลวง ปทุมธานี`"
  >
    <UInputMenu
      v-model:search-term="searchTerm"
      :model-value="modelValue ?? undefined"
      :items="items"
      value-key="id"
      label-key="text"
      ignore-filter
      :loading="pending"
      :disabled="disabled"
      icon="i-lucide-map-pinned"
      placeholder="ค้นหาตำบล อำเภอ หรือจังหวัด"
      :clear="!!modelValue"
      class="w-full"
      @update:model-value="onUpdate"
    >
      <template #empty>
        <span class="text-muted">{{ emptyText }}</span>
      </template>
    </UInputMenu>
  </UFormField>
</template>
