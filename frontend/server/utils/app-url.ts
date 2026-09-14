import { joinURL, withoutTrailingSlash } from 'ufo'

/**
 * path ภายในแอปรวม base path — รองรับการ deploy ใต้ path ย่อย เช่น https://tss.dlt.go.th/qtb-map/
 *
 * base path มาจาก `NUXT_APP_BASE_URL` (ค่าเริ่มต้น `/`) ใช้กับ URL ที่ server ส่งให้เบราว์เซอร์ใช้ตรง ๆ
 * เช่น `<img src>` ซึ่งไม่ผ่าน `$fetch` ของ Nuxt จึงไม่ได้ต่อ base path ให้อัตโนมัติ
 *
 *   appPath('/api/public/photos/1') → '/qtb-map/api/public/photos/1'
 */
export function appPath(path: string): string {
  return joinURL(useRuntimeConfig().app.baseURL || '/', path)
}

/** path ของ cookie — จำกัดไว้ใต้ base path ไม่ให้ชนกับแอปอื่นบนโดเมนเดียวกัน */
export function appCookiePath(): string {
  return withoutTrailingSlash(useRuntimeConfig().app.baseURL || '/') || '/'
}
