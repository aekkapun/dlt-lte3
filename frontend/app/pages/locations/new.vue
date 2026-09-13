<script setup lang="ts">
import type {
  InspectionLocation,
  InspectionLocationInput,
} from '#shared/schemas/inspection-location'

/**
 * M-6 — บันทึกข้อมูลสถานตรวจสภาพรถใหม่
 *
 * กรอกข้อมูล ปักหมุด และเลือกรูปได้ในหน้าเดียว
 * กดบันทึกแล้ว ระบบสร้างข้อมูล (ได้ `ref` จาก server) แล้วอัปโหลดรูปที่เลือกไว้ต่อทันที
 * — ไม่ต้องบันทึกก่อนแล้วค่อยกลับมาเพิ่มรูปเหมือนเดิม
 *
 * `ref` ยังสร้างที่ server เท่านั้น ไม่รับจาก browser (Phase 0 SEC-2)
 */

useHead({ title: 'บันทึกข้อมูลสถานตรวจสภาพรถ' })

const toast = useNotify()
const { csrf } = useCsrf()

const saving = ref(false)
const savingStep = ref('')
const serverErrors = ref<Record<string, string[]>>({})
const formRef = useTemplateRef<{
  dirty: boolean
  markSaved: () => void
  uploadQueued: (ref: string) => Promise<number>
  queuedPhotos: number
}>('formRef')

const { allowLeave } = useUnsavedGuard(() => !!formRef.value?.dirty || (formRef.value?.queuedPhotos ?? 0) > 0)

const breadcrumb = [
  { label: 'จัดการข้อมูล ตรอ.', icon: 'i-lucide-building-2', to: '/locations' },
  { label: 'บันทึกข้อมูลใหม่' },
]

async function onSubmit(input: InspectionLocationInput) {
  saving.value = true
  savingStep.value = 'กำลังบันทึกข้อมูล…'
  serverErrors.value = {}

  try {
    const created = await $fetch<InspectionLocation>('/api/inspection-locations', {
      method: 'POST',
      headers: { 'csrf-token': csrf },
      body: input,
    })

    formRef.value?.markSaved()

    let failed = 0
    if (created.ref && (formRef.value?.queuedPhotos ?? 0) > 0) {
      savingStep.value = 'กำลังอัปโหลดรูป…'
      failed = await formRef.value!.uploadQueued(created.ref)
    }

    if (failed > 0) {
      toast.warning('บันทึกข้อมูลแล้ว แต่อัปโหลดรูปไม่สำเร็จบางรูป', `${failed} รูป — เพิ่มใหม่ได้ในหน้าแก้ไข`)
    } else {
      toast.success('บันทึกสำเร็จ', `บันทึก ${created.name ?? 'ข้อมูล'} เรียบร้อยแล้ว`)
    }

    allowLeave()
    await navigateTo(`/locations/${created.id}`)
  } catch (err) {
    serverErrors.value = readApiFieldErrors(err)
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
  } finally {
    saving.value = false
    savingStep.value = ''
  }
}
</script>

<template>
  <AppPage id="location-new" title="บันทึกข้อมูล ตรอ." icon="i-lucide-file-plus">
    <template #toolbar>
      <UBreadcrumb :items="breadcrumb" />
    </template>

    <template #right>
      <UBadge v-if="savingStep" color="primary" variant="subtle" :label="savingStep" />
    </template>

    <InspectionLocationForm
      ref="formRef"
      :model="null"
      :server-errors="serverErrors"
      :busy="saving"
      submit-label="บันทึกข้อมูลใหม่"
      @submit="onSubmit"
      @cancel="navigateTo('/locations')"
    />
  </AppPage>
</template>
