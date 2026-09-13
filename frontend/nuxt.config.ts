import { fileURLToPath } from 'node:url'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@nuxt/ui', '@pinia/nuxt', 'nuxt-csurf'],

  // Nuxt UI (dashboard template) — ฟอนต์โหลดจาก Google Fonts ผ่าน <link> ด้านล่าง
  // ปิด @nuxt/fonts เพื่อไม่ให้ build ต้องดาวน์โหลดฟอนต์จากอินเทอร์เน็ต
  ui: {
    fonts: false,
  },

  colorMode: {
    preference: 'light',
  },

  css: ['leaflet/dist/leaflet.css', '~/assets/css/main.css'],

  // Leaflet เป็น CJS และถูก import แบบ dynamic — pre-bundle ไว้ไม่ให้ dev server reload หน้ากลางทาง
  vite: {
    optimizeDeps: {
      include: ['leaflet'],
    },
  },

  // โครงสร้างตามข้อกำหนดโปรเจกต์: stores/ อยู่ระดับ root (ไม่ใช่ app/stores/ ซึ่งเป็น default ของ Nuxt 4)
  // ต้องระบุเป็น absolute path เพราะ path แบบสัมพัทธ์จะถูกตีความเทียบกับ srcDir (= app/)
  pinia: {
    storesDirs: [fileURLToPath(new URL('./stores/**', import.meta.url))],
  },

  // Nitro auto-import เฉพาะ server/utils/ โดยปริยาย
  // จึงต้องประกาศ server/services/ เพิ่ม เพื่อให้เรียก service ได้โดยไม่ต้อง import เอง
  nitro: {
    imports: {
      dirs: ['./server/services'],
    },
  },

  // CSRF: Nitro route ที่รับ POST/PUT/DELETE ต้องมี token (Compatibility Checklist ข้อ CSRF)
  // โมดูลนี้แนบ header `csrf-token` ให้ $fetch ฝั่ง client อัตโนมัติ
  csurf: {
    https: process.env.NODE_ENV === 'production',
    cookieKey: '__Host-csrf',
    cookie: {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    methodsToProtect: ['POST', 'PUT', 'PATCH', 'DELETE'],
  },

  // กฎข้อ 10: ห้าม hardcode credential / URL — ทุกค่ามาจาก runtimeConfig
  runtimeConfig: {
    db: {
      host: '',
      port: '3306',
      user: '',
      password: '',
      database: '',
      connectionLimit: '10',
    },
    // รากของไฟล์แนบ — ต้องอยู่ **นอก** public/ (Phase 0 SEC-2)
    storageRoot: './storage',
    // secret เดียวกับที่ Yii2 modules/api ใช้เซ็น token (HS256)
    authSecret: '',
    authIssuer: 'DLT_INSPECTION_LOCATOR',
    authCookieName: 'dlt_il_token',
    // DLT GIS Center — แผนที่ฐาน NOSTRA และค้นหาสถานที่ (token อยู่ฝั่ง server เท่านั้น)
    // เบราว์เซอร์เรียกผ่าน /api/gis/* ที่ proxy ให้ จึงไม่มี key ใดหลุดไปฝั่ง client
    gisCenterUrl: 'https://giscenter-api.dlt.go.th',
    gisCenterToken: '',
    public: {
      appName: 'ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.)',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  app: {
    head: {
      htmlAttrs: { lang: 'th' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Sarabun:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700&display=swap',
        },
      ],
    },
  },
})
