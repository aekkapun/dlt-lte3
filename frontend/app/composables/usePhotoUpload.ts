import { joinURL } from 'ufo'
import { ALLOWED_IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES, type Upload } from '#shared/schemas/upload'

/**
 * อัปโหลดรูปของ ตรอ. แบบลื่นไหล
 *
 *  - ย่อรูปใหญ่ในเบราว์เซอร์ก่อนส่ง (ด้านยาวสุด 2048 px, JPEG คุณภาพ 0.85)
 *    รูปจากมือถือ 4–8 MB เหลือราว 300–600 KB อัปโหลดเร็วขึ้นหลายเท่าบนเครือข่ายราชการ
 *  - ส่งทีละไฟล์ พร้อมกันไม่เกิน 2 ไฟล์ เพื่อแสดงความคืบหน้าของแต่ละรูปได้
 *  - ใช้ XMLHttpRequest เพราะ fetch ยังไม่รายงานความคืบหน้าของการส่งข้อมูล
 */

export type PhotoTaskStatus = 'queued' | 'processing' | 'uploading' | 'done' | 'error'

export interface PhotoTask {
  id: string
  file: File
  name: string
  /** object URL สำหรับแสดงตัวอย่างก่อนอัปโหลดเสร็จ — null เมื่อเบราว์เซอร์แสดงไม่ได้ (เช่น HEIC) */
  previewUrl: string | null
  progress: number
  status: PhotoTaskStatus
  error: string | null
  result: Upload | null
}

const MAX_DIMENSION = 2048
const JPEG_QUALITY = 0.85
/** ย่อเฉพาะไฟล์ที่ใหญ่กว่านี้ หรือด้านยาวเกิน MAX_DIMENSION */
const COMPRESS_THRESHOLD_BYTES = 800 * 1024
const CONCURRENCY = 2

const BROWSER_RENDERABLE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

let taskSeq = 0

export function isAcceptedImage(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return (
    (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext) ||
    file.type.startsWith('image/')
  )
}

export function createPhotoTask(file: File): PhotoTask {
  return {
    id: `photo-${++taskSeq}`,
    file,
    name: file.name || `รูปภาพ-${taskSeq}.jpg`,
    previewUrl: BROWSER_RENDERABLE.includes(file.type) ? URL.createObjectURL(file) : null,
    progress: 0,
    status: 'queued',
    error: null,
    result: null,
  }
}

export function releasePhotoTask(task: PhotoTask): void {
  if (task.previewUrl) URL.revokeObjectURL(task.previewUrl)
}

async function loadBitmap(file: File): Promise<ImageBitmap | null> {
  try {
    // imageOrientation: 'from-image' — หมุนตาม EXIF ของรูปจากมือถือ
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return null
  }
}

/** ย่อรูปถ้าจำเป็น — GIF, HEIC และรูปที่ย่อแล้วใหญ่กว่าเดิมจะส่งไฟล์เดิม */
export async function compressImage(file: File): Promise<File> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file

  const bitmap = await loadBitmap(file)
  if (!bitmap) return file

  const longest = Math.max(bitmap.width, bitmap.height)

  if (file.size <= COMPRESS_THRESHOLD_BYTES && longest <= MAX_DIMENSION) {
    bitmap.close()
    return file
  }

  const scale = Math.min(1, MAX_DIMENSION / longest)
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return file
  }

  // PNG โปร่งใสจะกลายเป็นพื้นดำเมื่อแปลงเป็น JPEG — เติมพื้นขาวก่อน
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
  )

  if (!blob || blob.size >= file.size) return file

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified })
}

function uploadOne(
  endpoint: string,
  ref: string,
  file: File,
  csrf: { headerName: string; token: string | null | undefined },
  onProgress: (fraction: number) => void,
): Promise<Upload> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('ref', ref)
    form.append('files', file, file.name)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', endpoint)
    xhr.responseType = 'json'
    if (csrf.token) xhr.setRequestHeader(csrf.headerName, csrf.token)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total)
    }

    xhr.onload = () => {
      const body = xhr.response as { uploads?: Upload[]; message?: string } | null
      if (xhr.status >= 200 && xhr.status < 300 && body?.uploads?.[0]) {
        resolve(body.uploads[0])
      } else {
        reject(new Error(body?.message ?? `อัปโหลดไม่สำเร็จ (HTTP ${xhr.status})`))
      }
    }

    xhr.onerror = () => reject(new Error('การเชื่อมต่อขัดข้อง กรุณาลองใหม่'))
    xhr.send(form)
  })
}

export interface UsePhotoUploadOptions {
  /** path ของ API ที่รับไฟล์ — ค่าเริ่มต้น /api/uploads (เจ้าหน้าที่) · หน้าอัปโหลดของ ตรอ. ใช้ /api/upload-links/<token>/photos */
  endpoint?: string
}

export function usePhotoUpload(options: UsePhotoUploadOptions = {}) {
  const { csrf, headerName } = useCsrf()
  // XHR ไม่ผ่าน $fetch ของ Nuxt จึงต้องต่อ base path (เช่น /qtb-map/) เอง
  const endpoint = joinURL(useRuntimeConfig().app.baseURL || '/', options.endpoint ?? '/api/uploads')

  /**
   * อัปโหลดรายการ task ทั้งหมดของ ref — แก้ไข task ในที่ (ต้องส่ง reactive array มา)
   * คืนรายการที่อัปโหลดสำเร็จ
   */
  async function uploadTasks(ref: string, tasks: PhotoTask[]): Promise<Upload[]> {
    const pending = tasks.filter((t) => t.status === 'queued' || t.status === 'error')
    const done: Upload[] = []
    let cursor = 0

    async function worker() {
      while (cursor < pending.length) {
        const task = pending[cursor++]!

        try {
          task.error = null
          task.status = 'processing'
          task.progress = 0

          const file = await compressImage(task.file)

          if (file.size > MAX_UPLOAD_BYTES) {
            throw new Error(`ไฟล์ใหญ่เกิน ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB`)
          }

          task.status = 'uploading'
          const upload = await uploadOne(endpoint, ref, file, { headerName, token: csrf }, (fraction) => {
            task.progress = Math.round(fraction * 100)
          })

          task.progress = 100
          task.status = 'done'
          task.result = upload
          done.push(upload)
        } catch (err) {
          task.status = 'error'
          task.error = (err as Error).message
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, worker))
    return done
  }

  return { uploadTasks }
}
