<script setup lang="ts">
import {
  UPLOAD_LINK_DAY_OPTIONS,
  UPLOAD_LINK_DEFAULT_DAYS,
  UPLOAD_LINK_STATUS_LABEL,
  type UploadLinkDays,
  type UploadLinkInfo,
  type UploadLinkStatus,
} from '#shared/upload-link'

/**
 * ลิงก์ให้ ตรอ. อัปโหลดรูปเอง — เจ้าหน้าที่สร้าง คัดลอก/ส่ง เปิดหรือปิด และต่ออายุลิงก์
 *
 * ตรอ. เปิดลิงก์ได้โดยไม่ต้องมีบัญชี ลิงก์มีวันหมดอายุและจำกัดจำนวนรูป
 * สร้างลิงก์ใหม่ = ลิงก์เดิมใช้ไม่ได้ทันที
 */
const props = defineProps<{ locationId: number; locationName?: string | null }>()
const emit = defineEmits<{ changed: [] }>()

const toast = useNotify()

const loading = ref(true)
const busy = ref(false)
const loadError = ref<string | null>(null)
const link = ref<UploadLinkInfo | null>(null)
const canCreate = ref(true)
const days = ref<UploadLinkDays>(UPLOAD_LINK_DEFAULT_DAYS)
const confirmRegenerate = ref(false)
const qrDataUrl = ref<string | null>(null)
const showQr = ref(false)

const endpoint = computed(() => `/api/inspection-locations/${props.locationId}/upload-link`)

const dayItems = UPLOAD_LINK_DAY_OPTIONS.map((d) => ({ label: `${d} วัน`, value: d }))

const statusColor: Record<UploadLinkStatus, 'success' | 'neutral' | 'warning' | 'error'> = {
  active: 'success',
  disabled: 'neutral',
  expired: 'warning',
  full: 'warning',
}

async function load() {
  loading.value = true
  loadError.value = null
  try {
    const res = await $fetch<{ canCreate: boolean; link: UploadLinkInfo | null }>(endpoint.value)
    canCreate.value = res.canCreate
    setLink(res.link)
  } catch (err) {
    loadError.value = readApiMessage(err, 'โหลดข้อมูลลิงก์ไม่สำเร็จ')
  } finally {
    loading.value = false
  }
}

function setLink(value: UploadLinkInfo | null) {
  const urlChanged = value?.url !== link.value?.url
  link.value = value
  if (urlChanged) {
    qrDataUrl.value = null
    showQr.value = false
  }
}

async function create() {
  busy.value = true
  try {
    const regenerating = Boolean(link.value)
    const res = await useNuxtApp().$apiFetch<{ link: UploadLinkInfo }>(endpoint.value, {
      method: 'POST',
      body: { days: days.value },
    })
    setLink(res.link)
    confirmRegenerate.value = false
    toast.success(regenerating ? 'สร้างลิงก์ใหม่แล้ว ลิงก์เดิมใช้ไม่ได้แล้ว' : 'สร้างลิงก์แล้ว')
    emit('changed')
  } catch (err) {
    toast.error('สร้างลิงก์ไม่สำเร็จ', readApiMessage(err, 'กรุณาลองใหม่อีกครั้ง'))
  } finally {
    busy.value = false
  }
}

async function update(body: { enabled?: boolean; days?: number }, successMessage: string) {
  busy.value = true
  try {
    const res = await useNuxtApp().$apiFetch<{ link: UploadLinkInfo }>(endpoint.value, { method: 'PATCH', body })
    setLink(res.link)
    toast.success(successMessage)
    emit('changed')
  } catch (err) {
    toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'กรุณาลองใหม่อีกครั้ง'))
  } finally {
    busy.value = false
  }
}

const enabledModel = computed({
  get: () => link.value?.enabled ?? false,
  set: (value: boolean) => {
    update({ enabled: value }, value ? 'เปิดรับรูปแล้ว' : 'ปิดลิงก์แล้ว ตรอ. จะอัปโหลดไม่ได้')
  },
})

