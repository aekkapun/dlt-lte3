# Pre-flight Security (P-0…P-6) + M-3 / M-4 / M-5 / M-8

> ต่อจาก [phase0-analysis.md](phase0-analysis.md) และ [m1-m2-master-code.md](m1-m2-master-code.md)
> ยืนยันผล: `nuxt typecheck` ผ่าน 0 error · `nuxt build` สำเร็จ · parity test 71 เคสผ่าน · `php -l` ผ่านทุกไฟล์

---

## ส่วนที่ 1 — Pre-flight Security ในระบบ Yii2 เดิม

### P-0 · ย้ายความลับออกจากซอร์ส (SEC-3)

| ไฟล์ | เดิม | ใหม่ |
|---|---|---|
| [config/db.php](../../config/db.php) | `root` และรหัสผ่านเขียนตรงในไฟล์ | `dlt_env('DB_USER')`, `dlt_env('DB_PASS')` |
| [config/web.php:18](../../config/web.php) | `cookieValidationKey` เขียนตรง | `dlt_env('COOKIE_VALIDATION_KEY')` — **ไม่มี default บังคับให้ต้องตั้งค่า** |
| [config/web.php:26](../../config/web.php) | Google Maps key เขียนตรง | `dlt_env('GOOGLE_MAPS_API_KEY', '')` |
| [views/location/_form.php:79](../../views/location/_form.php) | Google Maps key เขียนตรงซ้ำอีกจุด | อ่านจาก `assetManager` config |

เพิ่ม [config/env.php](../../config/env.php) — ตัวโหลด `.env` ขนาดเล็กที่ไม่ต้องพึ่ง composer package
ลำดับความสำคัญ: environment variable ของระบบ → ไฟล์ `.env` → ค่า default
เพิ่ม [.env.example](../../.env.example) และใส่ `/.env`, `/frontend/.env` ใน `.gitignore`

> ⚠️ **โค้ดแก้แล้ว แต่ยังต้องหมุนความลับด้วยมือ** — ค่าเดิมทั้ง 3 ตัวยังอยู่ในประวัติ Git
> 1. เปลี่ยนรหัส MySQL และสร้าง user เฉพาะแอป (`GRANT SELECT, INSERT, UPDATE, DELETE`) เลิกใช้ `root`
> 2. `php -r "echo bin2hex(random_bytes(32));"` → ใส่เป็น `COOKIE_VALIDATION_KEY` ใหม่
>    (คีย์เดิมรั่ว = ปลอม identity cookie เป็นผู้ใช้คนใดก็ได้)
> 3. สร้าง Google Maps key ใหม่ + ตั้ง HTTP referrer restriction แล้วลบคีย์เดิมทิ้ง
> 4. ถ้า repo นี้เคย push ขึ้น remote สาธารณะ ให้ล้างประวัติด้วย `git filter-repo`

### P-1 · ใส่ Authorization ทุก controller (SEC-1)

เพิ่ม [controllers/BaseAuthController.php](../../controllers/BaseAuthController.php) — controller ฐานที่บังคับ `AccessControl`
รองรับสิทธิ์ 3 ระดับต่อ controller: `$minRole` (อ่าน) · `$writeMinRole` (แก้ไข) · `$publicActions` (ไม่ต้อง login)

| Controller | อ่าน | แก้ไข | เปิดสาธารณะ | เหตุผล |
|---|---|---|---|---|
| `ConfigController` | 99 | 99 | — | แก้ `config.A002` = URL ของ auth API ได้ |
| `UserController`, `UserManagerController` | 99 | 99 | — | จัดการบัญชีผู้ใช้ |
| `TypeCheckController`, `OpenTimeController`, `SystemListController` | 99 | 99 | — | master data ของระบบ |
| `LineTokenController` | 99 | 99 | — | token เป็นความลับ |
| `ManualController` | 10 | 99 | — | ทุกคนอ่านคู่มือได้ แก้ได้เฉพาะผู้ดูแล |
| `LocationController` | 10 | 10 | — | เจ้าหน้าที่บันทึกข้อมูล ตรอ. |
| `JobController` | 10 | 10 | — | เจ้าหน้าที่แจ้งปัญหาของตนเอง |
| `InspectionController` | 10 | 99 | `find`, `all-map`, `province-map` | คงหน้าแผนที่ให้เข้าได้เหมือนเดิม (รอข้อ 11.5) |
| `Apiv6Controller` | ต้อง login | — | — | ปิดช่องใช้เป็น proxy ปกปิดตัวตน |

