import type { MasterCode, MasterCodeInput } from '#shared/schemas/master-code'

/**
 * Composable ของหน้าจัดการ master code
 *
 * ต่อยอดจาก `useListQuery` (สถานะรายการ/ค้นหา/แบ่งหน้า) แล้วเพิ่มการเขียนข้อมูล
 * ใช้ได้กับทั้ง `/api/type-checks` และ `/api/open-times` (Phase 0 DUP-2)
 *
 * กฎข้อ 4: composable ใช้ `$fetch()` (ไม่ใช่ `useFetch()`)
 */

export interface MasterCodeCrudOptions {
  /** base path ของ API เช่น '/api/type-checks' */
  endpoint: string
  /** ชื่อที่ใช้ในข้อความแจ้งเตือน เช่น 'ประเภทรถที่รับตรวจสภาพ' */
  label: string
}

export function useMasterCodeCrud(options: MasterCodeCrudOptions) {
  const toast = useNotify()
  const { csrf } = useCsrf()

  const list = useListQuery<MasterCode, { id: string; code: string; desc: string }>({
    endpoint: options.endpoint,
    defaultFilters: { id: '', code: '', desc: '' },
    defaultSort: 'id',
  })

  const saving = ref(false)
  const fieldErrors = ref<Record<string, string[]>>({})

  const writeHeaders = computed(() => ({ 'csrf-token': csrf }))

  async function create(input: MasterCodeInput): Promise<boolean> {
    saving.value = true
    fieldErrors.value = {}
    try {
      await $fetch(options.endpoint, {
        method: 'POST',
        headers: writeHeaders.value,
        body: input,
      })
      toast.success('บันทึกสำเร็จ', `เพิ่ม${options.label}เรียบร้อยแล้ว`)
      await list.load()
      return true
    } catch (err) {
      fieldErrors.value = readApiFieldErrors(err)
      toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
      return false
    } finally {
      saving.value = false
    }
  }

  async function update(id: number, input: MasterCodeInput): Promise<boolean> {
    saving.value = true
    fieldErrors.value = {}
    try {
      await $fetch(`${options.endpoint}/${id}`, {
        method: 'PUT',
        headers: writeHeaders.value,
        body: input,
      })
      toast.success('บันทึกสำเร็จ', `แก้ไข${options.label}เรียบร้อยแล้ว`)
      await list.load()
      return true
    } catch (err) {
      fieldErrors.value = readApiFieldErrors(err)
      toast.error('บันทึกไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถบันทึกข้อมูลได้'))
      return false
    } finally {
      saving.value = false
    }
  }

  async function remove(id: number): Promise<boolean> {
    saving.value = true
    try {
      await $fetch(`${options.endpoint}/${id}`, {
        method: 'DELETE',
        headers: writeHeaders.value,
      })
      toast.success('ลบสำเร็จ', `ลบ${options.label}เรียบร้อยแล้ว`)
      await list.load()
      return true
    } catch (err) {
      toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบข้อมูลได้'))
      return false
    } finally {
      saving.value = false
    }
  }

  async function removeSelected(): Promise<boolean> {
    if (list.selectedIds.value.length === 0) return false
    saving.value = true
    try {
      const res = await $fetch<{ deleted: number }>(`${options.endpoint}/bulk-delete`, {
        method: 'POST',
        headers: writeHeaders.value,
        body: { ids: list.selectedIds.value },
      })
      toast.success('ลบสำเร็จ', `ลบ${options.label} ${res.deleted} รายการเรียบร้อยแล้ว`)
      list.selectedIds.value = []
      await list.load()
      return true
    } catch (err) {
      toast.error('ลบไม่สำเร็จ', readApiMessage(err, 'ไม่สามารถลบข้อมูลได้'))
      return false
    } finally {
      saving.value = false
    }
  }

  return {
    ...list,
    saving,
    fieldErrors,
    create,
    update,
    remove,
    removeSelected,
  }
}