function extend() {
  update({ days: days.value }, `ต่ออายุลิงก์ ${days.value} วันแล้ว`)
}

async function copyLink() {
  if (!link.value) return
  try {
    await navigator.clipboard.writeText(link.value.url)
    toast.success('คัดลอกลิงก์แล้ว')
  } catch {
    toast.error('คัดลอกไม่สำเร็จ', 'กรุณาเลือกข้อความในช่องแล้วคัดลอกเอง')
  }
}

const shareText = computed(() => {
  const name = props.locationName ? ` ${props.locationName}` : ''
  return `กรมการขนส่งทางบก ขอเชิญ ตรอ.${name} อัปโหลดรูปสถานตรวจสภาพรถสำหรับแผนที่ ตรอ. ผ่านลิงก์นี้\n${link.value?.url ?? ''}`
})

const lineShareUrl = computed(() => `https://line.me/R/msg/text/?${encodeURIComponent(shareText.value)}`)

async function toggleQr() {
  showQr.value = !showQr.value
  if (showQr.value && !qrDataUrl.value && link.value) {
    const QRCode = await import('qrcode')
    qrDataUrl.value = await QRCode.toDataURL(link.value.url, { width: 240, margin: 1 })
  }
}

function durationText(seconds: number): string {
  if (seconds <= 0) return 'หมดอายุแล้ว'
  const daysLeft = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3600)
  if (daysLeft > 0) return `หมดอายุในอีก ${daysLeft} วัน${hours ? ` ${hours} ชั่วโมง` : ''}`
  if (hours > 0) return `หมดอายุในอีก ${hours} ชั่วโมง`
  return `หมดอายุในอีก ${Math.max(1, Math.floor(seconds / 60))} นาที`
}

function agoText(seconds: number | null): string {
  if (seconds === null) return 'ยังไม่มีรูปจาก ตรอ.'
  if (seconds < 60) return 'รูปล่าสุดเมื่อสักครู่'
  if (seconds < 3600) return `รูปล่าสุด ${Math.floor(seconds / 60)} นาทีที่แล้ว`
  if (seconds < 86_400) return `รูปล่าสุด ${Math.floor(seconds / 3600)} ชั่วโมงที่แล้ว`
  return `รูปล่าสุด ${Math.floor(seconds / 86_400)} วันที่แล้ว`
}

onMounted(load)
watch(() => props.locationId, load)
</script>