`behaviors()` ของทุก controller ถูกแก้ให้ `array_merge(parent::behaviors(), [...])` เพื่อไม่ให้เขียนทับกฎของ parent

### P-2 · ปิดช่อง Arbitrary File Upload → RCE (SEC-2)

**สามชั้น:**

1. [web/photo/.htaccess](../../web/photo/.htaccess) และ `web/photo_qa/.htaccess` — ปิดการรันสคริปต์ในโฟลเดอร์อัปโหลด
   (ถ้าใช้ Nginx ต้องเพิ่ม `location ^~ /photo/ { location ~ \.php$ { return 403; } }` เอง)
2. [controllers/UploadSecurityTrait.php](../../controllers/UploadSecurityTrait.php) — รวมการตรวจไว้ที่เดียว แทนที่โค้ดซ้ำใน 2 controller (DUP-1)
   - `sanitizeUploadRef()` — `ref` ต้องตรง `/^[A-Za-z0-9_-]{4,64}$/` **กัน path traversal** (เดิมรับจาก POST ต่อ path ตรง ๆ)
   - `assertUploadIsImage()` — ตรวจขนาด ≤ 10 MB, นามสกุลตาม whitelist, **MIME จาก magic bytes ด้วย `finfo`**, และ `getimagesize()` บน path ในเครื่อง
   - `generateUploadFileName()` — ชื่อไฟล์จาก `generateRandomKey(16)` ไม่นำชื่อของผู้ใช้มาประกอบ path (เดิมใช้ `md5(baseName.time())` ซึ่งเดาได้)
3. `CreateDir()` เปลี่ยนสิทธิ์โฟลเดอร์จาก `0777` → `0755`

whitelist นามสกุล: `jpg, jpeg, jfif, png, gif, webp, heic, heif`
เลือกจากการสำรวจไฟล์จริงในระบบ (4,484 jpg · 1,198 jpeg · 84 png · 44 jfif · 9 heic · 1 pdf)
HEIC จากมือถือยังอัปโหลดได้ แต่ข้ามขั้น `getimagesize()` เพราะ PHP อ่านไม่ได้ — ยังตรวจ MIME อยู่

> สแกนโฟลเดอร์อัปโหลดแล้ว **ไม่พบไฟล์สคริปต์ค้างอยู่** (php/phtml/phar/cgi/py/pl/sh/jsp/asp) — ยังไม่มีร่องรอยการถูกใช้ช่องโหว่นี้
> แต่ควรตรวจ access log ย้อนหลังหา POST ไป `/location/upload-ajax` และ `/job/upload-ajax` จาก IP ภายนอกเพื่อยืนยัน

### P-3 · ปิด Stored XSS ใน InfoWindow (SEC-5)

`Html::encode()` ครอบทุกค่าใน [all-map.php](../../views/inspection/all-map.php),
[find.php](../../views/inspection/find.php), [location/view.php](../../views/location/view.php)
พร้อม `urlencode()` ที่พิกัดในลิงก์ และเพิ่ม `rel="noopener noreferrer"` ให้ลิงก์ `target="_blank"`

ฝั่ง Nuxt แก้ที่ต้นเหตุ — `InspectionMap.vue` สร้างเนื้อหา InfoWindow ด้วย `document.createElement` + `textContent`
ไม่มีการต่อ string เป็น HTML จากข้อมูลผู้ใช้เลย จึงไม่มีทางเกิด XSS ได้

### P-4 · ลบ dead code ที่มี SQL Injection (SEC-4)

ลบ `controllers/ReportController.php` — อ้าง class `Booking`, `BookingSearch`, `PblPerson`, `Entryform` ที่ไม่มีอยู่จริง
(ทุก action fatal error อยู่แล้ว) และมี string concatenation เข้า SQL ตรง ๆ ที่ห้ามนำ pattern ไปใช้ต่อ
กู้คืนได้ด้วย `git checkout HEAD -- controllers/ReportController.php` · ไฟล์ `views/report/` ยังอยู่ รอตัดสินใจพร้อม Module D (ข้อ 11.1)

### P-5 · ปิด Open Proxy + เปิด TLS Verification (SEC-7)

[controllers/Apiv6Controller.php](../../controllers/Apiv6Controller.php) เขียนใหม่:

