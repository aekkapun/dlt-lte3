# ตัด Yii2 ออกจากการ login + เปลี่ยนแผนที่เป็น DLT GIS Center

> ต่อจาก [data-migration-results.md](data-migration-results.md) · 13 ก.ย. 2569
> ยืนยันผล: `nuxt typecheck` 0 error · `nuxt build` สำเร็จ · **272 tests passed** (จาก 237)
> · ทดสอบหน้า `/map` และ `/locations/new` บน dev server กับ GIS Center จริงแล้ว

---

## 1. Login เรียก SSO ตรงจาก Nuxt

### ก่อน

```
เบราว์เซอร์ → Nuxt /api/auth/login → Yii2 modules/api (AuthService + Jwt) → SSO
```

### หลัง

```
เบราว์เซอร์ → Nuxt /api/auth/login → SSO (config.A002)
                   └─ upsert ตาราง user + ออก JWT เอง
```

**Nuxt ไม่ต้องเรียก Yii2 อีกแล้ว** — ลบ `NUXT_LEGACY_API_BASE` ออกจาก config

| ไฟล์ | หน้าที่ |
|---|---|
| `frontend/server/utils/sso-auth.ts` | แปลผล SSO, ตรวจข้อมูลตาม `User::rules()`, hash รหัสผ่านแบบที่ Yii2 อ่านได้ |
| `frontend/server/services/auth.service.ts` | อ่าน A001/A002, เรียก SSO, upsert ผู้ใช้ |
| `frontend/server/utils/auth.ts` | เพิ่ม `issueAuthToken()` — claim / อายุ 8 ชม. / issuer เหมือน `Jwt::issue()` |
| `frontend/server/api/auth/login.post.ts` | เขียนใหม่ ไม่ proxy ไป Yii2 |
| `frontend/server/utils/dlt-fetch.ts` | HTTP client ที่แนบ intermediate cert ของ `*.dlt.go.th` |

### ตรวจกับระบบจริง

- SSO ใน config ปัจจุบัน: `https://tpms.dlt.go.th/mdm-auth/web/index.php?r=auth/login`
- ส่ง body ว่าง (ไม่มีรหัสผ่าน) ได้ `{"status":400,"message":"Need username and password.","data":""}`
- **ยังไม่ได้ทดสอบ login ด้วยบัญชีจริง** — ต้องให้เจ้าหน้าที่ลองเข้าสู่ระบบหนึ่งครั้ง

### TLS

`tpms.dlt.go.th` และ `giscenter-api.dlt.go.th` ใช้ใบรับรอง `*.dlt.go.th` ใบเดียวกัน
และ **ไม่ส่ง intermediate "GlobalSign RSA OV SSL CA 2018"** มา → Node ตอบ `UNABLE_TO_VERIFY_LEAF_SIGNATURE`
(PHP ของ Yii2 ผ่านเพราะใช้ CA store ของ Windows)
แก้ด้วยการแนบ intermediate ไว้ที่ `frontend/server/assets/certs/` — **ไม่ได้ปิดการตรวจ certificate**

### พฤติกรรมที่เปลี่ยนจาก Yii2 (แก้ SEC-8)

| เรื่อง | Yii2 | Nuxt |
|---|---|---|
| บัญชีที่ปิดใช้งาน | login ผ่าน SSO แล้วถูกเปิดคืนอัตโนมัติ | **ปฏิเสธ** ตอบ 403 "บัญชีนี้ถูกระงับการใช้งาน" |
| `accessToken` ของ SSO | เขียนลง `password_reset_token` | ไม่เขียน (ไม่มีโค้ดใดอ่าน) |
| ข้อมูลบุคลากรไม่ครบ / ยาวเกิน | `save()` ล้มเหลวเงียบ → 401 "รหัสผ่านผิด" | 403 "ข้อมูลบุคลากรจากระบบ MDM ไม่ครบถ้วน" |
| URL ใน A002 | https ที่ไม่ใช่เครือข่ายภายใน | **ต้องเป็นโดเมน `dlt.go.th`** และตรวจซ้ำทุกครั้งก่อนส่งรหัสผ่าน |

**คงไว้เหมือนเดิม:** `A001 = 'N'` ใช้รหัสผ่านในเครื่อง · `username = data.id` · re-hash รหัสผ่านทุกครั้ง (cost 13)
· role เริ่มต้น 10 · rate limit 5 ครั้ง/นาที/IP

