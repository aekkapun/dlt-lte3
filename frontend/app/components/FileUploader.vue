<script setup lang="ts">
import {
  ALLOWED_IMAGE_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  type Upload,
} from '#shared/schemas/upload'

/**
 * M-9 — อัปโหลดและจัดการรูปภาพของสถานตรวจสภาพรถ
 *
 * แทน `kartik\widgets\FileInput` (bootstrap-fileinput) ใน `views/location/_form.php:124-140`
 * และแกลเลอรี `dosamigos\gallery\Gallery` ใน `views/location/view.php:59`
 *
 * ไฟล์ทั้งหมดเสิร์ฟผ่าน `/api/files/...` ซึ่งตรวจสิทธิ์ก่อนเสมอ
 * ไม่ใช่ static file ใน document root แบบระบบเดิม
 */

const props = defineProps<{
  /** รหัสอ้างอิงโฟลเดอร์ — ต้องมีข้อมูล ตรอ. ที่ใช้ ref นี้อยู่จริง */
  refCode: string
  disabled?: boolean
}>()

const toast = useNotify()
const { csrf } = useCsrf()

const uploads = shallowRef<Upload[]>([])
const pending = ref(false)
const uploading = ref(false)
const dragOver = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const pendingDelete = ref<Upload | null>(null)
const deleting = ref(false)
const lightbox = ref<Upload | null>(null)

const accept = ALLOWED_IMAGE_EXTENSIONS.map((ext) => `.${ext}`).join(',')
const maxMb = Math.round(MAX_UPLOAD_BYTES / 1048576)

async function load() {
  pending.value = true
  try {
    const res = await $fetch<{ uploads: Upload[] }>('/api/uploads', {
      query: { ref: props.refCode },
    })
    uploads.value = res.uploads
  } catch (err) {
    toast.error('โหลดรูปไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถโหลดรายการรูปภาพได้'))
  } finally {
    pending.value = false
  }
}

async function upload(files: FileList | File[]) {
  const list = Array.from(files)

  if (list.length === 0) return

  if (list.length > MAX_UPLOAD_FILES) {
    toast.warning('ไฟล์มากเกินไป', `อัปโหลดได้ครั้งละไม่เกิน ${MAX_UPLOAD_FILES} ไฟล์`)
    return
  }

  const tooLarge = list.find((f) => f.size > MAX_UPLOAD_BYTES)

  if (tooLarge) {
    toast.warning('ไฟล์ใหญ่เกินไป', `${tooLarge.name} มีขนาดเกิน ${maxMb} MB`)
    return
  }

  const form = new FormData()
  form.append('ref', props.refCode)
  for (const file of list) form.append('files', file, file.name)

  uploading.value = true

  try {
    const res = await $fetch<{ uploads: Upload[] }>('/api/uploads', {
      method: 'POST',
      headers: { 'csrf-token': csrf },
      body: form,
    })

    uploads.value = [...uploads.value, ...res.uploads]
    toast.success('อัปโหลดสำเร็จ', `เพิ่มรูปภาพ ${res.uploads.length} ไฟล์`)
  } catch (err) {
    toast.error('อัปโหลดไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถอัปโหลดไฟล์ได้'))
    // ไฟล์บางส่วนอาจถูกบันทึกไปแล้วก่อนเกิดข้อผิดพลาด จึงโหลดรายการใหม่ให้ตรงกับความจริง
    await load()
  } finally {
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

async function confirmDelete() {
  const target = pendingDelete.value

  if (!target) return

  deleting.value = true

  try {
    await $fetch(`/api/uploads/${target.upload_id}`, {
      method: 'DELETE',
      headers: { 'csrf-token': csrf },
    })

    uploads.value = uploads.value.filter((u) => u.upload_id !== target.upload_id)
    toast.success('ลบสำเร็จ', 'ลบรูปภาพเรียบร้อยแล้ว')
  } catch (err) {
    toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบรูปภาพได้'))
  } finally {
    deleting.value = false
    pendingDelete.value = null
  }
}

function onDrop(e: DragEvent) {
  dragOver.value = false
  if (props.disabled || uploading.value || !e.dataTransfer?.files) return
  upload(e.dataTransfer.files)
}

onMounted(load)

watch(() => props.refCode, load)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition-colors"
      :class="dragOver ? 'border-primary bg-primary/5' : 'border-accented bg-elevated/40'"
      @dragover.prevent="dragOver = true"
      @dragleave.prevent="dragOver = false"
      @drop.prevent="onDrop"
    >
      <div class="rounded-full bg-primary/10 p-3 text-primary">
        <UIcon name="i-lucide-image-up" class="size-6" />
      </div>
      <p class="font-medium text-highlighted">ลากไฟล์รูปมาวางที่นี่ หรือเลือกจากเครื่อง</p>
      <p class="text-xs text-muted">
        รองรับ {{ ALLOWED_IMAGE_EXTENSIONS.join(', ') }} · ไม่เกิน {{ maxMb }} MB ต่อไฟล์ ·
        ครั้งละไม่เกิน {{ MAX_UPLOAD_FILES }} ไฟล์
      </p>

      <input
        ref="fileInput"
        type="file"
        multiple
        class="sr-only"
        :accept="accept"
        :disabled="disabled || uploading"
        @change="upload(($event.target as HTMLInputElement).files ?? [])"
      />

      <UButton
        icon="i-lucide-upload"
        label="เลือกไฟล์รูปภาพ"
        variant="soft"
        class="mt-1"
        :loading="uploading"
        :disabled="disabled"
        @click="fileInput?.click()"
      />
    </div>

    <div v-if="pending" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <USkeleton v-for="n in 4" :key="n" class="aspect-square rounded-lg" />
    </div>

    <p v-else-if="uploads.length === 0" class="py-4 text-center text-sm text-muted">
      ยังไม่มีรูปภาพ
    </p>

    <ul v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <li
        v-for="item in uploads"
        :key="item.upload_id"
        class="group overflow-hidden rounded-lg border border-default bg-default"
      >
        <button
          type="button"
          class="block w-full overflow-hidden"
          :aria-label="`ดูรูป ${item.file_name} ขนาดเต็ม`"
          @click="lightbox = item"
        >
          <img
            :src="item.thumbnailUrl"
            :alt="item.file_name"
            loading="lazy"
            class="aspect-square w-full bg-elevated object-cover transition-transform group-hover:scale-105"
          />
        </button>
        <div class="flex items-center justify-between gap-2 p-2">
          <span class="min-w-0 truncate text-xs text-muted" :title="item.file_name">
            {{ item.file_name }}
          </span>
          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="xs"
            square
            :aria-label="`ลบรูป ${item.file_name}`"
            :disabled="disabled"
            @click="pendingDelete = item"
          />
        </div>
      </li>
    </ul>

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="ยืนยันการลบรูปภาพ"
      :message="`ต้องการลบรูป ${pendingDelete?.file_name ?? ''} ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`"
      confirm-label="ลบ"
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />

    <UModal
      :open="lightbox !== null"
      :title="lightbox?.file_name"
      fullscreen
      :ui="{ body: 'flex items-center justify-center bg-black/90 sm:p-4' }"
      @update:open="(v: boolean) => !v && (lightbox = null)"
    >
      <template #body>
        <img
          v-if="lightbox"
          :src="lightbox.url"
          :alt="lightbox.file_name"
          class="max-h-full max-w-full object-contain"
        />
      </template>
    </UModal>
  </div>
</template>
