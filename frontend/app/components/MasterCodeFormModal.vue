<script setup lang="ts">
import { masterCodeInputSchema, type MasterCode, type MasterCodeInput } from '#shared/schemas/master-code'

/**
 * แทน `views/type-check/_form.php` และ `views/open-time/_form.php`
 * (ทั้งสองไฟล์เหมือนกันทุกบรรทัด ต่างแค่ชื่อ model)
 *
 * validate ด้วย Zod schema ตัวเดียวกับที่ server ใช้ — server validate ซ้ำเสมอ
 */

const props = defineProps<{
  open: boolean
  /** null = โหมดสร้างใหม่ */
  model: MasterCode | null
  label: string
  /** ข้อความ error รายฟิลด์ที่ส่งกลับมาจาก server */
  serverErrors: Record<string, string[]>
  busy: boolean
}>()

const emit = defineEmits<{ submit: [value: MasterCodeInput]; cancel: [] }>()

const form = reactive<{ code: string; desc: string }>({ code: '', desc: '' })
const clientErrors = ref<Record<string, string[]>>({})

const isEdit = computed(() => props.model !== null)
const title = computed(() => (isEdit.value ? `แก้ไข${props.label}` : `เพิ่ม${props.label}`))

watch(
  () => [props.open, props.model] as const,
  ([open]) => {
    if (!open) return
    form.code =
      props.model?.code === null || props.model?.code === undefined ? '' : String(props.model.code)
    form.desc = props.model?.desc ?? ''
    clientErrors.value = {}
  },
  { immediate: true },
)

/** รวม error จาก client และ server เข้าด้วยกัน — คืนข้อความแรก หรือ undefined */
function errorFor(field: 'code' | 'desc'): string | undefined {
  return [...(clientErrors.value[field] ?? []), ...(props.serverErrors[field] ?? [])][0]
}

function onSubmit() {
  clientErrors.value = {}

  const parsed = masterCodeInputSchema.safeParse({ code: form.code, desc: form.desc })

  if (!parsed.success) {
    const grouped: Record<string, string[]> = {}
    for (const issue of parsed.error.errors) {
      const key = issue.path.length ? String(issue.path[0]) : '_'
      ;(grouped[key] ??= []).push(issue.message)
    }
    clientErrors.value = grouped
    return
  }

  emit('submit', parsed.data)
}

function onOpenChange(value: boolean) {
  if (!value && !props.busy) emit('cancel')
}
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :dismissible="!busy"
    :close="!busy"
    @update:open="onOpenChange"
  >
    <template #body>
      <form id="master-code-form" class="space-y-4" novalidate @submit.prevent="onSubmit">
        <UFormField label="รหัส (Code)" hint="จำนวนเต็ม เว้นว่างได้" :error="errorFor('code')">
          <UInput
            v-model="form.code"
            inputmode="numeric"
            placeholder="เช่น 1"
            autofocus
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="คำอธิบาย (Desc)"
          :hint="`${form.desc.length}/255`"
          help="เว้นว่างได้"
          :error="errorFor('desc')"
        >
          <UInput v-model="form.desc" :maxlength="255" class="w-full" />
        </UFormField>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="ยกเลิก"
          color="neutral"
          variant="subtle"
          :disabled="busy"
          @click="emit('cancel')"
        />
        <UButton type="submit" form="master-code-form" label="บันทึก" :loading="busy" />
      </div>
    </template>
  </UModal>
</template>