**hash รหัสผ่าน:** bcryptjs สร้าง `$2b$` แต่ Yii2 รับเฉพาะ `$2[axy]$` — แปลงป้ายเป็น `$2y$`
มี test ข้ามภาษากับ `yii\base\Security` จริงทั้งสองทิศทาง ระบบ Yii2 จึงยังเปิดคู่ขนานได้

⚠️ ข้อจำกัดที่ยังอยู่: token ที่ออกไปแล้วใช้ได้จนหมดอายุ (8 ชม.) แม้บัญชีจะถูกปิดภายหลัง

---

## 2. แผนที่ใช้ DLT GIS Center แทน Google Maps

| ส่วน | เดิม | ใหม่ |
|---|---|---|
| แผนที่ฐาน | Google Maps JS API (key อยู่ฝั่ง client) | Leaflet + `nostra_basemap` ผ่าน `/api/gis/tile/{z}/{y}/{x}` |
| ค้นหาสถานที่ในฟอร์ม | Google Places Autocomplete | `nostra_landmark` layer 1 ผ่าน `/api/gis/landmarks` |
| หมุด ตรอ. บนหน้า `/map` | Google Marker | Leaflet circleMarker บน canvas |
| ลิงก์นำทางใน popup | เปิด Google Maps | **ยังเป็น Google Maps** — GIS Center ไม่มีบริการนำทาง |

ลบ `useGoogleMaps.ts` และ `NUXT_PUBLIC_GOOGLE_MAPS_API_KEY` แล้ว — ไม่มี key ใดอยู่ฝั่ง client

### การป้องกันโควตา (100,000 request/วัน ต่อ service)

- tile **เปิดสาธารณะ** เพราะ `/map` ไม่ต้อง login (คำถามข้อ 11.5 ยังค้าง)
- ตรวจพิกัด tile ให้อยู่ในช่วงจริง · ซูมเกิน 19 ตอบ 400 (service คืนภาพว่างตั้งแต่ z20)
- cache ในหน่วยความจำ 2,000 tile · `Cache-Control: public, max-age=86400`
- จำกัด 600 คำขอ/นาที/IP เฉพาะคำขอที่ต้องไปถึง GIS Center
- ค้นหาสถานที่ต้อง login และมีสิทธิ์แก้ไขข้อมูล ตรอ. · 60 ครั้ง/นาที/ผู้ใช้

**แนะนำ:** เปิด `proxy_cache` ที่ Nginx สำหรับ `/api/gis/tile/` เพื่อให้ cache อยู่รอดข้ามการ restart

### ผลทดสอบบน dev server

| รายการ | ผล |
|---|---|
| `/map` | tile โหลด 24/24 · วาดหมุด 500 จาก 4,280 จุด · ไม่มีข้อความแผนที่ฐานล้มเหลว |
| `/api/gis/landmarks` ไม่ login | 401 |
| ค้นหา "ตรวจสภาพรถ" ใน `/locations/new` | 10 ผลลัพธ์ · เลือกแล้วเติมละติจูด ลองจิจูด และชื่อสถานที่ · ไม่ค้นซ้ำ |
| ปลายหมุดตรงกับพิกัด | ตรงกันทุกพิกเซล |

---

## 3. ตั้งค่าบน production

```env
# ลบออก
NUXT_LEGACY_API_BASE
NUXT_PUBLIC_GOOGLE_MAPS_API_KEY

# เพิ่ม
NUXT_GIS_CENTER_URL=https://giscenter-api.dlt.go.th
NUXT_GIS_CENTER_TOKEN=<token จาก giscenter.dlt.go.th เมนู Service API>
```

- `.env` ในเครื่องพัฒนาใช้ token เดียวกับ mtr-system — **ควรขอ token แยกให้ระบบนี้** เพราะโควตานับต่อ token
- `NUXT_AUTH_SECRET` ไม่ต้องตรงกับ Yii2 อีกต่อไป เว้นแต่ยังต้องการให้ token ใช้ข้ามสองระบบ

## 4. สิ่งที่ Yii2 ไม่จำเป็นต้องมีแล้ว (ยังไม่ได้ลบ)

- `modules/api/` และการลงทะเบียน module `api` ใน `config/web.php`
- `frontend/tests/parity/jwt-interop.test.ts` — ทดสอบ token จาก Yii2 ซึ่ง Nuxt ไม่ได้รับแล้ว

ลบได้เมื่อยืนยันว่า login ด้วยบัญชีจริงผ่านแล้ว
