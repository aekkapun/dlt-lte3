# คู่มือ Deploy ระบบแผนที่ ตรอ. บน tss.dlt.go.th

คู่มือนี้พาติดตั้งระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) ที่ `https://tss.dlt.go.th/qtb-map/` ด้วยตัวเองทีละขั้น
ทุกคำสั่งรันบนเซิร์ฟเวอร์ tss.dlt.go.th ยกเว้นหัวข้อที่เขียนว่า "บนเครื่องพัฒนา"

## ภาพรวม

| รายการ | ค่า |
|---|---|
| URL | `https://tss.dlt.go.th/qtb-map/` |
| โฟลเดอร์แอป | `/var/www/qtb-map` |
| โฟลเดอร์รูป | `/var/lib/qtb-map/storage` |
| พอร์ตแอป | `127.0.0.1:3800` |
| ชื่อ process ใน PM2 | `qtb-map` |
| nginx snippet | `/etc/nginx/snippets/qtb-map.conf` |

```
เบราว์เซอร์ ── https://tss.dlt.go.th/qtb-map/... ──▶ nginx ──▶ 127.0.0.1:3800 (PM2: qtb-map)
            ── https://tss.dlt.go.th/...        ──▶ nginx ──▶ แอปเดิม ไม่เปลี่ยน
```

ไฟล์ที่ใช้ในคู่มือนี้อยู่ในโฟลเดอร์ `deploy/` ของ repo

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `deploy/check-server.sh` | ตรวจความพร้อมของเซิร์ฟเวอร์ ไม่แก้อะไรในเครื่อง |
| `deploy/deploy.sh` | ติดตั้ง package, build, เริ่มหรือ reload แอป และตรวจว่าแอปตอบ |
| `deploy/ecosystem.config.cjs` | ค่าของ PM2 |
| `deploy/nginx/qtb-map.conf` | บล็อก nginx เฉพาะ `/qtb-map` สำหรับ include |
| `deploy/nginx/tss.dlt.go.th.conf` | config nginx ทั้งไฟล์ของเซิร์ฟเวอร์ที่ใส่บล็อก `/qtb-map` แล้ว |

## ข้อมูลที่ต้องเตรียมก่อนเริ่ม

- [ ] บัญชี SSH บน tss.dlt.go.th ที่ใช้ `sudo` ได้
- [ ] ฐานข้อมูล: host, ชื่อฐานข้อมูล และบัญชีผู้ดูแลสำหรับสร้าง user ของแอปและรัน migration
- [ ] App ID และ App Secret ของ Auth MDM Gateway ควรออก secret ใหม่สำหรับ production
- [ ] Token ของ DLT GIS Center
- [ ] ที่อยู่ของรูปเดิม เช่นโฟลเดอร์ `web/photo` บนเซิร์ฟเวอร์ระบบเดิม
- [ ] hash ของ API key ระบบภายนอก เช่น one-app ถ้าจะเปิดใช้ API

---

## ส่วนที่ 1 เตรียมเซิร์ฟเวอร์ (ทำครั้งเดียว)

### 1.1 ตรวจ Node.js และ PM2

เซิร์ฟเวอร์นี้มีแอป Node อื่นรันอยู่แล้ว ให้ตรวจเวอร์ชันก่อน

```bash
node -v
```

```bash
pm2 ls
```

- **Node.js:** ต้องเป็น 20.19 ขึ้นไป หรือ 22.12 ขึ้นไป
- **ถ้า Node เก่ากว่า:** อย่าอัปเกรด Node ของทั้งเครื่องทันที เพราะแอปอื่นอาจพัง ให้ติดตั้งเฉพาะ user ด้วย nvm แทน

```bash
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc
nvm install 22
nvm alias default 22
```

- **ถ้ายังไม่มี PM2:** ติดตั้งด้วยคำสั่งด้านล่าง

```bash
npm install -g pm2
```

### 1.2 สร้างโฟลเดอร์

```bash
sudo mkdir -p /var/www/qtb-map /var/lib/qtb-map/storage
sudo chown -R "$USER":"$USER" /var/www/qtb-map /var/lib/qtb-map
```

- **user ที่ใช้:** ต้องเป็น user เดียวกับที่รัน PM2 ห้ามรันแอปด้วย root
- **ที่เก็บรูป:** ไม่เก็บรูปใต้ `/var/www` เพราะถ้ามี server block ใดตั้ง `root /var/www` ไว้ รูปจะเปิดได้ตรงโดยไม่ผ่านการตรวจสิทธิ์

