import type { H3Event } from 'h3'
import type { UploadLinkStatus } from '#shared/upload-link'

/**
 * ส่วนที่ใช้ร่วมกันของ endpoint สาธารณะ /api/upload-links/*
 */

/** ไม่ cache ไม่ให้ search engine เก็บ และไม่ส่ง URL ที่มี token ต่อไปใน Referer */
export function setUploadLinkHeaders(event: H3Event): void {
  setResponseHeaders(event, {
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  })
}

const STATUS_ERRORS: Record<Exclude<UploadLinkStatus, 'active'>, { statusCode: number; message: string }> = {
  disabled: { statusCode: 403, message: 'ลิงก์นี้ปิดรับรูปแล้ว กรุณาติดต่อเจ้าหน้าที่ขนส่ง' },
  expired: { statusCode: 403, message: 'ลิงก์นี้หมดอายุแล้ว กรุณาติดต่อเจ้าหน้าที่ขนส่ง' },
  full: { statusCode: 409, message: 'อัปโหลดครบจำนวนที่กำหนดแล้ว หากต้องการเพิ่มรูป กรุณาติดต่อเจ้าหน้าที่ขนส่ง' },
}

/** โยน error ตามสถานะเมื่อลิงก์ไม่ได้อยู่ในสถานะที่อนุญาต */
export function assertLinkStatus(status: UploadLinkStatus, allowed: readonly UploadLinkStatus[]): void {
  if (allowed.includes(status) || status === 'active') return
  const error = STATUS_ERRORS[status]
  throw createError({
    statusCode: error.statusCode,
    statusMessage: error.statusCode === 409 ? 'Conflict' : 'Forbidden',
    message: error.message,
  })
}

export function uploadLinkNotFound() {
  return createError({
    statusCode: 404,
    statusMessage: 'Not Found',
    message: 'ลิงก์ไม่ถูกต้อง หรือถูกยกเลิกแล้ว กรุณาติดต่อเจ้าหน้าที่ขนส่ง',
  })
}
