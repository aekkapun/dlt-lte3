<script setup lang="ts" generic="T extends { id: number }">
import type { TableColumn } from '@nuxt/ui'

/**
 * ตารางข้อมูลแบบแบ่งหน้าฝั่ง server — ใช้ `UTable` ของ Nuxt UI ตามรูปแบบ dashboard template
 *
 * แทน `kartik\grid\GridView` + Pjax ของระบบเดิม
 * sort / filter / pagination ทั้งหมดวิ่งผ่าน API (กฎข้อ 5: ไม่มี SQL ในคอมโพเนนต์)
 * รองรับ CheckboxColumn + SerialColumn + ActionColumn ครบตาม _columns.php เดิม
 */

const props = withDefaults(
  defineProps<{
    rows: readonly T[]
    columns: readonly DataTableColumn<T>[]
    /** ค่า sort ปัจจุบันในรูปแบบ Yii2 เช่น 'code' หรือ '-code' */
    sort?: string
    page: number
    pageCount: number
    totalCount: number
    perPage: number
    pending?: boolean
    selectable?: boolean
    /** แสดงคอลัมน์ปุ่มจัดการ — ปิดสำหรับตารางแบบอ่านอย่างเดียว */
    actions?: boolean
    /** แสดงปุ่มลบในคอลัมน์จัดการ */
    removable?: boolean
    editLabel?: string
    emptyText?: string
    /** คลิกที่แถวเพื่อเปิดแก้ไข (emit `edit`) */
    rowClickable?: boolean
  }>(),
  {
    sort: '',
    pending: false,
    selectable: false,
    actions: true,
    removable: true,
    editLabel: 'แก้ไข',
    emptyText: 'ไม่พบข้อมูล',
    rowClickable: false,
  },
)

const emit = defineEmits<{
  sortChange: [column: string]
  pageChange: [page: number]
  edit: [row: T]
  remove: [row: T]
}>()

/** v-model:selected — รายการ id ที่ถูกเลือก */
const selected = defineModel<number[]>('selected', { default: () => [] })

const UButton = resolveComponent('UButton')
const UCheckbox = resolveComponent('UCheckbox')
const UBadge = resolveComponent('UBadge')
const UTooltip = resolveComponent('UTooltip')
const UIcon = resolveComponent('UIcon')

/** คลิกแถว — ไม่นับการคลิกบนปุ่ม ลิงก์ หรือช่องเลือก */
function onRowSelect(e: Event, row: { original: T }) {
  const target = e.target as HTMLElement | null
  if (target?.closest('button, a, input, label, [role="checkbox"]')) return
  emit('edit', row.original)
}

const allVisibleSelected = computed(
  () => props.rows.length > 0 && props.rows.every((r) => selected.value.includes(r.id)),
)

const someVisibleSelected = computed(
  () => props.rows.some((r) => selected.value.includes(r.id)) && !allVisibleSelected.value,
)

function toggleAll(checked: boolean) {
  const visibleIds = props.rows.map((r) => r.id)
  selected.value = checked
    ? [...new Set([...selected.value, ...visibleIds])]
    : selected.value.filter((id) => !visibleIds.includes(id))
}

function toggleOne(id: number, checked: boolean) {
  selected.value = checked
    ? [...new Set([...selected.value, id])]
    : selected.value.filter((s) => s !== id)
}

function sortStateOf(column: string): 'asc' | 'desc' | null {
  if (props.sort === column) return 'asc'
  if (props.sort === `-${column}`) return 'desc'
  return null
}

/** ลำดับที่แสดง (แทน SerialColumn ของ kartik GridView) */
function serialOf(index: number): number {
  return (props.page - 1) * props.perPage + index + 1
}

function cellText(row: T, column: DataTableColumn<T>): string {
  if (column.format) return column.format(row)
  const value = (row as Record<string, unknown>)[column.key]
  return value === null || value === undefined || value === '' ? '—' : String(value)
}

function iconButton(label: string, icon: string, color: 'neutral' | 'error', onClick: () => void) {
  return h(UTooltip, { text: label }, () =>
    h(UButton, {
      icon,
      color,
      variant: 'ghost',
      size: 'sm',
      square: true,
      'aria-label': label,
      onClick,
    }),
  )
}