### 1.3 ดึงโค้ด

เลือกวิธีใดวิธีหนึ่ง

**วิธี A: clone จาก GitHub ด้วย deploy key** (อัปเดตครั้งต่อไปง่ายที่สุด)

สร้าง key บนเซิร์ฟเวอร์

```bash
ssh-keygen -t ed25519 -C "tss-qtb-map-deploy" -f ~/.ssh/qtb_map_deploy -N ""
cat ~/.ssh/qtb_map_deploy.pub
```

นำข้อความที่แสดงไปเพิ่มที่ GitHub repo `aekkapun/dlt-inspection-locator` เมนู Settings แล้วเลือก Deploy keys โดยไม่ต้องติ๊ก Allow write access

เพิ่มค่านี้ต่อท้ายไฟล์ `~/.ssh/config`

```
Host github-qtb-map
    HostName github.com
    User git
    IdentityFile ~/.ssh/qtb_map_deploy
    IdentitiesOnly yes
```

```bash
git clone git@github-qtb-map:aekkapun/dlt-inspection-locator.git /var/www/qtb-map
```

**วิธี B: ส่งไฟล์โค้ดขึ้นเครื่อง** (ใช้เมื่อเซิร์ฟเวอร์ออก GitHub ไม่ได้)

บนเครื่องพัฒนา ในโฟลเดอร์ repo

```bash
git archive --format=tar.gz -o qtb-map.tar.gz nuxt-only
```

ส่งไฟล์ `qtb-map.tar.gz` ขึ้นเซิร์ฟเวอร์ด้วย WinSCP หรือ `scp` แล้วแตกไฟล์บนเซิร์ฟเวอร์

```bash
tar -xzf ~/qtb-map.tar.gz -C /var/www/qtb-map
```

วิธีนี้ไม่มีโฟลเดอร์ `.git` สคริปต์ deploy จะข้ามขั้น `git pull` เอง

### 1.4 ตรวจความพร้อม

```bash
cd /var/www/qtb-map
bash deploy/check-server.sh
```

รอบแรกจะยังไม่ผ่านหัวข้อ `.env` เพราะยังไม่ได้สร้าง ส่วนหัวข้อโปรแกรม พอร์ต และเครือข่ายขาออกต้องผ่านทั้งหมด

---

## ส่วนที่ 2 ตั้งค่า `.env`

```bash
cd /var/www/qtb-map
cp .env.example .env
chmod 600 .env
nano .env
```

แก้ค่าต่อไปนี้

| ตัวแปร | ค่าที่ใช้ |
|---|---|
| `PORT` | `3800` |
| `HOST` | `127.0.0.1` |
| `NUXT_APP_BASE_URL` | `/qtb-map/` |
| `NUXT_SITE_URL` | `https://tss.dlt.go.th` |
| `NUXT_DB_HOST`, `NUXT_DB_PORT` | host และพอร์ตของฐานข้อมูล |
| `NUXT_DB_USER`, `NUXT_DB_PASSWORD` | user เฉพาะแอปจากส่วนที่ 3 ห้ามใช้ `root` |
| `NUXT_DB_DATABASE` | `vehicle_inspection_map` |
| `NUXT_STORAGE_ROOT` | `/var/lib/qtb-map/storage` |
| `NUXT_AUTH_SECRET` | สุ่มใหม่ ดูคำสั่งด้านล่าง |
| `NUXT_AUTH_GATEWAY_URL` | `https://it-asset.dlt.go.th/auth-mdm` |
| `NUXT_AUTH_APP_ID`, `NUXT_AUTH_APP_SECRET` | ค่าจาก Auth MDM Gateway |
| `NUXT_MFA_ENABLED` | `true` |
| `NUXT_MFA_REQUIRED_MIN_ROLE` | `99` บังคับ MFA กับผู้ดูแลระบบ |
| `NUXT_MFA_SECRET_KEY` | สุ่มใหม่ ห้ามเปลี่ยนหลังเริ่มใช้งาน |
| `NUXT_GIS_CENTER_URL` | `https://giscenter-api.dlt.go.th` |
| `NUXT_GIS_CENTER_TOKEN` | token ของ GIS Center |
| `NUXT_EXTERNAL_API_KEYS` | เว้นว่างถ้ายังไม่เปิด API ดูส่วนที่ 8 |

สุ่มค่า `NUXT_AUTH_SECRET`

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

