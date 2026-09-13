import type { Paginated } from '#shared/schemas/pagination'
import { YII_DEFAULT_PAGE_SIZE } from '#shared/schemas/pagination'

/**
 * สถานะของรายการแบบแบ่งหน้า + ค้นหา + เรียงลำดับ
 *
 * รวม boilerplate ที่ระบบเดิมคัดลอกซ้ำในทุก `*Search` + GridView (Phase 0 DUP-3)
 * ใช้ได้กับทุก endpoint ที่คืนรูปแบบ `Paginated<T>`
 *
 * กฎข้อ 4: composable ใช้ `$fetch()` ไม่ใช่ `useFetch()`
 */

export interface ApiErrorShape {
  statusCode?: number
  data?: { message?: string; data?: { errors?: Record<string, string[]> } }
}

/** ดึงข้อความ error ที่อ่านรู้เรื่องจาก response ของ Nitro */
export function readApiMessage(err: unknown, fallback: string): string {
  return (err as ApiErrorShape)?.data?.message ?? fallback
}

/** ดึง validation error รายฟิลด์ (รูปแบบเดียวกับ `$model->errors` ของ Yii2) */
export function readApiFieldErrors(err: unknown): Record<string, string[]> {
  return (err as ApiErrorShape)?.data?.data?.errors ?? {}
}

export interface ListQueryOptions<F extends Record<string, string>> {
  endpoint: string
  /** ค่าเริ่มต้นของตัวกรอง — กำหนดชุดคีย์ที่จะถูกส่งไปกับ query */
  defaultFilters: F
  /** คอลัมน์ที่ใช้เรียงเริ่มต้น (รูปแบบ Yii2: `id` หรือ `-id`) */
  defaultSort?: string
  perPage?: number
}

export function useListQuery<T extends { id: number }, F extends Record<string, string>>(
  options: ListQueryOptions<F>,
) {
  const items = shallowRef<T[]>([])
  const totalCount = ref(0)
  const pageCount = ref(1)

  const page = ref(1)
  const perPage = ref(options.perPage ?? YII_DEFAULT_PAGE_SIZE)
  const sort = ref(options.defaultSort ?? 'id')

  const filters = reactive({ ...options.defaultFilters }) as F

  const pending = ref(false)
  const loadError = ref<string | null>(null)
  const selectedIds = ref<number[]>([])

  /** ส่งเฉพาะตัวกรองที่มีค่า — ตรงกับพฤติกรรม `andFilterWhere` ที่ตัดค่าว่างทิ้ง */
  function activeFilters(): Record<string, string> {
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(filters)) {
      if (typeof value === 'string' && value.trim() !== '') result[key] = value
    }
    return result
  }

  async function load(): Promise<void> {
    pending.value = true
    loadError.value = null
    try {
      const res = await $fetch<Paginated<T>>(options.endpoint, {
        query: {
          page: page.value,
          perPage: perPage.value,
          sort: sort.value,
          ...activeFilters(),
        },
      })

      items.value = res.items
      totalCount.value = res.meta.totalCount
      pageCount.value = res.meta.pageCount

      // ตัด id ที่ไม่อยู่ในหน้าปัจจุบันออกจากการเลือก
      const visible = new Set(res.items.map((i) => i.id))
      selectedIds.value = selectedIds.value.filter((id) => visible.has(id))
    } catch (err) {
      loadError.value = readApiMessage(err, 'ไม่สามารถโหลดข้อมูลได้')
      items.value = []
      totalCount.value = 0
      pageCount.value = 1
    } finally {
      pending.value = false
    }
  }

  /** ค้นหาใหม่ — กลับไปหน้าแรกเสมอ */
  async function search(): Promise<void> {
    page.value = 1
    await load()
  }

  async function resetFilters(): Promise<void> {
    Object.assign(filters, options.defaultFilters)
    sort.value = options.defaultSort ?? 'id'
    page.value = 1
    await load()
  }

  /** สลับทิศทางการเรียงเมื่อคลิกหัวคอลัมน์ (รูปแบบเดียวกับ Yii2 Sort) */
  async function toggleSort(column: string): Promise<void> {
    sort.value = sort.value === column ? `-${column}` : column
    page.value = 1
    await load()
  }

  async function goToPage(target: number): Promise<void> {
    if (target < 1 || target > pageCount.value || target === page.value) return
    page.value = target
    await load()
  }

  return {
    items,
    totalCount,
    pageCount,
    page,
    perPage,
    sort,
    filters,
    pending,
    loadError,
    selectedIds,
    load,
    search,
    resetFilters,
    toggleSort,
    goToPage,
  }
}
