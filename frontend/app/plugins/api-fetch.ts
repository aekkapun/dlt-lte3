/**
 * `$apiFetch` — `$fetch` ที่แนบ CSRF token และต่อ base path ของแอป (เช่น /qtb-map/)
 *
 * ใช้แทน `$csrfFetch` ของ nuxt-csurf ซึ่งสร้างจาก `ofetch` ตรง ๆ จึงไม่ต่อ base path
 * เมื่อ deploy ใต้ path ย่อย คำขอ POST จะหลุดไปที่ root ของโดเมน
 * เช่น https://tss.dlt.go.th/api/auth/login ซึ่งเป็นของแอปอื่น (ได้ 404)
 *
 * สร้างจาก `$fetch` ของ Nuxt ที่ตั้ง baseURL ไว้แล้ว จึงได้ base path และพฤติกรรม SSR เดียวกับ `$fetch`
 */
export default defineNuxtPlugin(() => {
  const apiFetch = $fetch.create({
    onRequest({ options }) {
      const { csrf, headerName } = useCsrf()
      const headers = new Headers(options.headers as HeadersInit | undefined)
      if (csrf) headers.set(headerName, csrf)
      options.headers = headers
    },
  })

  return {
    provide: { apiFetch },
  }
})