สุ่มค่า `NUXT_MFA_SECRET_KEY`

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

- **`NUXT_MFA_SECRET_KEY`:** ถ้าเปลี่ยนหลังผู้ใช้ตั้งค่า MFA แล้ว ทุกคนต้องตั้งค่า MFA ใหม่ ให้เก็บค่านี้สำรองไว้ในที่ปลอดภัย
- **ห้ามคัดลอก `.env` จากเครื่องพัฒนา:** ไฟล์นั้นใช้ `root` และ secret ของเครื่องทดสอบ

---

## ส่วนที่ 3 ฐานข้อมูล

รันคำสั่ง SQL ในส่วนนี้ด้วยบัญชีผู้ดูแลฐานข้อมูล

### 3.1 สำรองฐานข้อมูล

```bash
mysqldump -h <DB_HOST> -u <ADMIN_USER> -p --single-transaction vehicle_inspection_map > ~/vehicle_inspection_map-before-qtb-map-$(date +%Y%m%d).sql
```

### 3.2 สร้าง user ของแอป

ถ้าฐานข้อมูลอยู่คนละเครื่อง ให้ใช้ IP ของ tss.dlt.go.th คือ `172.20.147.100` ถ้าอยู่เครื่องเดียวกันให้ใช้ `localhost`

```sql
CREATE USER 'qtb_map'@'172.20.147.100' IDENTIFIED BY '<รหัสผ่านใหม่>';
GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_inspection_map.* TO 'qtb_map'@'172.20.147.100';
FLUSH PRIVILEGES;
```

user ของแอปไม่มีสิทธิ์แก้โครงสร้างตาราง migration ในขั้นถัดไปจึงต้องรันด้วยบัญชีผู้ดูแล

### 3.3 ตรวจว่าเคยรัน migration แล้วหรือยัง

migration ในโฟลเดอร์ `db/migrations/` บางไฟล์รันซ้ำไม่ได้ ถ้ารันซ้ำจะ error ว่า index ซ้ำ ให้ตรวจก่อน

```sql
USE vehicle_inspection_map;
SHOW TABLES LIKE 'audit_log';
SHOW TABLES LIKE 'user_mfa';
SHOW TABLES LIKE 'location_upload_link';
SHOW INDEX FROM vehicle_inspection WHERE Key_name = 'idx_vi_coords';
SHOW INDEX FROM user WHERE Key_name = 'uq_user_username';
SELECT table_name, table_collation FROM information_schema.tables WHERE table_schema = 'vehicle_inspection_map';
```

| ผลที่เห็น | ความหมาย |
|---|---|
| ไม่มี `idx_vi_coords` | ยังไม่ได้รัน `2026_08_16_indexes.sql` |
| ไม่มี `uq_user_username` | ยังไม่ได้รัน `2026_08_16_user_username_unique.sql` |
| collation ยังเป็น `utf8_...` | ยังไม่ได้รัน `2026_08_16_utf8mb4.sql` |
| ไม่มี `audit_log` หรือ `user_mfa` | รันไฟล์สร้างตารางได้เลย ไฟล์นี้รันซ้ำได้ |
| ไม่มี `location_upload_link` | ยังไม่ได้รัน `2026_09_14_create_location_upload_link.sql` ไฟล์นี้รันซ้ำได้ ต้องมีก่อนใช้ลิงก์ให้ ตรอ. อัปโหลดรูป |

ก่อนรัน unique username ให้ตรวจว่าไม่มี username ซ้ำ ผลต้องว่าง

```sql
SELECT username, COUNT(*) FROM user GROUP BY username HAVING COUNT(*) > 1;
```

### 3.4 รัน migration

รันเฉพาะไฟล์ที่ยังไม่ได้รัน และต้องเรียงตามชื่อไฟล์ เพราะไฟล์ utf8mb4 ต้องรันหลังไฟล์ indexes
ถ้ายังไม่เคยรันเลย ใช้คำสั่งนี้รันครบทุกไฟล์ตามลำดับ และจะหยุดทันทีที่มี error

```bash
cd /var/www/qtb-map
for f in db/migrations/*.sql; do
  echo "== $f"
  mysql -h <DB_HOST> -u <ADMIN_USER> -p vehicle_inspection_map < "$f" || break
done
```

- **ระบบ Yii2 เดิม:** ถ้ายังใช้ฐานข้อมูลเดียวกัน ไฟล์ utf8mb4 จะแปลงทุกตาราง ให้นัดเวลาและทดสอบระบบเดิมหลังรัน
- **MySQL 5.7:** migration ทุกไฟล์ใช้ได้กับ MySQL 5.7.8 ขึ้นไป

