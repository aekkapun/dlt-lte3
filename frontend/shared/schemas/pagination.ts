import { z } from 'zod'

/**
 * Query params ของ list endpoint
 *
 * เทียบกับ Yii2 `ActiveDataProvider` + `Sort` + `Pagination`:
 *  - pageSize เริ่มต้นของ Yii2 = 20  →  perPage default = 20
 *  - หน้าเริ่มที่ 1 (Yii2 ใช้ `page` แบบ 1-based ใน query string)
 *  - `sort=code` = ASC, `sort=-code` = DESC (รูปแบบเดียวกับ Yii2 Sort)
 *
 * ความต่างที่ตั้งใจ (ดู Diff Summary):
 *  - Yii2 ใช้ชื่อ param `per-page`  →  ที่นี่ใช้ `perPage` (ชื่อ JS-friendly)
 *  - Yii2 ห่อ filter ไว้ใน form name (`TypeCheckSearch[code]`)  →  ที่นี่ใช้ param แบน (`code`)
 */

export const YII_DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 200

export const sortDirectionSchema = z.enum(['asc', 'desc'])

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(YII_DEFAULT_PAGE_SIZE),
  /** รูปแบบ Yii2: `code` หรือ `-code` */
  sort: z.string().trim().optional(),
})

/** filter ของ master code — ตรงกับ TypeCheckSearch::rules() / OpenTimeSearch::rules() */
export const masterCodeFilterSchema = z.object({
  /**
   * Yii2: [['id'], 'integer'] — ถ้า validate ไม่ผ่าน search() จะ **คืนข้อมูลทั้งหมดโดยไม่กรองเลย**
   * (models/TypeCheckSearch.php:52-56) จึงรับเป็น string ดิบไว้ก่อน แล้วให้ service ตัดสิน
   */
  id: z.string().trim().optional(),
  /** Yii2: 'safe' → ไม่มี validation, ใช้เป็น LIKE filter */
  code: z.string().optional(),
  desc: z.string().optional(),
})

export const masterCodeListQuerySchema = paginationQuerySchema.merge(masterCodeFilterSchema)

export type PaginationQuery = z.infer<typeof paginationQuerySchema>
export type MasterCodeFilter = z.infer<typeof masterCodeFilterSchema>
export type MasterCodeListQuery = z.infer<typeof masterCodeListQuerySchema>

export interface Paginated<T> {
  items: T[]
  meta: {
    page: number
    perPage: number
    totalCount: number
    pageCount: number
  }
}
