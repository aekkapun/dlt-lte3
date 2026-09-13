<script setup lang="ts">
import { ALLOWED_IMAGE_EXTENSIONS, MAX_UPLOAD_FILES, type Upload } from '#shared/schemas/upload'
import {
  createPhotoTask,
  isAcceptedImage,
  releasePhotoTask,
  type PhotoTask,
} from '~/composables/usePhotoUpload'

/**
 * จัดการรูปของ ตรอ. — แทน FileUploader เดิม
 *
 * อัปโหลดง่าย:
 *  - ลากไฟล์มาวาง · กดเลือก · ถ่ายรูปจากมือถือ · วางรูปจากคลิปบอร์ด (Ctrl+V)
 *  - ย่อรูปก่อนส่ง แสดงความคืบหน้าทีละรูป ลองใหม่เฉพาะรูปที่ล้มเหลวได้
 *
 * ถ้ายังไม่มี `refCode` (หน้าบันทึกใหม่) รูปจะรออยู่ในคิว แล้วหน้าแม่เรียก `uploadQueued(ref)` หลังบันทึกข้อมูล
 */
const props = withDefaults(
  defineProps<{
    /** null = ยังไม่ได้บันทึกข้อมูล — เก็บรูปไว้ในคิวก่อน */
    refCode: string | null
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{ change: [count: number] }>()

const toast = useNotify()
const { csrf } = useCsrf()
const { uploadTasks } = usePhotoUpload()

const uploads = ref<Upload[]>([])
const tasks = ref<PhotoTask[]>([])
const loading = ref(false)
const dragDepth = ref(0)
const pickerInput = useTemplateRef<HTMLInputElement>('pickerInput')
const cameraInput = useTemplateRef<HTMLInputElement>('cameraInput')
const pendingDelete = ref<Upload | null>(null)
const deleting = ref(false)
const lightboxOpen = ref(false)
const lightboxIndex = ref(0)

const accept = [...ALLOWED_IMAGE_EXTENSIONS.map((ext) => `.${ext}`), 'image/*'].join(',')

const activeTasks = computed(() => tasks.value.filter((t) => t.status !== 'done'))
const busy = computed(() => tasks.value.some((t) => t.status === 'processing' || t.status === 'uploading'))
const queuedCount = computed(() => tasks.value.filter((t) => t.status === 'queued').length)

const lightboxPhotos = computed(() =>
  uploads.value.map((u, i) => ({ url: u.url, thumbnailUrl: u.thumbnailUrl, caption: `${i + 1}. ${u.file_name}` })),
)

watch(
  () => uploads.value.length,
  (count) => emit('change', count),
)

async function load() {
  if (!props.refCode) {
    uploads.value = []
    return
  }

  loading.value = true
  try {
    const res = await $fetch<{ uploads: Upload[] }>('/api/uploads', { query: { ref: props.refCode } })
    uploads.value = res.uploads
  } catch (err) {
    toast.error('โหลดรูปไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถโหลดรายการรูปภาพได้'))
  } finally {
    loading.value = false
  }
}

async function runUploads() {
  if (!props.refCode) return

  const saved = await uploadTasks(props.refCode, tasks.value)

  if (saved.length) {
    uploads.value = [...uploads.value, ...saved]
    toast.success('อัปโหลดสำเร็จ', `เพิ่มรูปภาพ ${saved.length} รูป`)
  }

  const failed = tasks.value.filter((t) => t.status === 'error').length
  if (failed) toast.error('อัปโหลดไม่สำเร็จบางรูป', `${failed} รูป — กดลองใหม่ที่รูปนั้น`)

  // เก็บเฉพาะรูปที่ยังไม่สำเร็จไว้ให้ลองใหม่
  for (const task of tasks.value.filter((t) => t.status === 'done')) releasePhotoTask(task)
  tasks.value = tasks.value.filter((t) => t.status !== 'done')
}

function addFiles(list: FileList | File[] | null | undefined) {
  if (props.disabled || !list) return

  const files = Array.from(list)
  const accepted = files.filter(isAcceptedImage)
  const rejected = files.length - accepted.length

  if (rejected) toast.warning('ข้ามไฟล์ที่ไม่ใช่รูปภาพ', `${rejected} ไฟล์`)
  if (!accepted.length) return

  const room = MAX_UPLOAD_FILES - activeTasks.value.length
  if (accepted.length > room) {
    toast.warning('รูปมากเกินไป', `เพิ่มได้ครั้งละไม่เกิน ${MAX_UPLOAD_FILES} รูป`)
  }

  tasks.value.push(...accepted.slice(0, Math.max(0, room)).map(createPhotoTask))

  if (props.refCode) runUploads()
}

function onPicked(event: Event) {
  const input = event.target as HTMLInputElement
  addFiles(input.files)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragDepth.value = 0
  addFiles(event.dataTransfer?.files)
}

/** วางรูปจากคลิปบอร์ด — ข้ามเมื่อผู้ใช้กำลังพิมพ์ข้อความในช่องกรอก */
function onPaste(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? []).filter(isAcceptedImage)
  if (!files.length) return

  const target = event.target as HTMLElement | null
  const typing = target?.closest('input, textarea, [contenteditable="true"]')
  if (typing && event.clipboardData?.getData('text')) return

  event.preventDefault()
  addFiles(files)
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

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target) return

  deleting.value = true
  try {
    await $fetch(`/api/uploads/${target.upload_id}`, { method: 'DELETE', headers: { 'csrf-token': csrf } })
    uploads.value = uploads.value.filter((u) => u.upload_id !== target.upload_id)
    toast.success('ลบรูปแล้ว')
    pendingDelete.value = null
  } catch (err) {
    toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบรูปภาพได้'))
  } finally {
    deleting.value = false
  }
}

