import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  // tsconfig.json ที่ root อ้างถึงไฟล์ใน .nuxt/ ซึ่งมีก็ต่อเมื่อรัน `nuxt prepare` แล้ว
  // parity test ต้องรันได้โดยไม่ต้อง build Nuxt จึงข้ามการอ่าน tsconfig ไป
  esbuild: {
    tsconfigRaw: '{}',
  },
  resolve: {
    alias: {
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '~~': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
  },
})
