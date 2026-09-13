import {
  masterCodeBulkDeleteSchema,
  masterCodeIdSchema,
  masterCodeInputSchema,
} from '#shared/schemas/master-code'
import { masterCodeListQuerySchema } from '#shared/schemas/pagination'
import { PERMISSIONS } from '#shared/rbac'
import type { MasterCodeResource } from '#shared/types'

/**
 * Factory ของ route handler สำหรับ master code ทุกตัว
 *
 * ทำให้ `server/api/type-checks/*` และ `server/api/open-times/*` เป็นไฟล์บรรทัดเดียว
 * — รวม boilerplate ที่ระบบเดิมคัดลอกซ้ำทุก controller (Phase 0 DUP-2)
 *
 * ทุก handler เรียก `requirePermission()` เสมอ (กฎข้อ 8)
 * และเขียน audit log ใน transaction เดียวกับข้อมูลจริง (กฎข้อ 9)
 */

/** อ่าน master data — เจ้าหน้าที่ทุกคนต้องอ่านได้เพื่อใช้เป็น dropdown ในฟอร์ม */
const READ_PERMISSION = PERMISSIONS.MASTER_VIEW
/** แก้ไข master data — เป็นข้อมูลตั้งต้นของระบบ จำกัดเฉพาะผู้ดูแลระบบ */
const WRITE_PERMISSION = PERMISSIONS.MASTER_MANAGE

export function createMasterCodeHandlers(resource: MasterCodeResource) {
  return {
    /** GET — รายการแบบแบ่งหน้า พร้อม filter/sort */
    list: defineApiHandler(async (event) => {
      await requirePermission(event, READ_PERMISSION)
      const params = getValidatedQueryOrThrow(event, masterCodeListQuerySchema)
      return await listMasterCodes(resource, params)
    }),

    /** GET — ตัวเลือกทั้งหมดสำหรับ dropdown */
    options: defineApiHandler(async (event) => {
      await requirePermission(event, READ_PERMISSION)
      return await listMasterCodeOptions(resource)
    }),

    /** GET /:id — รายการเดียว (404 เหมือน NotFoundHttpException ของ Yii2) */
    show: defineApiHandler(async (event) => {
      await requirePermission(event, READ_PERMISSION)
      const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

      const item = await findMasterCode(resource, id)
      if (!item) {
        throw createError({
          statusCode: 404,
          statusMessage: 'Not Found',
          message: 'ไม่พบข้อมูลที่ต้องการ',
        })
      }
      return item
    }),

    /** POST — สร้างใหม่ */
    create: defineApiHandler(async (event) => {
      const user = await requirePermission(event, WRITE_PERMISSION)
      const input = await readValidatedBodyOrThrow(event, masterCodeInputSchema)

      return await withTransaction(async (conn) => {
        const created = await createMasterCode(resource, input, conn)
        await writeAudit(conn, event, user, {
          action: 'create',
          resource,
          resourceId: String(created.id),
          before: null,
          after: created,
        })
        setResponseStatus(event, 201)
        return created
      })
    }),

    /** PUT /:id — แก้ไข */
    update: defineApiHandler(async (event) => {
      const user = await requirePermission(event, WRITE_PERMISSION)
      const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)
      const input = await readValidatedBodyOrThrow(event, masterCodeInputSchema)

      return await withTransaction(async (conn) => {
        const before = await findMasterCode(resource, id, conn)
        if (!before) {
          throw createError({
            statusCode: 404,
            statusMessage: 'Not Found',
            message: 'ไม่พบข้อมูลที่ต้องการ',
          })
        }

        const after = await updateMasterCode(resource, id, input, conn)
        await writeAudit(conn, event, user, {
          action: 'update',
          resource,
          resourceId: String(id),
          before,
          after,
        })
        return after
      })
    }),

    /** DELETE /:id */
    destroy: defineApiHandler(async (event) => {
      const user = await requirePermission(event, WRITE_PERMISSION)
      const id = getValidatedRouteParamOrThrow(event, 'id', masterCodeIdSchema)

      return await withTransaction(async (conn) => {
        const before = await findMasterCode(resource, id, conn)
        if (!before) {
          throw createError({
            statusCode: 404,
            statusMessage: 'Not Found',
            message: 'ไม่พบข้อมูลที่ต้องการ',
          })
        }

        const refs = await countReferences(resource, before.code, conn)
        if (refs.length > 0) {
          throw createError({
            statusCode: 409,
            statusMessage: 'Conflict',
            message: `ลบไม่ได้ เพราะมี${refs
              .map((r: { label: string; count: number }) => `${r.label} ${r.count} รายการ`)
              .join(' และ ')}ใช้ค่านี้อยู่`,
            data: { references: refs },
          })
        }

        await deleteMasterCode(resource, id, conn)
        await writeAudit(conn, event, user, {
          action: 'delete',
          resource,
          resourceId: String(id),
          before,
          after: null,
        })
        return { deleted: 1 }
      })
    }),

    /** POST /bulk-delete — เทียบเท่า actionBulkdelete() แต่ทำใน transaction */
    bulkDestroy: defineApiHandler(async (event) => {
      const user = await requirePermission(event, WRITE_PERMISSION)
      const { ids } = await readValidatedBodyOrThrow(event, masterCodeBulkDeleteSchema)
      const uniqueIds = [...new Set(ids)]

      return await withTransaction(async (conn) => {
        const before = await findMasterCodesByIds(resource, uniqueIds, conn)

        const missing = uniqueIds.filter(
          (id) => !before.some((b: { id: number }) => b.id === id),
        )
        if (missing.length > 0) {
          throw createError({
            statusCode: 404,
            statusMessage: 'Not Found',
            message: `ไม่พบข้อมูล id: ${missing.join(', ')}`,
            data: { missing },
          })
        }

        const blocked: Array<{ id: number; references: Array<{ label: string; count: number }> }> =
          []
        for (const item of before) {
          const refs = await countReferences(resource, item.code, conn)
          if (refs.length > 0) blocked.push({ id: item.id, references: refs })
        }
        if (blocked.length > 0) {
          throw createError({
            statusCode: 409,
            statusMessage: 'Conflict',
            message: `ลบไม่ได้ เพราะมีข้อมูล ${blocked.length} รายการถูกใช้งานอยู่`,
            data: { blocked },
          })
        }

        const deleted = await deleteMasterCodes(resource, uniqueIds, conn)
        await writeAudit(conn, event, user, {
          action: 'bulk_delete',
          resource,
          resourceId: uniqueIds.join(','),
          before,
          after: null,
        })
        return { deleted }
      })
    }),
  }
}