function openLightbox(i: number) {
  lightboxIndex.value = i
  lightboxOpen.value = true
}

/** หน้าบันทึกใหม่เรียกหลังได้ ref — อัปโหลดรูปที่รอในคิวทั้งหมด คืนจำนวนที่ล้มเหลว */
async function uploadQueued(ref: string): Promise<number> {
  const saved = await uploadTasks(ref, tasks.value)
  if (saved.length) uploads.value = [...uploads.value, ...saved]
  return tasks.value.filter((t) => t.status === 'error').length
}

defineExpose({ uploadQueued, queuedCount, busy })

onMounted(() => {
  load()
  document.addEventListener('paste', onPaste)
})

onBeforeUnmount(() => {
  document.removeEventListener('paste', onPaste)
  for (const task of tasks.value) releasePhotoTask(task)
})

watch(() => props.refCode, load)
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- พื้นที่วางไฟล์ -->
    <div
      class="relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors"
      :class="[
        dragDepth > 0 ? 'border-primary bg-primary/10' : 'border-accented bg-elevated/40 hover:border-primary/60',
        disabled ? 'pointer-events-none opacity-60' : 'cursor-pointer',
      ]"
      role="button"
      tabindex="0"
      aria-label="เพิ่มรูปภาพ: คลิกเพื่อเลือกไฟล์ หรือลากรูปมาวาง"
      @click="pickerInput?.click()"
      @keydown.enter.prevent="pickerInput?.click()"
      @dragenter.prevent="dragDepth++"
      @dragleave.prevent="dragDepth = Math.max(0, dragDepth - 1)"
      @dragover.prevent
      @drop.prevent="onDrop"
    >
      <div class="rounded-full bg-primary/10 p-3 text-primary">
        <UIcon :name="dragDepth > 0 ? 'i-lucide-download' : 'i-lucide-image-plus'" class="size-6" />
      </div>
      <p class="font-medium text-highlighted">
        {{ dragDepth > 0 ? 'ปล่อยเพื่อเพิ่มรูป' : 'ลากรูปมาวาง หรือคลิกเพื่อเลือก' }}
      </p>
      <p class="text-xs text-muted">
        วางจากคลิปบอร์ดได้ (Ctrl+V) · ย่อขนาดให้อัตโนมัติ · ครั้งละไม่เกิน {{ MAX_UPLOAD_FILES }} รูป
      </p>

      <div class="mt-1 flex flex-wrap justify-center gap-2" @click.stop>
        <UButton icon="i-lucide-folder-open" label="เลือกรูป" size="sm" variant="soft" :disabled="disabled" @click="pickerInput?.click()" />
        <UButton
          icon="i-lucide-camera"
          label="ถ่ายรูป"
          size="sm"
          color="neutral"
          variant="outline"
          class="sm:hidden"
          :disabled="disabled"
          @click="cameraInput?.click()"
        />
      </div>

      <input ref="pickerInput" type="file" multiple :accept="accept" class="sr-only" tabindex="-1" @change="onPicked" />
      <input ref="cameraInput" type="file" accept="image/*" capture="environment" class="sr-only" tabindex="-1" @change="onPicked" />
    </div>

    <UAlert
      v-if="!refCode && queuedCount"
      color="info"
      variant="subtle"
      icon="i-lucide-clock"
      :title="`รูป ${queuedCount} รูปจะอัปโหลดทันทีหลังกดบันทึก`"
    />

    <div v-if="loading" class="grid grid-cols-3 gap-2">
      <USkeleton v-for="n in 3" :key="n" class="aspect-square rounded-lg" />
    </div>

    <ul
      v-else-if="uploads.length || activeTasks.length"
      class="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4"
    >
      <!-- รูปที่บันทึกแล้ว -->
      <li
        v-for="(item, i) in uploads"
        :key="`u-${item.upload_id}`"
        class="group relative aspect-square overflow-hidden rounded-lg border border-default bg-elevated"
      >
        <button
          type="button"
          class="block size-full"
          :aria-label="`ดูรูป ${item.file_name}`"
          @click="openLightbox(i)"
        >
          <img
            :src="item.thumbnailUrl"
            :alt="item.file_name"
            loading="lazy"
            class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            @error="($event.target as HTMLImageElement).style.visibility = 'hidden'"
          />
        </button>

        <UBadge
          v-if="i === 0"
          label="หน้าปก"
          color="primary"
          variant="solid"
          size="sm"
          class="pointer-events-none absolute left-1.5 top-1.5"
        />

        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="solid"
          size="xs"
          square
          class="absolute right-1.5 top-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          :aria-label="`ลบรูป ${item.file_name}`"
          :disabled="disabled"
          @click="pendingDelete = item"
        />
      </li>

      <!-- รูปที่กำลังอัปโหลด / รอในคิว / ล้มเหลว -->
      <li
        v-for="task in activeTasks"
        :key="task.id"
        class="relative aspect-square overflow-hidden rounded-lg border bg-elevated"
        :class="task.status === 'error' ? 'border-error' : 'border-default'"
      >
        <img v-if="task.previewUrl" :src="task.previewUrl" :alt="task.name" class="size-full object-cover" />
        <div v-else class="flex size-full flex-col items-center justify-center gap-1 p-2 text-muted">
          <UIcon name="i-lucide-image" class="size-6" />
          <span class="line-clamp-2 break-all text-center text-[10px]">{{ task.name }}</span>
        </div>

        <div
          class="absolute inset-0 flex flex-col items-center justify-end gap-1 p-2"
          :class="task.status === 'queued' ? 'bg-black/20' : 'bg-black/45'"
        >
          <template v-if="task.status === 'processing' || task.status === 'uploading'">
            <span class="text-xs font-semibold text-white">
              {{ task.status === 'processing' ? 'กำลังย่อรูป…' : `${task.progress}%` }}
            </span>
            <UProgress :model-value="task.status === 'processing' ? null : task.progress" size="xs" class="w-full" />
          </template>

          <template v-else-if="task.status === 'error'">
            <span class="line-clamp-2 text-center text-[11px] text-white">{{ task.error }}</span>
            <div class="flex gap-1">
              <UButton icon="i-lucide-rotate-cw" size="xs" color="neutral" variant="solid" aria-label="ลองใหม่" :disabled="!refCode" @click="retry(task)" />
              <UButton icon="i-lucide-x" size="xs" color="error" variant="solid" aria-label="เอาออก" @click="removeTask(task)" />
            </div>
          </template>

          <template v-else>
            <UBadge label="รอบันทึก" color="neutral" variant="solid" size="sm" />
          </template>
        </div>

        <UButton
          v-if="task.status === 'queued'"
          icon="i-lucide-x"
          color="neutral"
          variant="solid"
          size="xs"
          square
          class="absolute right-1.5 top-1.5"
          aria-label="เอารูปออกจากคิว"
          @click="removeTask(task)"
        />
      </li>
    </ul>

    <p v-else class="py-2 text-center text-sm text-muted">ยังไม่มีรูปภาพ</p>

    <p v-if="busy" class="flex items-center gap-2 text-xs text-muted" role="status">
      <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
      กำลังอัปโหลด — ทำงานอื่นในหน้านี้ต่อได้เลย
    </p>

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="ลบรูปภาพ"
      :message="`ต้องการลบรูป ${pendingDelete?.file_name ?? ''} ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`"
      confirm-label="ลบรูป"
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />

    <PhotoLightbox v-model:open="lightboxOpen" v-model:index="lightboxIndex" :photos="lightboxPhotos" />
  </div>
</template>