| เดิม | ใหม่ |
|---|---|
| ไม่มี auth | `AccessControl` — ต้อง login |
| ไม่จำกัดจำนวนครั้ง | 30 ครั้ง/นาที/ผู้ใช้ ผ่าน cache |
| `SSL_VERIFYPEER = false`, `SSL_VERIFYHOST = false` | `true` และ `2` |
| ไม่มี timeout | connect 5 วิ · total 15 วิ |
| `$datalink` ส่งต่อดิบ ๆ | ต้องตรง `/^[A-Za-z0-9_\-]{1,128}$/` |
| URL และ Referer hardcode | `dlt_env('DLT_V6_API_URL')`, `dlt_env('DLT_V6_API_REFERER')` |
| `$data_arr['datas'] ?: [...]` — array ว่างกลายเป็น error | แยกกรณี "ไม่มีข้อมูล" ออกจาก "ผิดพลาด" อย่างชัดเจน |

> ⚠️ ยังเหลือประเด็นที่แก้เองไม่ได้: key ของ API ปลายทางคำนวณจากวันที่ล้วน ๆ (`In$YYYYDD Pt<เลข> i0n`)
> ใครอ่านซอร์สก็สร้างเองได้ ไม่ใช่การยืนยันตัวตนจริง — **ต้องประสานทีมเจ้าของ `api.dlt.go.th` ให้เปลี่ยนเป็น shared secret ที่หมุนได้**

### P-6 · เตรียม migrate charset เป็น utf8mb4

[frontend/db/migrations/2026_08_16_utf8mb4.sql](../../frontend/db/migrations/2026_08_16_utf8mb4.sql) —
สคริปต์พร้อมขั้นตอนตรวจก่อน/หลัง รวมคำสั่งหา index ที่ยาวเกิน 191 ตัวอักษร และ query ตรวจอักขระไทยหลังแปลง
**ยังไม่ได้รัน** — ต้องสำรองฐานข้อมูลและทำนอกเวลาราชการ

### ยังไม่แก้ (จงใจ)

**SEC-8** — re-hash รหัสผ่านทุกครั้งที่ login, เขียน SSO accessToken ลง `password_reset_token`, บังคับ `status = 10`
คงพฤติกรรมเดิมไว้ทั้งหมดใน [models/AuthService.php](../../models/AuthService.php)
เหตุผล: เป็นตรรกะ auth ที่ต้องทดสอบกับ SSO จริง ถ้าแก้ปนไปกับ migration แล้วพังจะแยกสาเหตุไม่ออก
มาตรการชดเชยที่ใส่แล้ว: rate limit 5 ครั้ง/นาที/IP บน `/api/auth/login` และบันทึก log ทุกครั้งที่ login สำเร็จ/ล้มเหลว

**SEC-9** — LINE Notify (`notify-api.line.me`) ปิดบริการไปแล้วตั้งแต่ 31 มี.ค. 2568
โค้ดใน `JobController::notify_messageToGroup()` จึงไม่ทำงาน รอผลตัดสินใจข้อ 11.1 ก่อนว่าจะย้ายไป Messaging API หรือทิ้ง

---

## ส่วนที่ 2 — M-3 / M-4 / M-5 / M-8

### M-3 — ค้นหาตำบล/อำเภอ/จังหวัด

| ชั้น | ไฟล์ | แทนของเดิม |
|---|---|---|
| Service | `server/services/location.service.ts` | `TabtLocation::find()` ใน LocationController |
| API | `server/api/locations/search.get.ts` | `LocationController::actionSearch()` |
| Component | `app/components/LocationAutocomplete.vue` | Select2 remote ใน `views/location/_form.php:24-41` |

คงพฤติกรรมเดิม: LIKE ครอบสองด้าน · จำกัด 20 รายการ · ต้องพิมพ์ ≥ 4 ตัวอักษรจึงเริ่มค้น
เพิ่ม: `ORDER BY LOC_FULL_DESC` (ของเดิมไม่มี ทำให้ได้ 20 รายการคนละชุดในแต่ละครั้ง), debounce 250 ms,
ตัดผลลัพธ์ที่มาช้ากว่าคำค้นล่าสุด, นำทางด้วยลูกศร/Enter/Escape, ต้อง login (เดิมไม่ต้อง)

### M-4 — แผนที่สาธารณะ

| ชั้น | ไฟล์ |
|---|---|
| Service | `listMapPoints()`, `listProvinces()` ใน `server/services/inspection.service.ts` |
| API | `server/api/inspections/map.get.ts`, `provinces.get.ts` |
| Component | `app/components/InspectionMap.vue`, composable `useGoogleMaps.ts` |
| Page | `app/pages/map.vue` |

