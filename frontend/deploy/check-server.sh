#!/usr/bin/env bash
# ตรวจความพร้อมของเซิร์ฟเวอร์ก่อน deploy ระบบแผนที่ ตรอ. — ไม่แก้ไขอะไรในเครื่อง
#   bash deploy/check-server.sh
# ถ้ามีไฟล์ .env แล้ว จะตรวจการเชื่อมต่อฐานข้อมูลตามค่าในไฟล์ด้วย

cd "$(dirname "$0")/.." || exit 1

PASS=0
FAIL=0
ok()   { echo "  [ผ่าน] $1"; PASS=$((PASS + 1)); }
bad()  { echo "  [ไม่ผ่าน] $1"; FAIL=$((FAIL + 1)); }
info() { echo "  [ข้อมูล] $1"; }

tcp() { timeout 5 bash -c "</dev/tcp/$1/$2" 2>/dev/null; }

env_value() {
  [ -f .env ] || return 0
  grep -E "^$1=" .env | tail -1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^"//' -e 's/"$//'
}

echo "== โปรแกรม =="
if command -v node >/dev/null 2>&1; then
  if node -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit((a===20&&b>=19)||(a===22&&b>=12)||a>22?0:1)"; then
    ok "Node.js $(node -v)"
  else
    bad "Node.js $(node -v) — ต้องเป็น 20.19+ หรือ 22.12+"
  fi
else
  bad "ไม่พบ Node.js"
fi
command -v npm >/dev/null 2>&1 && ok "npm $(npm -v)" || bad "ไม่พบ npm"
command -v pm2 >/dev/null 2>&1 && ok "pm2 $(pm2 -v 2>/dev/null | tail -1)" || bad "ไม่พบ pm2 — ติดตั้งด้วย: sudo npm install -g pm2"
command -v git >/dev/null 2>&1 && ok "git" || bad "ไม่พบ git"
command -v nginx >/dev/null 2>&1 && ok "nginx $(nginx -v 2>&1 | cut -d/ -f2)" || bad "ไม่พบ nginx"

echo "== พอร์ต =="
PORT_VALUE="${PORT:-3800}"
if ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${PORT_VALUE}$"; then
  if pm2 jlist 2>/dev/null | grep -q '"name":"qtb-map"'; then
    info "พอร์ต ${PORT_VALUE} ถูกใช้โดย qtb-map อยู่แล้ว (deploy ซ้ำได้)"
  else
    bad "พอร์ต ${PORT_VALUE} ถูกโปรแกรมอื่นใช้อยู่ — ดูด้วย: sudo ss -ltnp | grep ${PORT_VALUE}"
  fi
else
  ok "พอร์ต ${PORT_VALUE} ว่าง"
fi

echo "== เครือข่ายขาออก =="
tcp registry.npmjs.org 443 && ok "npm registry (ดาวน์โหลด package รวม sharp)" || bad "ออก registry.npmjs.org:443 ไม่ได้ — npm ci จะล้มเหลว"
tcp github.com 22 && ok "github.com:22 (git clone ผ่าน SSH)" || info "ออก github.com:22 ไม่ได้ — ใช้ HTTPS หรือส่งไฟล์โค้ดขึ้นเครื่องแทน"
tcp github.com 443 && ok "github.com:443" || info "ออก github.com:443 ไม่ได้"
tcp it-asset.dlt.go.th 443 && ok "Auth MDM Gateway (it-asset.dlt.go.th)" || bad "ออก it-asset.dlt.go.th:443 ไม่ได้ — เข้าสู่ระบบจะใช้ไม่ได้"
tcp giscenter-api.dlt.go.th 443 && ok "DLT GIS Center (giscenter-api.dlt.go.th)" || bad "ออก giscenter-api.dlt.go.th:443 ไม่ได้ — แผนที่ฐานจะไม่แสดง"

echo "== ฐานข้อมูล =="
DB_HOST="$(env_value NUXT_DB_HOST)"
DB_PORT="$(env_value NUXT_DB_PORT)"
if [ -z "$DB_HOST" ]; then
  info "ยังไม่มี .env หรือยังไม่ได้ตั้ง NUXT_DB_HOST — ข้ามการตรวจ"
else
  tcp "$DB_HOST" "${DB_PORT:-3306}" && ok "เชื่อมต่อ ${DB_HOST}:${DB_PORT:-3306} ได้" || bad "เชื่อมต่อ ${DB_HOST}:${DB_PORT:-3306} ไม่ได้ — ตรวจ firewall และสิทธิ์ของ user"
fi

echo "== ไฟล์และโฟลเดอร์ =="
[ -f deploy/deploy.sh ] && ok "มีโค้ดเวอร์ชันที่รองรับ /qtb-map (deploy/deploy.sh)" || bad "ไม่พบ deploy/deploy.sh — โค้ดยังไม่ใช่เวอร์ชันล่าสุด"
if [ -f .env ]; then
  PERM="$(stat -c %a .env 2>/dev/null)"
  [ "$PERM" = "600" ] && ok ".env สิทธิ์ 600" || bad ".env สิทธิ์ ${PERM} — ควรเป็น 600: chmod 600 .env"
  for key in NUXT_AUTH_SECRET NUXT_AUTH_APP_ID NUXT_AUTH_APP_SECRET NUXT_MFA_SECRET_KEY NUXT_DB_USER NUXT_DB_DATABASE NUXT_GIS_CENTER_TOKEN; do
    [ -n "$(env_value "$key")" ] && ok "ตั้ง $key แล้ว" || bad "ยังไม่ได้ตั้ง $key"
  done
  [ "$(env_value NUXT_DB_USER)" = "root" ] && bad "NUXT_DB_USER เป็น root — ควรใช้ user เฉพาะแอป"
  [ "$(env_value NUXT_APP_BASE_URL)" = "/qtb-map/" ] && ok "NUXT_APP_BASE_URL=/qtb-map/" || info "NUXT_APP_BASE_URL ใน .env ไม่ใช่ /qtb-map/ (deploy.sh และ PM2 ตั้งให้อยู่แล้ว)"
  STORAGE="$(env_value NUXT_STORAGE_ROOT)"
  if [ -n "$STORAGE" ]; then
    [ -d "$STORAGE" ] && [ -w "$STORAGE" ] && ok "เขียนโฟลเดอร์รูป $STORAGE ได้" || bad "โฟลเดอร์รูป $STORAGE ไม่มีหรือเขียนไม่ได้"
  fi
else
  info "ยังไม่มี .env — คัดลอกจาก .env.example"
fi

echo
echo "สรุป: ผ่าน $PASS รายการ · ไม่ผ่าน $FAIL รายการ"
[ "$FAIL" -eq 0 ]