const tableColumns = computed<TableColumn<T>[]>(() => {
  const result: TableColumn<T>[] = []

  if (props.selectable) {
    result.push({
      id: 'select',
      header: () =>
        h(UCheckbox, {
          modelValue: someVisibleSelected.value ? 'indeterminate' : allVisibleSelected.value,
          'onUpdate:modelValue': (value: boolean | 'indeterminate') => toggleAll(!!value),
          'aria-label': 'เลือกทั้งหมดในหน้านี้',
        }),
      cell: ({ row }) =>
        h(UCheckbox, {
          modelValue: selected.value.includes(row.original.id),
          'onUpdate:modelValue': (value: boolean | 'indeterminate') =>
            toggleOne(row.original.id, !!value),
          'aria-label': `เลือกแถวที่ ${serialOf(row.index)}`,
        }),
      meta: { class: { th: 'w-10', td: 'w-10' } },
    })
  }

  result.push({
    id: 'serial',
    header: '#',
    cell: ({ row }) => serialOf(row.index),
    meta: { class: { th: 'w-14 text-right', td: 'w-14 text-right tabular-nums text-dimmed' } },
  })

  for (const column of props.columns) {
    result.push({
      id: column.key,
      header: () => {
        if (!column.sortable) return column.label

        const state = sortStateOf(column.key)

        return h(UButton, {
          color: 'neutral',
          variant: 'ghost',
          label: column.label,
          trailingIcon:
            state === 'asc'
              ? 'i-lucide-arrow-up-narrow-wide'
              : state === 'desc'
                ? 'i-lucide-arrow-down-wide-narrow'
                : 'i-lucide-arrow-up-down',
          class: '-mx-2.5 font-semibold',
          'aria-label': `เรียงตาม${column.label}`,
          onClick: () => emit('sortChange', column.key),
        })
      },
      cell: ({ row }) => {
        if (column.image) {
          const src = column.image(row.original)
          return h(
            'div',
            { class: 'size-12 overflow-hidden rounded-md bg-elevated flex items-center justify-center' },
            src
              ? h('img', { src, alt: '', loading: 'lazy', class: 'size-full object-cover' })
              : h(UIcon, { name: 'i-lucide-image', class: 'size-5 text-dimmed' }),
          )
        }
        const badge = column.badge?.(row.original)
        if (badge) {
          return h(UBadge, { color: badge.color, variant: 'subtle' }, () => badge.label)
        }
        return cellText(row.original, column)
      },
      meta: {
        class: {
          td: column.cellClass ?? '',
          th: column.cellClass?.includes('text-right') ? 'text-right' : '',
        },
      },
    })
  }

  if (props.actions) {
    result.push({
      id: 'actions',
      header: () => h('span', { class: 'sr-only' }, 'จัดการ'),
      cell: ({ row }) =>
        h('div', { class: 'flex justify-end gap-0.5' }, [
          iconButton(props.editLabel, 'i-lucide-pencil', 'neutral', () => emit('edit', row.original)),
          props.removable
            ? iconButton('ลบ', 'i-lucide-trash-2', 'error', () => emit('remove', row.original))
            : null,
        ]),
      meta: { class: { th: 'w-24', td: 'w-24' } },
    })
  }

  return result
})

const firstRow = computed(() => (props.totalCount === 0 ? 0 : (props.page - 1) * props.perPage + 1))
const lastRow = computed(() => Math.min(props.page * props.perPage, props.totalCount))
</script>

<template>
  <div class="flex min-w-0 flex-col gap-4">
    <UTable
      :data="[...rows]"
      :columns="tableColumns"
      :loading="pending"
      :empty="pending ? 'กำลังโหลดข้อมูล…' : emptyText"
      class="shrink-0"
      :on-select="rowClickable ? onRowSelect : undefined"
      :ui="{
        base: 'min-w-full border-separate border-spacing-0',
        thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
        tbody: '[&>tr]:last:[&>td]:border-b-0',
        th: 'py-2 first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r text-highlighted',
        td: 'border-b border-default whitespace-normal min-w-24 first:min-w-0',
        tr: rowClickable ? 'cursor-pointer hover:bg-elevated/40 transition-colors' : '',
        separator: 'h-0',
      }"
    />

    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
      <p class="text-sm text-muted">
        <template v-if="totalCount > 0">
          แสดง {{ firstRow.toLocaleString('th-TH') }}–{{ lastRow.toLocaleString('th-TH') }}
          จาก {{ totalCount.toLocaleString('th-TH') }} รายการ
        </template>
        <template v-else>ไม่มีรายการ</template>
        <span v-if="selectable && selected.length" class="text-highlighted">
          · เลือกไว้ {{ selected.length }} รายการ
        </span>
      </p>

      <UPagination
        v-if="pageCount > 1"
        :page="page"
        :total="totalCount"
        :items-per-page="perPage"
        :sibling-count="1"
        show-edges
        @update:page="(p: number) => emit('pageChange', p)"
      />
    </div>
  </div>
</template>