**ความต่างที่ตั้งใจ:**

| # | เดิม | ใหม่ | เหตุผล |
|---|---|---|---|
| D-10 | สร้าง marker ทุกแถวรวมแถวที่ `lat`/`lng` เป็น NULL | ตัดแถวที่ไม่มีพิกัดออก | ของเดิมได้ marker ที่พิกัด (0, 0) กลางมหาสมุทรแอตแลนติก |
| D-11 | render marker ทั้งหมดพร้อมกันจากฝั่ง server (~4,000 จุด) | render เฉพาะจุดในกรอบแผนที่ปัจจุบัน สูงสุด 500 จุด อัปเดตเมื่อ `idle` | ของเดิมทำให้เบราว์เซอร์ค้าง |
| D-12 | ส่งทุกคอลัมน์รวม `permit_name` | ส่งเฉพาะ 8 ฟิลด์ที่หน้าแผนที่ใช้ | ไม่เผยแพร่ชื่อผู้ได้รับใบอนุญาตออกสู่สาธารณะโดยไม่จำเป็น |
| D-13 | ไม่มีตัวกรอง | กรองตามจังหวัด / ประเภทที่รับตรวจ / คำค้น | ไม่ต้องโหลดทุกจุดพร้อมกัน |
| D-14 | ไม่มี rate limit | 60 ครั้ง/นาที/IP | endpoint เปิดสาธารณะ |

> **`/map` และ `/api/inspections/map` เปิดสาธารณะ** — ตรงกับพฤติกรรมที่ระบบเดิมเป็นอยู่
> (`inspection/all-map` ไม่มี AccessControl) **ยังรอคำตอบข้อ 11.5**
> ถ้าต้องปิด: ลบ `'/map'` ออกจาก `PUBLIC_ROUTES` ใน `app/middleware/auth.global.ts`
> และเพิ่ม `await requireRole(event, ROLE.USER)` ใน `map.get.ts` — สองบรรทัด

### M-5 — รายการ ตรอ.

| ชั้น | ไฟล์ |
|---|---|
| Service | `listInspections()`, `findInspection()` |
| API | `server/api/inspections/index.get.ts`, `[id].get.ts` |
| Composable | `app/composables/useListQuery.ts` (ใช้ร่วมกับ M-1/M-2) |
| Page | `app/pages/inspections/index.vue` |

Parity ที่รักษาไว้: LIKE filter ครบ 13 คอลัมน์ · `andFilterWhere` ตัดค่าว่าง ·
**และกฎสำคัญ — ถ้า `id`/`lat`/`lng` ผิดรูปแบบ `validate()` ไม่ผ่าน ระบบเดิมจะคืนข้อมูลทั้งหมดโดยไม่กรองเลย** จำลองไว้ตรงตัว

หน้านี้เป็น **อ่านอย่างเดียว** — ระบบเดิมมี create/update/delete บน `vehicle_inspection` ด้วย
ยังไม่ย้ายเพราะรอคำตอบข้อ 11.3 ว่าตารางนี้ sync มาจากระบบกลาง (ห้ามแก้) หรือเจ้าหน้าที่ดูแลเอง

### M-8 — แดชบอร์ด

| ชั้น | ไฟล์ |
|---|---|
| Service | `countByTypeCheck()`, `getInspectionStats()` |
| API | `server/api/dashboard/summary.get.ts` |
| Component | `app/components/StatTile.vue`, `app/components/RankedBarList.vue` |
| Page | `app/pages/index.vue` |

**พบบั๊กในสถิติของระบบเดิม:** raw SQL ใช้ `COUNT(type_check)` ซึ่งไม่นับแถวที่คอลัมน์นั้นเป็น NULL
กลุ่ม "ไม่ระบุประเภท" จึงแสดงเป็น 0 ทั้งที่มีข้อมูลอยู่จริง
service คืนทั้งสองค่า — `count` (ตามสูตรเดิม) และ `rowCount` (`COUNT(*)`, จำนวนจริง)
หน้าจอใช้ `rowCount` และแสดงหมายเหตุกำกับเมื่อสองค่าต่างกัน

#### หมายเหตุเรื่องสีของกราฟ

ตรวจชุดสีอัตลักษณ์ DLT ด้วยเครื่องมือ validate palette แล้ว — **ใช้เป็นสีแยกหมวดหมู่ (categorical) ไม่ได้**