<template>
  <UPageCard
    variant="subtle"
    title="ลิงก์ให้ ตรอ. อัปโหลดรูปเอง"
    description="ส่งลิงก์ให้ ตรอ. ถ่ายและอัปโหลดรูปได้โดยไม่ต้องมีบัญชี เปิดหรือปิดลิงก์ได้ตลอดเวลา"
    icon="i-lucide-link"
    :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary', container: 'gap-y-4' }"
  >
    <div v-if="loading" class="space-y-2">
      <USkeleton class="h-9 w-full" />
      <USkeleton class="h-5 w-2/3" />
    </div>

    <UAlert v-else-if="loadError" color="error" variant="subtle" icon="i-lucide-circle-x" :title="loadError">
      <template #actions>
        <UButton label="ลองใหม่" color="error" variant="outline" size="sm" @click="load" />
      </template>
    </UAlert>

    <!-- ยังไม่มีลิงก์ -->
    <div v-else-if="!link" class="flex flex-col gap-3">
      <UAlert
        v-if="!canCreate"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        title="ตรอ. นี้ยังไม่มีรหัสอ้างอิงรูปภาพ กรุณาบันทึกข้อมูลก่อนสร้างลิงก์"
      />
      <div class="flex flex-wrap items-end gap-2">
        <UFormField label="เปิดลิงก์นาน" class="w-36">
          <USelect v-model="days" :items="dayItems" class="w-full" :disabled="busy || !canCreate" />
        </UFormField>
        <UButton icon="i-lucide-link-2" label="สร้างลิงก์" :loading="busy" :disabled="!canCreate" @click="create" />
      </div>
      <p class="text-xs text-muted">ลิงก์หนึ่งรับได้ไม่เกิน 30 รูป และหมดอายุตามระยะเวลาที่เลือก</p>
    </div>

    <!-- มีลิงก์แล้ว -->
    <div v-else class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <UBadge :color="statusColor[link.status]" variant="subtle" size="lg" :label="UPLOAD_LINK_STATUS_LABEL[link.status]" />
          <span class="text-sm text-muted">{{ durationText(link.expiresInSeconds) }}</span>
        </div>
        <USwitch v-model="enabledModel" label="เปิดรับรูป" :disabled="busy" />
      </div>

      <div class="flex gap-2">
        <UInput :model-value="link.url" readonly class="min-w-0 flex-1" aria-label="ลิงก์อัปโหลดรูป" @focus="($event.target as HTMLInputElement).select()" />
        <UButton icon="i-lucide-copy" label="คัดลอก" color="neutral" variant="outline" @click="copyLink" />
      </div>

      <div class="flex flex-wrap gap-2">
        <UButton
          :to="lineShareUrl"
          target="_blank"
          rel="noopener noreferrer"
          icon="i-lucide-message-circle"
          label="ส่งทาง LINE"
          color="success"
          variant="soft"
        />
        <UButton icon="i-lucide-qr-code" :label="showQr ? 'ซ่อน QR' : 'แสดง QR'" color="neutral" variant="outline" @click="toggleQr" />
        <UButton :to="link.url" target="_blank" rel="noopener noreferrer" icon="i-lucide-external-link" label="เปิดดู" color="neutral" variant="ghost" />
      </div>

      <div v-if="showQr" class="flex flex-col items-center gap-2 rounded-lg bg-white p-3">
        <img v-if="qrDataUrl" :src="qrDataUrl" alt="QR code ลิงก์อัปโหลดรูป" class="size-48" />
        <USkeleton v-else class="size-48" />
        <p class="text-xs text-neutral-600">ให้ ตรอ. สแกนด้วยกล้องมือถือ</p>
      </div>

      <div class="grid gap-2 text-sm sm:grid-cols-2">
        <div class="rounded-lg border border-default px-3 py-2">
          <p class="text-xs text-muted">อัปโหลดผ่านลิงก์นี้</p>
          <p class="font-semibold text-highlighted">{{ link.uploadCount }} / {{ link.maxUploads }} รูป</p>
        </div>
        <div class="rounded-lg border border-default px-3 py-2">
          <p class="text-xs text-muted">กิจกรรมล่าสุด</p>
          <p class="font-semibold text-highlighted">{{ agoText(link.lastUploadSecondsAgo) }}</p>
        </div>
      </div>

      <div class="flex flex-wrap items-end gap-2 border-t border-default pt-4">
        <UFormField label="ต่ออายุนับจากตอนนี้" class="w-40">
          <USelect v-model="days" :items="dayItems" class="w-full" :disabled="busy" />
        </UFormField>
        <UButton icon="i-lucide-calendar-plus" label="ต่ออายุ" color="neutral" variant="outline" :loading="busy" @click="extend" />
        <UButton
          icon="i-lucide-refresh-cw"
          label="สร้างลิงก์ใหม่"
          color="error"
          variant="ghost"
          class="ms-auto"
          :disabled="busy"
          @click="confirmRegenerate = true"
        />
      </div>
    </div>

    <ConfirmDialog
      :open="confirmRegenerate"
      title="สร้างลิงก์ใหม่"
      message="ลิงก์เดิมจะใช้ไม่ได้ทันที และจำนวนรูปจะเริ่มนับใหม่ รูปที่อัปโหลดไปแล้วยังอยู่ครบ ต้องการสร้างลิงก์ใหม่หรือไม่?"
      confirm-label="สร้างลิงก์ใหม่"
      :busy="busy"
      @confirm="create"
      @cancel="confirmRegenerate = false"
    />
  </UPageCard>
</template>