---

## ส่วนที่ 4 รูปภาพ

เลือกวิธีใดวิธีหนึ่ง

**วิธี A: ย้ายจากโฟลเดอร์รูปของระบบเดิม**

คัดลอกโฟลเดอร์ `web/photo` จากเซิร์ฟเวอร์ระบบเดิมมาไว้ชั่วคราว

```bash
rsync -av <user>@<เซิร์ฟเวอร์ระบบเดิม>:/path/to/web/photo/ ~/yii-photo/
```

ติดตั้ง package ก่อน เพราะสคริปต์ย้ายรูปต้องใช้ `mysql2` และ `sharp`

```bash
cd /var/www/qtb-map
npm ci
```

ทดลองก่อน โดยยังไม่คัดลอกไฟล์จริง

```bash
npm run migrate:photos -- --source ~/yii-photo
```

คัดลอกจริงพร้อมสร้างรูปย่อที่ขาด

```bash
npm run migrate:photos -- --source ~/yii-photo --apply --thumbnails
```

สคริปต์อ่าน `.env` เอง คัดลอกไปที่ `NUXT_STORAGE_ROOT` และไม่ลบต้นทาง

**วิธี B: ส่งโฟลเดอร์รูปที่ย้ายแล้วจากเครื่องพัฒนา**

ส่งโฟลเดอร์ `frontend\storage\photo` ของเครื่องพัฒนาขึ้นไปที่ `/var/lib/qtb-map/storage/photo` ด้วย WinSCP หรือ `scp -r`
ใช้ได้เมื่อข้อมูลในตาราง `uploads` ของฐานข้อมูลจริงตรงกับเครื่องพัฒนา

ตรวจผล

```bash
find /var/lib/qtb-map/storage/photo -type f | wc -l
```

---

## ส่วนที่ 5 Build และเริ่มแอป

```bash
cd /var/www/qtb-map
bash deploy/check-server.sh
bash deploy/deploy.sh
```

`deploy.sh` ทำงานตามลำดับนี้

1. ตรวจว่ามี `.env` และ Node.js เวอร์ชันถูกต้อง
2. `git pull` ถ้าอยู่บน branch
3. `npm ci`
4. build ด้วย `NUXT_APP_BASE_URL=/qtb-map/`
5. `pm2 startOrReload deploy/ecosystem.config.cjs` แล้ว `pm2 save`
6. ตรวจว่า `http://127.0.0.1:3800/qtb-map/login` ตอบภายใน 60 วินาที

ถ้าเห็นข้อความ "แอปทำงานแล้ว" แปลว่าผ่าน

ให้ PM2 เริ่มแอปเองหลัง reboot โดยทำครั้งเดียว คำสั่งแรกจะพิมพ์คำสั่ง `sudo ...` ออกมา ให้คัดลอกไปรันต่อ

```bash
pm2 startup
```

```bash
pm2 save
```

---

## ส่วนที่ 6 nginx

### 6.1 สำรอง config เดิม

หาไฟล์ site ที่มี `listen 443 ssl`

```bash
grep -l "listen 443" /etc/nginx/sites-enabled/*
```

```bash
sudo cp /etc/nginx/sites-available/<ไฟล์ site> ~/nginx-site-backup-$(date +%Y%m%d).conf
```

### 6.2 เพิ่มเส้นทาง `/qtb-map`

เลือกวิธีใดวิธีหนึ่ง ห้ามทำทั้งสองวิธีพร้อมกัน เพราะ location จะซ้ำจน `nginx -t` ไม่ผ่าน

**วิธี A: include snippet** (แก้ไฟล์เดิมเพียงบรรทัดเดียว)

```bash
sudo cp /var/www/qtb-map/deploy/nginx/qtb-map.conf /etc/nginx/snippets/qtb-map.conf
sudo nano /etc/nginx/sites-available/<ไฟล์ site>
```

เพิ่ม include ต่อจากบล็อก VTPMS และก่อน `location /` ของ Frontend Nuxt พอร์ต 4000

```nginx
    # ===== End VTPMS =====

    # ===== QTB-MAP (ระบบแผนที่ ตรอ. port 3800) =====
    include /etc/nginx/snippets/qtb-map.conf;
    # ===== End QTB-MAP =====

    # Frontend Nuxt (port 4000)
    location / {
```

