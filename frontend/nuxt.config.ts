import { fileURLToPath } from 'node:url'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // พอร์ตของ dev server (`npm run dev`)
  // production (`node .output/server/index.mjs`) ไม่อ่านค่านี้ — ต้องตั้ง env `PORT=3800` แทน
  devServer: {
    port: 3800,
  },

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
    // `__Host-` บังคับ cookie ที่มี Secure — เบราว์เซอร์ทิ้ง cookie นี้บน http://localhost
    // ทำให้ทุกคำขอ POST/PUT/DELETE ตอนพัฒนาได้ 403 "CSRF Token Mismatch" จึงใช้เฉพาะ production
    // ตั้งชื่อเฉพาะแอป: tss.dlt.go.th มีแอป Nuxt อื่นที่ root ถ้าใช้ชื่อ __Host-csrf เหมือนกัน cookie จะเขียนทับกันแล้วได้ 403
    // (__Host- บังคับ Path=/ จึงแยกด้วย path ไม่ได้ ต้องแยกด้วยชื่อ)
    cookieKey: process.env.NODE_ENV === 'production' ? '__Host-qtb-map-csrf' : 'qtb-map-csrf',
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
    // ─── ยืนยันตัวตน: DLT Auth MDM Gateway + MFA ───
    // secret สำหรับเข้ารหัส session cookie — ยาวอย่างน้อย 32 ตัวอักษร
    authSecret: '',
    authCookieName: 'dlt_il_session',
    // ลงทะเบียน app ที่หน้า Admin ของ Gateway เพื่อรับ app_id / app_secret (ห้ามอยู่ใน public)
    authGatewayUrl: 'https://it-asset.dlt.go.th/auth-mdm',
    authAppId: '',
    authAppSecret: '',
    // MFA (TOTP) — 'false' เพื่อปิดทั้งระบบ · requiredMinRole: 99 = บังคับผู้ดูแลระบบ, 50 = หัวหน้างานขึ้นไป, 0 = ไม่บังคับ
    mfaEnabled: 'true',
    mfaRequiredMinRole: '99',
    // กุญแจเข้ารหัส TOTP secret ในฐานข้อมูล — hex 64 ตัว (คนละค่ากับ authSecret)
    mfaSecretKey: '',
    // ชื่อที่แสดงในแอป Authenticator
    mfaIssuer: 'DLT แผนที่ ตรอ.',
    // DLT GIS Center — แผนที่ฐาน NOSTRA และค้นหาสถานที่ (token อยู่ฝั่ง server เท่านั้น)
    // เบราว์เซอร์เรียกผ่าน /api/gis/* ที่ proxy ให้ จึงไม่มี key ใดหลุดไปฝั่ง client
    gisCenterUrl: 'https://giscenter-api.dlt.go.th',
    gisCenterToken: '',
    // ─── API สำหรับระบบภายนอก (/api/v1/*) ───
    // รายการ ชื่อระบบ:sha256(key) คั่นด้วยจุลภาค — ว่าง = ปิด API · สร้างด้วย npm run api-key:new -- <ชื่อระบบ>
    externalApiKeys: '',
    // จำนวนครั้งต่อนาทีต่อระบบ
    externalApiRateLimit: '300',
    // URL เต็มของระบบนี้ เช่น https://inspection.dlt.go.th — ใช้สร้างลิงก์รูปใน API (ว่าง = อ่านจากคำขอ)
    siteUrl: '',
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
