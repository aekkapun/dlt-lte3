<script setup lang="ts">
/**
 * เปรียบเทียบขนาดของหมวดหมู่ — แท่งแนวนอน เรียงจากมากไปน้อย
 *
 * เหตุผลของรูปแบบ:
 *  - งานของข้อมูลคือ "เทียบขนาด" ไม่ใช่ "แยกตัวตน" จึงเป็น **ชุดข้อมูลเดียว สีเดียว**
 *    ไม่ใช้สีหลายสีไล่ตามหมวด เพราะสีจะสื่อความหมายที่ไม่มีอยู่จริง
 *  - ป้ายชื่อหมวดเป็นข้อความไทยยาว จึงวางแนวนอนเพื่อให้อ่านได้โดยไม่ต้องเอียงหัว
 *  - มีตัวเลขกำกับทุกแท่งอยู่แล้ว จึงไม่ต้องมีแกนและเส้นตาราง
 *
 * หมายเหตุเรื่องสี: ชุดสีอัตลักษณ์ DLT (ม่วง/แดง/เหลือง/เทา) ใช้เป็นสีแยกหมวดไม่ได้
 * — เหลืองมีค่าความต่างกับพื้นขาวเพียง 1.3:1 และเทาไม่มีความอิ่มสี
 * ที่นี่จึงใช้สี primary (ม่วง DLT) สีเดียวซึ่งมีความต่างจากพื้นเพียงพอทั้งธีมสว่างและมืด
 */

const props = withDefaults(
  defineProps<{
    items: readonly RankedBarItem[]
    /** หน่วยที่ต่อท้ายตัวเลข */
    unit?: string
    emptyText?: string
  }>(),
  {
    unit: '',
    emptyText: 'ไม่มีข้อมูล',
  },
)

const sorted = computed(() => [...props.items].sort((a, b) => b.value - a.value))
const max = computed(() => Math.max(1, ...sorted.value.map((i) => i.value)))

function widthOf(value: number): string {
  return `${Math.max(0.5, (value / max.value) * 100)}%`
}
</script>

<template>
  <div>
    <p v-if="sorted.length === 0" class="px-1 py-6 text-center text-muted">
      {{ emptyText }}
    </p>

    <ul v-else class="space-y-3.5">
      <li v-for="item in sorted" :key="item.label" :title="item.title">
        <div class="mb-1 flex items-baseline justify-between gap-3 text-sm">
          <span class="min-w-0 break-words text-default">{{ item.label }}</span>
          <span class="shrink-0 font-semibold tabular-nums text-highlighted">
            {{ item.value.toLocaleString('th-TH') }}<span
              v-if="unit"
              class="ml-1 font-normal text-muted"
              >{{ unit }}</span
            >
          </span>
        </div>
        <!-- แท่งบาง ปลายมน 4px ยึดกับเส้นฐานซ้าย -->
        <div class="h-2 w-full overflow-hidden rounded-sm bg-elevated">
          <div
            class="h-full rounded-r-[4px] bg-primary transition-[width] duration-300"
            :style="{ width: widthOf(item.value) }"
          />
        </div>
      </li>
    </ul>
  </div>
</template>