**วิธี B: ใช้ไฟล์ทั้งไฟล์ที่เตรียมไว้**

ใช้ได้เมื่อ config บนเซิร์ฟเวอร์ยังตรงกับตอนที่เตรียมไฟล์ ให้เทียบก่อน

```bash
diff /etc/nginx/sites-available/<ไฟล์ site> /var/www/qtb-map/deploy/nginx/tss.dlt.go.th.conf
```

ถ้าส่วนที่ต่างมีแค่บล็อก QTB-MAP ให้แทนที่ไฟล์

```bash
sudo cp /var/www/qtb-map/deploy/nginx/tss.dlt.go.th.conf /etc/nginx/sites-available/<ไฟล์ site>
```

### 6.3 ตรวจและ reload

```bash
sudo nginx -t
```

ต้องเห็น `syntax is ok` และ `test is successful` ก่อน แล้วจึง reload

```bash
sudo systemctl reload nginx
```

ถ้า `nginx -t` ไม่ผ่าน ห้าม reload ให้คืนไฟล์จากที่สำรองไว้

```bash
sudo cp ~/nginx-site-backup-<วันที่>.conf /etc/nginx/sites-available/<ไฟล์ site>
```

---

## ส่วนที่ 7 ตรวจหลัง deploy

```bash
curl -I https://tss.dlt.go.th/qtb-map/login
```

ต้องได้ `HTTP/1.1 200`

```bash
curl -s https://tss.dlt.go.th/qtb-map/api/inspections/provinces | head -c 200
```

ต้องได้ JSON รายชื่อจังหวัด

ตรวจในเบราว์เซอร์

- [ ] `https://tss.dlt.go.th/qtb-map/map` แสดงแผนที่ฐานและหมุด คลิกหมุดแล้วเห็นรูป
- [ ] เข้าสู่ระบบด้วยบัญชี MDM ได้ ผู้ดูแลระบบถูกขอตั้งค่า MFA
- [ ] หน้า "จัดการข้อมูล ตรอ." แสดงรูปย่อ
- [ ] เพิ่มรูปใน ตรอ. หนึ่งแห่งแล้วลบออกได้
- [ ] แอปเดิมที่ `https://tss.dlt.go.th/`, `/vtpms/`, `/voas/`, `/gps-log/`, `/myai/` ยังใช้งานได้ตามปกติ

---

## ส่วนที่ 8 เปิด API ให้ระบบภายนอก

ถ้าจะเปิด API ให้ One App มี 2 ทาง

- **ใช้ key เดิมที่ออกไว้แล้ว:** นำ hash บรรทัด `one-app:...` จาก `NUXT_EXTERNAL_API_KEYS` ในเครื่องพัฒนามาใส่ใน `.env` ของเซิร์ฟเวอร์ ส่วน key จริงอยู่ในไฟล์ `C:\Users\DLT\dlt-inspection-api-keys\one-app.txt` บนเครื่องพัฒนา
- **ออก key ใหม่สำหรับ production:** รันคำสั่งด้านล่าง แล้วส่ง key ให้ทีม One App ผ่านช่องทางที่ปลอดภัย

```bash
cd /var/www/qtb-map
npm run api-key:new -- one-app
```

หลังแก้ `.env` ให้ reload แอป

```bash
pm2 reload qtb-map --update-env
```

รายละเอียด endpoint อยู่ใน `docs/external-api.md`

---

## อัปเดตเวอร์ชัน

```bash
cd /var/www/qtb-map
bash deploy/deploy.sh
```

ถ้าใช้วิธีส่งไฟล์โค้ด ให้แตกไฟล์ชุดใหม่ทับก่อน โดยไม่ลบ `.env`

---

## ย้อนกลับ

**แอป**

```bash
cd /var/www/qtb-map
git log --oneline -5
git checkout <commit ก่อนหน้า>
bash deploy/deploy.sh
```

กลับมาใช้เวอร์ชันล่าสุด

```bash
git checkout master
bash deploy/deploy.sh
```

**nginx**

```bash
sudo cp ~/nginx-site-backup-<วันที่>.conf /etc/nginx/sites-available/<ไฟล์ site>
sudo nginx -t && sudo systemctl reload nginx
```

**หยุดแอปชั่วคราว**

```bash
pm2 stop qtb-map
```

**ฐานข้อมูล:** กู้จากไฟล์ที่สำรองไว้ในส่วนที่ 3.1 ตามขั้นตอนของทีมฐานข้อมูล