```
[FAIL] Lightness band   #FFDE17 อยู่นอกช่วงความสว่างที่ใช้ได้ (0.901)
[FAIL] Chroma floor     #939597 ความอิ่มสี 0.004 — อ่านเป็นสีเทา ไม่ใช่สีระบุตัวตน
[WARN] Contrast         #FFDE17 ต่างจากพื้นขาวเพียง 1.3:1 · #939597 2.93:1
```

กราฟบนแดชบอร์ดจึงเป็น **ชุดข้อมูลเดียว สีเดียว** (ม่วง `#6D28D9`) ซึ่งถูกต้องตามงานของข้อมูลอยู่แล้ว —
โจทย์คือ "เทียบขนาด" ไม่ใช่ "แยกตัวตน" จึงไม่ต้องใช้หลายสี และไม่ต้องมี legend
ถ้าอนาคตต้องทำกราฟที่แยกหมวดด้วยสีจริง ๆ ต้องสร้าง step เพิ่มจากเฉดม่วง/แดงของ CI แล้ว validate ใหม่ ห้ามใช้เหลืองกับเทาเป็นสีชุดข้อมูล

---

## ผลการตรวจสอบ

```
nuxt typecheck   0 error
nuxt build       สำเร็จ — 3.93 MB (1.12 MB gzip)
vitest run       71 passed | 17 skipped (contract test ต้องมี 2 ระบบทำงานพร้อมกัน)
php -l           ผ่านทุกไฟล์ที่สร้าง/แก้ไข
```

ปัญหาที่เจอตอน typecheck และแก้แล้ว (ไม่พบตอน build เพราะ esbuild ไม่ตรวจชนิด):

| ปัญหา | แก้ |
|---|---|
| Nitro auto-import เฉพาะ `server/utils/` ทำให้เรียก service ไม่เจอ → ReferenceError ตอนรัน | เพิ่ม `nitro.imports.dirs: ['./server/services']` |
| `pinia.storesDirs: ['./stores/**']` ถูกตีความเทียบกับ `srcDir` (= `app/`) ไม่ใช่ root | ใช้ absolute path ผ่าน `fileURLToPath` |
| helper validate ใช้ generic `ZodSchema<T>` ทำให้ได้ชนิด **อินพุต** แทน **เอาต์พุต** (`page` กลายเป็น optional) | เปลี่ยนเป็น `<S extends ZodTypeAny>` + `TypeOf<S>` |
| `nuxt-csurf` ไม่มีตัวเลือก `excludedUrls` | ตัดออก — โมดูลแนบ header ให้ `$fetch` ฝั่ง client อัตโนมัติอยู่แล้ว |

---

## สถานะ Migration Checklist

| ข้อ | งาน | สถานะ |
|---|---|---|
| P-0 | ย้ายความลับไป env | ✅ โค้ด · ⏳ **รอหมุนความลับด้วยมือ** |
| P-1 | AccessControl ทุก controller | ✅ |
| P-2 | Upload validation + .htaccess | ✅ |
| P-3 | `Html::encode()` ใน InfoWindow | ✅ |
| P-4 | ลบ ReportController | ✅ |
| P-5 | Apiv6 TLS + auth | ✅ |
| P-6 | utf8mb4 | ✅ สคริปต์พร้อม · ⏳ **รอรันบนฐานข้อมูลจริง** |
| M-1 | `type_check` CRUD | ✅ |
| M-2 | `open_time` CRUD | ✅ |
| M-3 | ค้นหาพื้นที่ | ✅ |
| M-4 | แผนที่สาธารณะ | ✅ (ตั้งสมมติฐานเรื่อง public — รอข้อ 11.5) |
| M-5 | รายการ ตรอ. | ✅ อ่านอย่างเดียว (ส่วนเขียนรอข้อ 11.3) |
| M-6 | Location CRUD (ไม่รวมรูป) | ⬜ ยังไม่เริ่ม |
| M-7 | Config management | ⬜ ยังไม่เริ่ม |
| M-8 | แดชบอร์ด | ✅ |
| M-9 | File upload + thumbnail + gallery | ⬜ ยังไม่เริ่ม (ต้อง migrate ไฟล์จริง 3,940 โฟลเดอร์ / 5,821 ไฟล์) |
| M-10 | Auth bridge | ✅ ใช้งานได้แล้ว (JWT HS256, มี interop test ข้ามภาษา) |
| M-11 | RBAC ใหม่ | 🔒 **รอคำตอบข้อ 11.4** |
| M-12 | Module D (Helpdesk) | 🔒 **รอคำตอบข้อ 11.1** |
