/**
 * PM2 — ระบบแผนที่ ตรอ. บน tss.dlt.go.th
 *
 *   pm2 startOrReload deploy/ecosystem.config.cjs --update-env && pm2 save
 *
 * - ค่าลับทั้งหมดอยู่ใน .env ข้าง ๆ แอป (Node อ่านเองผ่าน --env-file ต้องใช้ Node 20.6 ขึ้นไป)
 * - ค่าใน env ด้านล่างมีผลก่อนค่าใน .env
 * - ใช้ instance เดียว เพราะ rate limit และ cache tile เก็บในหน่วยความจำ
 */
const path = require('node:path')

module.exports = {
  apps: [
    {
      name: 'qtb-map',
      cwd: path.resolve(__dirname, '..'),
      script: '.output/server/index.mjs',
      node_args: '--env-file=.env',
      exec_mode: 'fork',
      instances: 1,
      max_memory_restart: '512M',
      time: true,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '3800',
        NUXT_APP_BASE_URL: '/qtb-map/',
      },
    },
  ],
}
