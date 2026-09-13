/**
 * ชนิดข้อมูลของคอมโพเนนต์ที่ถูกใช้ข้ามไฟล์
 *
 * ⚠️ ทำไมไม่ประกาศไว้ใน `.vue` โดยตรง:
 * `<script setup>` **ประกาศ export ไม่ได้** ตามข้อกำหนดของ Vue SFC
 * ถ้าเขียน `export interface` ไว้ในนั้นแล้วมีไฟล์อื่น import เข้ามา
 * ตัวแปลง SFC จะแยกบล็อกผิดพลาด แล้ว vite ส่งเนื้อ script ไปให้ postcss จนพัง:
 *
 *     [plugin:vite:css] [postcss] ... Unknown word RankedBarItem
 *
 * ชนิดที่ใช้ร่วมกันหลายไฟล์จึงต้องอยู่ในโมดูล `.ts` ปกติ
 * (`shared/types/` ถูก auto-import โดย Nuxt 4 จึงเรียกใช้ได้โดยไม่ต้อง import)
 */

/** นิยามคอลัมน์ของ `<DataTable>` */
export interface DataTableColumn<Row> {
  key: string
  label: string
  sortable?: boolean
  /** คลาสเพิ่มเติมของเซลล์ เช่นจัดชิดขวาสำหรับตัวเลข */
  cellClass?: string
  /** ฟังก์ชันแปลงค่าเป็นข้อความ — ถ้าไม่ระบุจะใช้ row[key] */
  format?: (row: Row) => string
  /** แสดงค่าเป็นป้าย (UBadge) แทนข้อความธรรมดา — คืน null เพื่อแสดงข้อความจาก `format` แทน */
  badge?: (row: Row) => { label: string; color: DataTableBadgeColor } | null
  /** แสดงรูปย่อ (URL) แทนข้อความ — คืน null เพื่อแสดงช่องว่างพร้อมไอคอน */
  image?: (row: Row) => string | null
}

export type DataTableBadgeColor =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'info'
  | 'warning'
  | 'error'
  | 'neutral'

/** รายการหนึ่งแท่งของ `<RankedBarList>` */
export interface RankedBarItem {
  label: string
  value: number
  /** ข้อความเสริมที่แสดงเมื่อชี้เมาส์ */
  title?: string
}

/** รูปหนึ่งรูปของ `<PhotoLightbox>` */
export interface LightboxPhoto {
  url: string
  thumbnailUrl: string
  caption?: string
}
