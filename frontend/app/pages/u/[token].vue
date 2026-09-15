<script setup lang="ts">
import { UPLOAD_LINK_STATUS_LABEL, type PublicLinkPhoto, type PublicUploadLinkView } from '#shared/upload-link'
import type { Upload } from '#shared/schemas/upload'
import {
  createPhotoTask,
  isAcceptedImage,
  releasePhotoTask,
  type PhotoTask,
} from '~/composables/usePhotoUpload'

/**
 * หน้าให้ ตรอ. อัปโหลดรูปเอง — เปิดจากลิงก์ที่เจ้าหน้าที่ส่งให้ ไม่ต้องเข้าสู่ระบบ
 * สิทธิ์ทั้งหมดตรวจจาก token ฝั่ง server (/api/upload-links/:token)
 */
definePageMeta({ layout: 'blank' })

const route = useRoute()
const token = computed(() => String(route.params.token ?? ''))
const toast = useNotify()

useHead({
  title: 'อัปโหลดรูปสถานตรวจสภาพรถ',
  meta: [
    // URL มี token — ห้ามส่งต่อใน Referer และห้าม search engine เก็บ
    { name: 'referrer', content: 'no-referrer' },
    { name: 'robots', content: 'noindex, nofollow' },
  ],
})

const { data, error, refresh } = await useFetch<PublicUploadLinkView>(
  () => `/api/upload-links/${encodeURIComponent(token.value)}`,
  { key: `upload-link-${token.value}` },
)

const { uploadTasks } = usePhotoUpload({ endpoint: `/api/upload-links/${encodeURIComponent(token.value)}/photos` })

const tasks = ref<PhotoTask[]>([])
const uploading = ref(false)
const pickerInput = useTemplateRef<HTMLInputElement>('pickerInput')
const cameraInput = useTemplateRef<HTMLInputElement>('cameraInput')
const deleting = ref<number | null>(null)
const lightboxOpen = ref(false)
const lightboxIndex = ref(0)

const view = computed(() => data.value)
const active = computed(() => view.value?.status === 'active')
const myPhotos = computed(() => view.value?.photos.filter((p) => p.mine) ?? [])
const otherPhotos = computed(() => view.value?.photos.filter((p) => !p.mine) ?? [])
const pendingCount = computed(() => tasks.value.filter((t) => t.status !== 'done').length)
const remaining = computed(() => Math.max(0, (view.value?.remaining ?? 0) - pendingCount.value))

const lightboxPhotos = computed(() =>
  (view.value?.photos ?? []).map((p, i) => ({ url: p.url, thumbnailUrl: p.thumbnailUrl, caption: `รูปที่ ${i + 1}` })),
)

const expiresText = computed(() => {
  const seconds = view.value?.expiresInSeconds ?? 0
  if (seconds <= 0) return ''
  const expires = new Date(Date.now() + seconds * 1000)
  return expires.toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'short' })
})

const errorMessage = computed(() => {
  const err = error.value as { data?: { message?: string } } | null
  return err?.data?.message ?? 'ลิงก์ไม่ถูกต้อง หรือถูกยกเลิกแล้ว กรุณาติดต่อเจ้าหน้าที่ขนส่ง'
})

function addFiles(list: FileList | File[] | null) {
  if (!list || !active.value) return
  const files = Array.from(list).filter(isAcceptedImage)
  if (files.length === 0) {
    toast.error('ไฟล์นี้ไม่ใช่รูปภาพ', 'รองรับรูป JPG, PNG, WEBP และ GIF')
    return
  }
  const allowed = files.slice(0, remaining.value)
  if (allowed.length < files.length) {
    toast.warning('เกินจำนวนที่อัปโหลดได้', `อัปโหลดได้อีก ${remaining.value} รูป`)
  }
  tasks.value.push(...allowed.map(createPhotoTask))
  runUploads()
}

async function runUploads() {
  if (uploading.value) return
  uploading.value = true
  try {
    while (tasks.value.some((t) => t.status === 'queued')) {
      const saved: Upload[] = await uploadTasks('', tasks.value)
      if (saved.length === 0) break
    }
  } finally {
    uploading.value = false
  }

  const done = tasks.value.filter((t) => t.status === 'done')
  if (done.length) {
    done.forEach(releasePhotoTask)
    tasks.value = tasks.value.filter((t) => t.status !== 'done')
    toast.success(`อัปโหลดแล้ว ${done.length} รูป`)
    await refresh()
  }
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement
  addFiles(input.files)
  input.value = ''
}

