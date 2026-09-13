<script setup lang="ts">
import type { InspectionLocationInput } from '#shared/schemas/inspection-location'

/**
 * M-6 — บันทึกข้อมูลสถานตรวจสภาพรถใหม่
 *
 * แทน `LocationController::actionCreate()` ซึ่งในระบบเดิมใช้งานไม่ได้เลย
 * (โค้ดถูก comment ทิ้งแล้ว render view `line` ที่ไม่มีอยู่จริง — Phase 0 ภาคผนวก A)
 *
 * ขั้นตอน: บันทึกข้อมูลก่อน → ระบบสร้าง `ref` ให้ → จึงอัปโหลดรูปได้
 * ต่างจากระบบเดิมที่ให้ browser ถือ `ref` ไว้ใน hidden input ตั้งแต่ต้น
 * ซึ่งเป็นต้นเหตุให้ปลอมค่าแล้วเขียนไฟล์นอกโฟลเดอร์ได้ (Phase 0 SEC-2)
 */

useHead({ title: 'บันทึกข้อมูลสถานตรวจสภาพรถ' })

const toast = useNotify()
const { csrf } = useCsrf()

const saving = ref(false)
const serverErrors = ref<Record<string, string[]>>({})

const breadcrumb = [
  { label: 'จัดการข้อมูล ตรอ.', icon: 'i-lucide-building-2', to: '/locations' },
  { label: 'บันทึกข้อมูลใหม่' },
]

async function onSubmit(input: InspectionLocationInput) {
  saving.value = true
  serverErrors.value = {}

  try {
    const created = await $fetch<{ id: number }>('/api/inspection-locations', {
      method: 'POST',
      headers: { 'csrf-token': csrf },
      body: input,
    })

    toast.success('บันทึกสำเร็จ', 'บันทึกข้อมูลเรียบร้อยแล้ว ต่อไปสามารถเพิ่มรูปภาพได้')

    await navigateTo(`/locations/${created.id}`)
  } catch (err) {
    serverErrors.value = readApiFieldErrors(err)
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppPage id="location-new" title="บันทึกข้อมูล ตรอ." icon="i-lucide-file-plus">
    <template #toolbar>
      <UBreadcrumb :items="breadcrumb" />
    </template>

    <div class="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <UAlert
        color="info"
        variant="subtle"
        icon="i-lucide-info"
        title="บันทึกข้อมูลให้เรียบร้อยก่อน"
        description="จากนั้นระบบจะพาไปยังหน้าแก้ไขเพื่อเพิ่มรูปภาพสถานที่"
      />

      <InspectionLocationForm
        :model="null"
        :server-errors="serverErrors"
        :busy="saving"
        @submit="onSubmit"
        @cancel="navigateTo('/locations')"
      />
    </div>
  </AppPage>
</template>
