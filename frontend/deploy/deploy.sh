#!/usr/bin/env bash
# deploy / อัปเดตระบบแผนที่ ตรอ. บนเซิร์ฟเวอร์ — รันในโฟลเดอร์ของแอป
#   bash deploy/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."

export NUXT_APP_BASE_URL="${NUXT_APP_BASE_URL:-/qtb-map/}"
PORT="${PORT:-3800}"

if [ ! -f .env ]; then
  echo "ไม่พบไฟล์ .env — คัดลอกจาก .env.example แล้วเติมค่าให้ครบก่อน" >&2
  exit 1
fi

# Nuxt 4 ต้องใช้ Node.js ^20.19.0 หรือ >=22.12.0
node -e "const [a,b]=process.versions.node.split('.').map(Number); const ok=(a===20&&b>=19)||(a===22&&b>=12)||a>22; if(!ok){console.error('ต้องใช้ Node.js 20.19+ หรือ 22.12+ (ตอนนี้ '+process.version+')');process.exit(1)}"

# อยู่บน branch = ดึงเวอร์ชันล่าสุด · checkout commit เก่าไว้ (ย้อนกลับ) = build จาก commit นั้นโดยไม่ pull
if [ -d .git ] && git symbolic-ref -q HEAD >/dev/null; then
  git pull --ff-only
elif [ -d .git ]; then
  echo "ไม่ได้อยู่บน branch — build จาก $(git rev-parse --short HEAD) โดยไม่ pull"
fi

npm ci
# base path ถูกฝังในไฟล์ฝั่งเบราว์เซอร์ตอน build — ต้องตั้งก่อน build ทุกครั้ง
npm run build

pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save

for i in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:${PORT}${NUXT_APP_BASE_URL}login"; then
    echo "แอปทำงานแล้วที่ http://127.0.0.1:${PORT}${NUXT_APP_BASE_URL}"
    exit 0
  fi
  sleep 2
done

echo "แอปไม่ตอบภายใน 60 วินาที ดู log ด้วย: pm2 logs qtb-map" >&2
exit 1