---

## แก้ปัญหา

| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ |
|---|---|---|
| `502 Bad Gateway` ที่ `/qtb-map/` | แอปไม่ได้รันหรือพอร์ตไม่ตรง | `pm2 ls` และ `pm2 logs qtb-map --lines 50` |
| หน้าเว็บขาว หรือไฟล์ `/qtb-map/_nuxt/...` ได้ 404 | build โดยไม่ได้ตั้ง base path | รัน `bash deploy/deploy.sh` ใหม่ ห้าม build ด้วย `npm run build` ตรง ๆ |
| `/qtb-map/...` ไปโผล่ที่แอปอื่น | ยังไม่ได้ include บล็อก nginx หรือยังไม่ได้ reload | ทำส่วนที่ 6 ใหม่ แล้วตรวจด้วย `sudo nginx -T` |
| เข้าสู่ระบบแล้วได้ 403 | cookie CSRF ไม่ถูกส่ง | ต้องเปิดผ่าน `https://` เท่านั้น |
| เข้าสู่ระบบแล้วขึ้น "ระบบยืนยันตัวตนขัดข้อง" | ค่า Gateway ผิด หรือออกเครือข่ายไม่ได้ | ตรวจ `NUXT_AUTH_*` และดู `pm2 logs qtb-map` |
| แอปเริ่มไม่ได้ ขึ้นว่า `NUXT_AUTH_SECRET` | ไม่ได้ตั้งหรือสั้นกว่า 32 ตัวอักษร | สุ่มค่าใหม่ตามส่วนที่ 2 |
| แผนที่ฐานเป็นช่องว่าง | token GIS ผิด หรือออก GIS Center ไม่ได้ | ตรวจ `NUXT_GIS_CENTER_TOKEN` และรัน `check-server.sh` |
| รูปไม่ขึ้น | ยังไม่ได้ย้ายรูป หรือ path ไม่ตรง | ตรวจ `NUXT_STORAGE_ROOT` และทำส่วนที่ 4 |
| error เกี่ยวกับ `sharp` | คัดลอก `node_modules` มาจาก Windows | ลบ `node_modules` แล้วรัน `npm ci` บนเซิร์ฟเวอร์ |
| `ER_ACCESS_DENIED_ERROR` หรือ `ECONNREFUSED` ของฐานข้อมูล | สิทธิ์ user หรือ firewall | ตรวจส่วนที่ 3.2 และพอร์ต 3306 จากเซิร์ฟเวอร์ |
| migration error `Duplicate key name` | ไฟล์นั้นเคยรันแล้ว | ข้ามไฟล์นั้น แล้วรันไฟล์ถัดไป |
| แอปอื่นบนโดเมนพังหลังแก้ nginx | แก้ไฟล์ผิดตำแหน่ง | คืนไฟล์จากที่สำรองไว้ แล้ว reload |

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `pm2 ls` | ดูสถานะแอป |
| `pm2 logs qtb-map` | ดู log |
| `pm2 reload qtb-map --update-env` | โหลดค่า `.env` ใหม่ |
| `pm2 restart qtb-map` | restart แอป |
| `bash deploy/check-server.sh` | ตรวจความพร้อมของเซิร์ฟเวอร์ |
| `bash deploy/deploy.sh` | deploy หรืออัปเดต |
| `sudo nginx -t && sudo systemctl reload nginx` | ตรวจและโหลด config nginx |

## ข้อควรรู้

- **Cookie:** ระบบใช้ `dlt_il_session` ที่ path `/qtb-map` และ `__Host-qtb-map-csrf` จึงไม่ชนกับ cookie ของแอปอื่นบนโดเมนเดียวกัน
- **IP ผู้ใช้:** บล็อก nginx เขียนทับ `X-Forwarded-For` ด้วย IP จริง แอปใช้ค่านี้ทำ rate limit ห้ามเปลี่ยนเป็น `$proxy_add_x_forwarded_for`
- **จำนวน instance:** ใช้ PM2 instance เดียว เพราะ rate limit และ cache ของ tile อยู่ในหน่วยความจำ
- **เปลี่ยน path:** ต้องแก้ `NUXT_APP_BASE_URL` ใน `deploy/deploy.sh` และ `deploy/ecosystem.config.cjs` รวมถึงบล็อก nginx ให้ตรงกัน แล้ว build ใหม่
- **ไฟล์ลับ:** `.env` ต้องมีสิทธิ์ 600 และห้าม commit