function retry(task: PhotoTask) {
  task.status = 'queued'
  task.error = null
  runUploads()
}

function removeTask(task: PhotoTask) {
  releasePhotoTask(task)
  tasks.value = tasks.value.filter((t) => t.id !== task.id)
}

async function removePhoto(photo: PublicLinkPhoto) {
  if (!window.confirm('ลบรูปนี้หรือไม่?')) return
  deleting.value = photo.id
  try {
    await useNuxtApp().$apiFetch(`/api/upload-links/${encodeURIComponent(token.value)}/photos/${photo.id}`, {
      method: 'DELETE',
    })
    toast.success('ลบรูปแล้ว')
    await refresh()
  } catch (err) {
    toast.error('ลบรูปไม่สำเร็จ', readApiMessage(err, 'กรุณาลองใหม่อีกครั้ง'))
  } finally {
    deleting.value = null
  }
}

function openPhoto(photo: PublicLinkPhoto) {
  lightboxIndex.value = view.value?.photos.findIndex((p) => p.id === photo.id) ?? 0
  lightboxOpen.value = true
}

onBeforeUnmount(() => tasks.value.forEach(releasePhotoTask))
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center gap-5 px-4 pb-28 pt-6 sm:pt-10">
    <UPageCard variant="subtle" class="w-full max-w-2xl bg-default/95 shadow-2xl shadow-black/25 ring-white/20 backdrop-blur">
      <div class="flex items-center gap-3">
        <BrandMark size="lg" collapsed />
        <div class="min-w-0">
          <p class="text-lg font-semibold text-highlighted">อัปโหลดรูปสถานตรวจสภาพรถ</p>
          <p class="text-sm text-muted">กรมการขนส่งทางบก · แผนที่ ตรอ.</p>
        </div>
      </div>

      <!-- ลิงก์ผิดหรือถูกยกเลิก -->
      <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-link-2-off" :title="errorMessage" />

      <template v-else-if="view">
        <!-- ปิดหรือหมดอายุ -->
        <UAlert
          v-if="view.status === 'disabled' || view.status === 'expired'"
          color="warning"
          variant="subtle"
          icon="i-lucide-lock"
          :title="view.status === 'expired' ? 'ลิงก์นี้หมดอายุแล้ว' : 'ลิงก์นี้ปิดรับรูปแล้ว'"
          description="กรุณาติดต่อเจ้าหน้าที่สำนักงานขนส่งเพื่อขอลิงก์ใหม่"
        />

        <template v-else>
          <div class="rounded-xl border border-default bg-elevated/40 p-4">
            <p class="text-xs text-muted">สถานตรวจสภาพรถ</p>
            <p class="text-lg font-semibold text-highlighted">{{ view.location?.name || '—' }}</p>
            <p v-if="view.location?.address" class="text-sm text-muted">{{ view.location.address }}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <UBadge
                :color="view.status === 'active' ? 'success' : 'warning'"
                variant="subtle"
                :label="UPLOAD_LINK_STATUS_LABEL[view.status]"
              />
              <UBadge color="neutral" variant="subtle" :label="`อัปโหลดได้อีก ${remaining} รูป`" />
              <UBadge v-if="expiresText" color="neutral" variant="subtle" icon="i-lucide-clock" :label="`ถึง ${expiresText}`" />
            </div>
          </div>

          <UAlert
            v-if="view.status === 'full'"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-check"
            title="อัปโหลดครบจำนวนแล้ว ขอบคุณครับ"
            description="หากต้องการเพิ่มรูป กรุณาติดต่อเจ้าหน้าที่สำนักงานขนส่ง"
          />

          <!-- คำแนะนำ -->
          <div v-if="active" class="rounded-xl bg-primary/5 p-4 text-sm">
            <p class="mb-2 font-medium text-highlighted">รูปที่แนะนำ</p>
            <ul class="grid gap-1.5 text-toned sm:grid-cols-2">
              <li class="flex gap-2"><UIcon name="i-lucide-store" class="mt-0.5 size-4 shrink-0 text-primary" />ด้านหน้าสถานตรวจ เห็นป้ายชื่อชัดเจน</li>
              <li class="flex gap-2"><UIcon name="i-lucide-car" class="mt-0.5 size-4 shrink-0 text-primary" />บริเวณที่ตรวจสภาพรถ</li>
              <li class="flex gap-2"><UIcon name="i-lucide-badge-check" class="mt-0.5 size-4 shrink-0 text-primary" />ใบอนุญาตหรือป้ายที่ติดแสดง</li>
              <li class="flex gap-2"><UIcon name="i-lucide-map-pin" class="mt-0.5 size-4 shrink-0 text-primary" />ทางเข้าหรือจุดสังเกตใกล้เคียง</li>
            </ul>
            <p class="mt-2 text-xs text-muted">ไม่ควรมีใบหน้าบุคคลหรือทะเบียนรถลูกค้าที่อ่านได้ชัด</p>
          </div>

          <!-- อัปโหลด -->
          <div v-if="active" class="grid gap-3 sm:grid-cols-2">
            <UButton
              icon="i-lucide-camera"
              label="ถ่ายรูป"
              size="xl"
              block
              :disabled="remaining <= 0"
              @click="cameraInput?.click()"
            />
            <UButton
              icon="i-lucide-images"
              label="เลือกรูปจากเครื่อง"
              size="xl"
              color="neutral"
              variant="outline"
              block
              :disabled="remaining <= 0"
              @click="pickerInput?.click()"
            />
            <input ref="cameraInput" type="file" accept="image/*" capture="environment" class="sr-only" tabindex="-1" @change="onPicked" />
            <input ref="pickerInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="sr-only" tabindex="-1" @change="onPicked" />
          </div>

          <!-- กำลังอัปโหลด -->
          <div v-if="tasks.length" class="grid grid-cols-3 gap-2 sm:grid-cols-4">
            <div v-for="task in tasks" :key="task.id" class="relative aspect-square overflow-hidden rounded-lg bg-elevated">
              <img v-if="task.previewUrl" :src="task.previewUrl" :alt="task.name" class="size-full object-cover" />
              <div class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 p-2 text-center text-xs text-white">
                <template v-if="task.status === 'error'">
                  <UIcon name="i-lucide-circle-alert" class="size-5" />
                  <span class="line-clamp-2">{{ task.error }}</span>
                  <div class="flex gap-1">
                    <UButton size="xs" color="neutral" label="ลองใหม่" @click="retry(task)" />
                    <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="เอาออก" class="text-white" @click="removeTask(task)" />
                  </div>
                </template>
                <template v-else>
                  <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
                  <span>{{ task.status === 'uploading' ? `${task.progress}%` : 'กำลังเตรียม…' }}</span>
                </template>
              </div>
            </div>
          </div>

          <!-- รูปของฉัน -->
          <div v-if="myPhotos.length" class="flex flex-col gap-2">
            <p class="text-sm font-medium text-highlighted">รูปที่อัปโหลดผ่านลิงก์นี้ ({{ myPhotos.length }})</p>
            <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
              <div v-for="photo in myPhotos" :key="photo.id" class="group relative aspect-square overflow-hidden rounded-lg bg-elevated">
                <button type="button" class="block size-full" :aria-label="`ดูรูป ${photo.id}`" @click="openPhoto(photo)">
                  <img :src="photo.thumbnailUrl" alt="" loading="lazy" class="size-full object-cover" />
                </button>
                <UButton
                  v-if="view.status === 'active' || view.status === 'full'"
                  icon="i-lucide-trash-2"
                  color="error"
                  size="xs"
                  class="absolute right-1 top-1"
                  :loading="deleting === photo.id"
                  aria-label="ลบรูปนี้"
                  @click="removePhoto(photo)"
                />
              </div>
            </div>
          </div>

          <!-- รูปที่มีอยู่แล้ว -->
          <div v-if="otherPhotos.length" class="flex flex-col gap-2">
            <p class="text-sm font-medium text-highlighted">รูปที่มีในระบบแล้ว ({{ otherPhotos.length }})</p>
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
              <button
                v-for="photo in otherPhotos"
                :key="photo.id"
                type="button"
                class="aspect-square overflow-hidden rounded-lg bg-elevated"
                :aria-label="`ดูรูป ${photo.id}`"
                @click="openPhoto(photo)"
              >
                <img :src="photo.thumbnailUrl" alt="" loading="lazy" class="size-full object-cover" />
              </button>
            </div>
          </div>
        </template>
      </template>

      <p class="border-t border-default pt-3 text-center text-xs text-muted">
        ลิงก์นี้ใช้สำหรับสถานตรวจสภาพรถแห่งนี้เท่านั้น กรุณาอย่าส่งต่อ · รูปที่อัปโหลดอาจแสดงบนแผนที่ ตรอ. ของกรมการขนส่งทางบก
      </p>
    </UPageCard>

    <PhotoLightbox v-model:open="lightboxOpen" v-model:index="lightboxIndex" :photos="lightboxPhotos" />
  </div>
</template>
