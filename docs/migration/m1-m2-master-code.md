# M-1 / M-2 — ประเภทรถที่รับตรวจสภาพ (`type_check`) และ วัน-เวลาทำการ (`open_time`)

> Phase 1 ของแผน Strangler Fig — module ความเสี่ยงต่ำสุดตาม checklist ใน [phase0-analysis.md](phase0-analysis.md) §9
> สถานะ: โค้ดครบทุกไฟล์ · parity test 56 เคสผ่าน · contract test เตรียมไว้รอระบบทั้งสองฝั่งทำงานพร้อมกัน

---

## 1. Analysis

### 1.1 หน้าที่

สองตารางนี้เป็น **master data ที่ใช้เป็นตัวเลือกใน dropdown** ของหน้าจัดการสถานตรวจสภาพรถ

| ตาราง | ใช้ที่ไหน | ความสัมพันธ์ |
|---|---|---|
| `type_check` | `views/location/_form.php:47-56` — Select2 "ประเภทรถ ที่รับตรวจสภาพ" | `InspectionLocation.type_check` → `type_check.code` ([InspectionLocation.php:150](../../models/InspectionLocation.php)) |
| `open_time` | `views/location/_form.php:62-71` — Select2 "วัน-เวลาทำการ" | `InspectionLocation.opentime` → `open_time.code` ([InspectionLocation.php:154](../../models/InspectionLocation.php)) |

โครงสร้างตารางเหมือนกันทั้งคู่: `id` (PK, AI) · `code` (INT, nullable) · `desc` (VARCHAR 255, nullable)

### 1.2 Dependency

```
TypeCheckController ──> TypeCheckSearch ──> TypeCheck ──> ตาราง type_check
        │                                        ▲
        │                                        └── InspectionLocation::getTypeCheck()
        └── views/type-check/{index,_columns,_form,view,create,update}.php

OpenTimeController  ──> OpenTimeSearch  ──> OpenTime  ──> ตาราง open_time
        │                                        ▲
        │                                        └── InspectionLocation::getOpenTime()
        └── views/open-time/{index,_columns,_form,view,create,update}.php
```

ทั้งสองชุดเป็นโค้ดที่ generate จาก gii แล้ว **เหมือนกันบรรทัดต่อบรรทัด** ต่างเพียงชื่อ model → รวมเป็น service/composable/component ชุดเดียวได้ (DUP-2, DUP-3 ใน Phase 0)

### 1.3 Business rules ที่ต้องรักษาไว้ 100%

| # | กฎ | ที่มา | Edge case |
|---|---|---|---|
| BR-1 | `code` ต้องเป็นจำนวนเต็ม | `TypeCheck::rules()` `[['code'], 'integer']` | pattern ของ Yii2 คือ `/^\s*[+-]?\d+\s*$/` → รับค่าติดลบ, รับช่องว่างหน้าหลัง, **ปฏิเสธเลขไทย ๐-๙** และทศนิยม |
| BR-2 | `desc` ยาวไม่เกิน 255 | `[['desc'], 'string', 'max' => 255]` | นับด้วย `mb_strlen` UTF-8 → อักษรไทย 1 ตัว = 1 หน่วย (สระ/วรรณยุกต์นับแยก) |
| BR-3 | **ไม่มีฟิลด์ required** | ไม่มี rule `required` ใน `rules()` | บันทึกเรคอร์ดที่ `code` และ `desc` ว่างทั้งคู่ได้ — เป็นพฤติกรรมที่มีอยู่จริง ห้ามเพิ่ม required |
| BR-4 | ค่าว่างผ่าน validator เสมอ | Yii2 validator `skipOnEmpty = true` | `''` และ `null` ไม่ถูกตรวจ → เก็บเป็น NULL |
| BR-5 | filter `id` ต้องเป็นจำนวนเต็ม **มิฉะนั้นยกเลิก filter ทั้งหมด** | `TypeCheckSearch::search()` บรรทัด 52-56 | ส่ง `id=abc` → `validate()` คืน false → `return $dataProvider` โดยไม่ใส่เงื่อนไขใดเลย → **คืนข้อมูลทั้งหมด ไม่ใช่ผลว่าง** |
| BR-6 | filter `code` และ `desc` เป็น LIKE ครอบ % สองด้าน | `andFilterWhere(['like', ...])` | `code` เป็น INT — MySQL cast โดยปริยาย; Yii2 escape `%` `_` `\` ให้อัตโนมัติ |
| BR-7 | filter ที่ว่างถูกตัดออกจากเงื่อนไข | `Query::isEmpty()` | `''`, `'   '`, `null`, `[]` = ว่าง แต่ **`'0'` ไม่ว่าง** |
| BR-8 | หน้าละ 20 รายการ | `ActiveDataProvider` default | — |
| BR-9 | เรียงได้ตาม `id`, `code`, `desc` | `Sort` ใช้ attribute ของ model | `sort=code` = ASC, `sort=-code` = DESC |
| BR-10 | ลบแบบ hard delete | `$model->delete()` | ไม่มี soft delete, ไม่มี transaction, **ไม่ตรวจว่ามีข้อมูลอ้างอิงอยู่หรือไม่** |
| BR-11 | bulk delete รับ `pks` คั่นด้วยจุลภาค | `actionBulkdelete()` | วนลบทีละตัว — id ที่ไม่มีอยู่จะโยน 404 กลางคัน โดยที่รายการก่อนหน้าถูกลบไปแล้ว |

### 1.4 Query ทั้งหมด (ActiveRecord → SQL เทียบเท่า)

```sql
-- TypeCheckSearch::search() — เงื่อนไขถูกตัดออกอัตโนมัติเมื่อค่าว่าง
SELECT `id`, `code`, `desc` FROM `type_check`
WHERE (`id` = ?) AND (CAST(`code` AS CHAR) LIKE ?) AND (`desc` LIKE ?)
LIMIT 20 OFFSET ?;

SELECT COUNT(*) FROM `type_check` WHERE …;      -- ActiveDataProvider::getTotalCount()

SELECT * FROM `type_check` WHERE `id` = ?;      -- findModel()
INSERT INTO `type_check` (`code`, `desc`) VALUES (?, ?);
UPDATE `type_check` SET `code` = ?, `desc` = ? WHERE `id` = ?;
DELETE FROM `type_check` WHERE `id` = ?;

-- dropdown ใน views/location/_form.php
SELECT `code`, `desc` FROM `type_check`;
```
(ชุดเดียวกันทุกประการสำหรับ `open_time`)

> ⚠️ `desc` เป็น **reserved word** ของ MySQL — ต้องครอบ backtick ทุกจุด โค้ดใหม่ทำแล้วทั้งหมด

### 1.5 Authentication / Authorization เดิม

**ไม่มีเลย** — ทั้งสอง controller มีแค่ `VerbFilter` (บังคับ POST สำหรับ delete) ผู้ใช้ที่ไม่ได้ login แก้ไขข้อมูลได้ (SEC-1 ใน Phase 0)

### 1.6 JavaScript / AJAX เดิม

| จุด | เทคโนโลยี |
|---|---|
| `views/*/index.php` | `kartik\grid\GridView` + Pjax `#crud-datatable-pjax` + `hoaaah\ajaxcrud\CrudAsset` |
| ปุ่มทุกปุ่ม | `role="modal-remote"` → controller คืน JSON `{title, content, footer}` แล้ว jQuery ยัดเข้า modal |
| bulk delete | `BulkButtonWidget` + `data-request-method="post"` |
| `_columns.php` | `CheckboxColumn`, `SerialColumn`, `ActionColumn` |

### 1.7 จุดเสี่ยง

| ระดับ | เรื่อง | การจัดการ |
|---|---|---|
| 🔴 | ไม่มี auth (SEC-1) | โค้ดใหม่บังคับ `requireRole()` ทุก endpoint |
| 🟠 | ลบ master code ที่มี ตรอ. ใช้อยู่ได้ → ข้อมูลกำพร้า | เพิ่มการตรวจ (ดู D-3) |
| 🟠 | ไม่มี ORDER BY → การแบ่งหน้าอาจซ้ำ/ข้ามแถว | บังคับ `ORDER BY id ASC` (ดู D-1) |
| 🟡 | bulk delete ไม่มี transaction | ครอบ transaction (ดู D-2) |
| 🟡 | ไม่มี audit trail (PDPA) | เพิ่มตาราง `audit_log` (ดู D-4) |

---

## 2. ไฟล์ที่สร้าง/แก้ไข

### 2.1 Nuxt 4 (`frontend/`)

```
frontend/
├── nuxt.config.ts                          runtimeConfig, CSRF, Tailwind, Pinia
├── tailwind.config.ts                      DLT CI palette + TH Sarabun New
├── package.json · tsconfig.json · vitest.config.ts · .env.example · .gitignore
│
├── shared/                                 ใช้ร่วม client + server
│   ├── schemas/master-code.ts              Zod ← Yii2 rules() (BR-1..BR-4)
│   ├── schemas/pagination.ts               Zod ← ActiveDataProvider + Sort (BR-5..BR-9)
│   ├── schemas/auth.ts                     Zod ← LoginForm::rules()
│   └── types/index.ts                      ROLE, AuthUser, MasterCodeResource
│
├── server/
│   ├── services/master-code.service.ts     SQL ทั้งหมดอยู่ที่นี่ที่เดียว (กฎข้อ 5)
│   ├── utils/db.ts                         mysql2 pool + withTransaction
│   ├── utils/yii-filter.ts                 จำลอง andFilterWhere / Sort / LIKE escaping
│   ├── utils/auth.ts                       requireAuth / requireRole (กฎข้อ 8)
│   ├── utils/audit.ts                      audit trail (กฎข้อ 9)
│   ├── utils/error.ts                      defineApiHandler + Zod validation (กฎข้อ 7)
│   ├── utils/rate-limit.ts                 กันการเดารหัสผ่าน
│   ├── utils/master-code-handlers.ts       factory ของ handler ทั้ง 7 ตัว
│   └── api/
│       ├── auth/{login.post,logout.post,me.get}.ts
│       ├── type-checks/{index.get,index.post,options.get,[id].get,[id].put,[id].delete,bulk-delete.post}.ts
│       └── open-times/  (ชุดเดียวกัน 7 ไฟล์)
│
├── app/
│   ├── assets/css/main.css                 DLT CI tokens + component classes
│   ├── app.vue · layouts/{default,blank}.vue
│   ├── middleware/auth.global.ts           redirect ตาม role (แทน if/else ใน SiteController)
│   ├── composables/useMasterCodeCrud.ts    state + CRUD + toast (ใช้ $fetch ตามกฎข้อ 4)
│   ├── components/DataTable.vue            แทน kartik GridView
│   ├── components/MasterCodePage.vue       หน้าจัดการที่ใช้ซ้ำได้ทั้ง 2 module
│   ├── components/MasterCodeFormModal.vue  แทน _form.php
│   ├── components/ConfirmDialog.vue        แทน data-confirm
│   ├── components/AppToast.vue             แทน session flash + sweetalert2
│   └── pages/{index,login}.vue · pages/master/{type-check,open-time}.vue
│
├── stores/{auth,toast}.ts                  Pinia
├── db/migrations/2026_08_16_create_audit_log.sql
└── tests/parity/                           56 เคสผ่าน + 11 เคส contract (skip)
```

### 2.2 Yii2 (ระบบเดิม)

| ไฟล์ | สถานะ | เหตุผล |
|---|---|---|
| `modules/api/Module.php` | ใหม่ | โมดูล REST API สำหรับ Phase 1 |
| `modules/api/Jwt.php` | ใหม่ | JWT HS256 ด้วย `hash_hmac` — **ไม่เพิ่ม composer dependency** |
| `modules/api/controllers/AuthController.php` | ใหม่ | `POST /api/v1/auth/login`, `POST /api/v1/auth/verify` |
| `models/AuthService.php` | ใหม่ | ย้ายตรรกะ login ออกจาก controller เพื่อให้ทั้งหน้าเว็บเดิมและ API ใช้โค้ดชุดเดียวกัน |
| `controllers/SiteController.php` | **แก้ไข** | `actionLogin()` เรียก `AuthService::authenticate()` แทนตรรกะเดิม 80 บรรทัด |
| `config/web.php` | **แก้ไข** | ลงทะเบียนโมดูล `api` |

---

## 3. Diff Summary

### 3.1 คงเดิม 100%

| เรื่อง | ยืนยันด้วย |
|---|---|
| Validation rules ทั้งหมด (BR-1..BR-4) | `tests/parity/master-code-rules.test.ts` — 13 เคส |
| การตัด filter ที่ว่าง / LIKE escaping / `'0'` ไม่ใช่ค่าว่าง (BR-6, BR-7) | `tests/parity/yii-filter.test.ts` — 39 เคส |
| **BR-5: `id` ผิดรูปแบบ → คืนข้อมูลทั้งหมด** | จำลองไว้ใน `master-code.service.ts` พร้อม comment อ้างบรรทัดต้นทาง |
| หน้าละ 20 รายการ, รูปแบบ `sort` / `-sort` | `shared/schemas/pagination.ts` |
| ตรรกะ login (SSO, upsert, re-hash, `status = 10`) | `models/AuthService.php` — ย้ายมาแบบคงพฤติกรรม รวมทั้งการค้นผู้ใช้ซ้ำด้วย username ที่ผู้ใช้พิมพ์ |

### 3.2 เปลี่ยนโดยตั้งใจ

| # | เปลี่ยน | เดิม | ใหม่ | เหตุผล |
|---|---|---|---|---|
| **D-0** | **Authorization** | ไม่มีเลย | อ่าน = `role ≥ 10`, เขียน = `role ≥ 99` ตรวจฝั่ง server ทุก endpoint | SEC-1 — ของเดิมเปิดให้ทุกคนแก้ไขได้ ปล่อยไว้ไม่ได้ |
| **D-1** | **ลำดับเริ่มต้น** | ไม่มี `ORDER BY` | `ORDER BY id ASC` | ไม่มี ORDER BY + LIMIT/OFFSET ทำให้แถวซ้ำหรือหายระหว่างเปลี่ยนหน้า |
| **D-2** | **bulk delete** | วนลบทีละตัว ไม่มี transaction | ตรวจครบก่อน แล้วลบใน transaction เดียว | ของเดิมลบครึ่งทางแล้วโยน 404 → ข้อมูลค้างกลางคัน |
| **D-3** | **ตรวจการอ้างอิงก่อนลบ** | ไม่มี | ถ้ามี `inspection_location` ใช้ `code` นี้อยู่ → **409 Conflict** พร้อมจำนวนรายการ | ของเดิมทำให้ ตรอ. ชี้ไป code ที่ไม่มีแล้ว หน้า view แสดงค่าว่างโดยถูก `@` กลบ |
| **D-4** | **Audit trail** | ไม่มี | บันทึก user_id, action, before/after, IP ทุก write ใน transaction เดียวกับข้อมูล | กฎข้อ 9 (PDPA) |
| **D-5** | **Rate limit บน login** | ไม่มี | 5 ครั้ง/นาที/IP | SEC-8 |
| **D-6** | **หน้า login เมื่อรหัสผ่านผิด (SSO ปิด)** | ตกท้ายเมธอด → **หน้าว่างเปล่า** | คืนหน้า login พร้อมข้อความผิดพลาด | ของเดิมเป็นบั๊กที่ผู้ใช้เจอหน้าขาว |
| **D-7** | **ชื่อ query param** | `TypeCheckSearch[code]=x`, `per-page=20` | `code=x`, `perPage=20` | interface ใหม่ไม่ผูกกับ form name ของ Yii2 — ตรรกะการกรองยังเหมือนเดิมทุกประการ |
| **D-8** | **หัวเรื่องหน้า open_time** | `Open Times` (อังกฤษ) | `วัน-เวลาทำการ` | สอดคล้องกับ label ที่ผู้ใช้เห็นจริงใน `views/location/_form.php:70` |
| **D-9** | **UI** | Bootstrap 4 + AdminLTE + kartik GridView + jQuery | Tailwind + Vue 3 `<script setup>` ตาม DLT CI | ตามโจทย์ |

### 3.3 ยังไม่แก้ (จงใจ)

| เรื่อง | เหตุผลที่ยังไม่แตะ |
|---|---|
| SEC-8 — re-hash รหัสผ่าน, เขียน accessToken ลง `password_reset_token`, บังคับ `status = 10` | เป็นตรรกะ auth ที่ต้องทดสอบกับ SSO จริง แก้ระหว่าง migration แล้วพังจะแยกสาเหตุไม่ออก — คงไว้ก่อนตาม Phase 1 แล้วแก้เป็นงานแยก |
| คำถาม 11.2 — `username` ควรเป็น `data.id` หรือค่าที่ผู้ใช้พิมพ์ | รอคำตอบจากเจ้าของระบบ กระทบบัญชีที่มีอยู่ทั้งหมด |
| SEC-2, SEC-3, SEC-5, SEC-7 | อยู่ใน pre-flight checklist P-0..P-5 รอไฟเขียวให้ลงมือกับระบบที่รันอยู่ |

---

## 4. Parity Test

```bash
cd frontend && npm run test:parity
```

### 4.1 ผลปัจจุบัน

```
✓ tests/parity/yii-filter.test.ts          (39 tests)
✓ tests/parity/master-code-rules.test.ts   (13 tests)
✓ tests/parity/jwt-interop.test.ts         ( 4 tests)
↓ tests/parity/live-contract.test.ts       (11 skipped — ต้องมีทั้ง 2 ระบบทำงาน)

Tests  56 passed | 11 skipped (67)
```

`jwt-interop.test.ts` เรียก `modules/api/Jwt.php` **ของจริงผ่าน PHP CLI** แล้วให้ `jose` ฝั่ง Node ตรวจ token — ครอบคลุมชื่อภาษาไทยเต็มรูปแบบ (ก-ฮ สระ วรรณยุกต์), token ที่ถูกดัดแปลง และ secret ที่ไม่ตรง

### 4.2 Contract test (Yii2 vs Nitro)

`live-contract.test.ts` ยิง input ชุดเดียวกันเข้าทั้งสองระบบแล้วเทียบ `totalCount` และเนื้อหาแถว โดยฝั่ง Yii2 เรียก `TypeCheckSearch::search()` ตัวจริงผ่าน `tests/parity/harness/yii-search-dump.php` (อ่านอย่างเดียว) และพก SQL ที่ Yii2 สร้างมาแสดงในข้อความ assertion เมื่อผลไม่ตรง

ครอบคลุม 11 สถานการณ์ รวมถึง edge case สำคัญ:
- `id=abc` → ต้องคืน **ข้อมูลทั้งหมด** (BR-5) ไม่ใช่ผลว่าง
- `desc=%` และ `desc=_` → ต้อง escape ทั้งสองฝั่ง
- `desc='   '` → ต้องถูกตัดทิ้ง
- `code=1` → LIKE บนคอลัมน์ INT
- filter ภาษาไทย, sort DESC, หน้าที่ 2

วิธีรัน (PowerShell):
```bash
$env:PARITY_BASE_URL='http://localhost:3000'; $env:PARITY_TOKEN='<JWT>'; npm run test:parity
```

---

## 5. วิธีติดตั้งและรัน

```bash
mysql -u <user> -p vehicle_inspection_map < frontend/db/migrations/2026_08_16_create_audit_log.sql
```

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

นำค่าที่ได้ไปตั้งทั้งสองฝั่งให้ **ตรงกัน**:
- Yii2 (environment variable ของ web server): `DLT_API_JWT_SECRET`
- Nuxt (`frontend/.env`): `NUXT_AUTH_SECRET`

```bash
cd frontend && cp .env.example .env && npm install && npm run dev
```

---

## 6. Dependencies ที่เพิ่ม

| Package | ใช้ทำอะไร | ทำไมต้องใช้ |
|---|---|---|
| `nuxt`, `vue`, `vue-router` | framework | — |
| `@pinia/nuxt`, `pinia` | client state | แทน session flash message ของ Yii2 |
| `zod` | validation schema ใช้ร่วม client/server | แทน `rules()` ของ Yii2 — ที่เดียวจบทั้งสองฝั่ง |
| `@nuxtjs/tailwindcss` (dev) | UI ตาม DLT CI | แทน Bootstrap 4 + AdminLTE + kartik widgets ~20 ตัว |
| `mysql2` | ต่อ MySQL จาก Nitro | มี prepared statement ในตัว (กฎข้อ 6) — **ไม่ต้องใช้ `ibm_db`** เพราะระบบนี้ไม่มี DB2 |
| `jose` | ตรวจ JWT ฝั่ง Nitro | ไลบรารีมาตรฐาน ตรวจ `exp`/`nbf`/`iss` ครบ ปลอดภัยกว่าเขียนเอง |
| `nuxt-csurf` (dev) | CSRF ของ POST/PUT/DELETE | Compatibility Checklist ข้อ CSRF |
| `@vueuse/core` | `useGeolocation` สำหรับ M-4 (แผนที่) | เตรียมไว้สำหรับ module ถัดไป |
| `vitest`, `vue-tsc`, `typescript` (dev) | test + typecheck | รัน parity test |

**ไม่ได้เพิ่ม:** `exceljs` (ระบบเดิมไม่มี Excel export), `ibm_db` (ไม่มี DB2), PDF library (ไม่มี server-side PDF), และ **ไม่มี composer dependency ใหม่ฝั่ง Yii2** — `Jwt.php` ใช้ `hash_hmac` ที่มากับ PHP

---

## 7. ขั้นต่อไป

1. **P-0 ถึง P-6** (pre-flight security) — ยังไม่ได้ลงมือ รอไฟเขียว
2. **M-3** `GET /api/locations/search` แทน `LocationController::actionSearch()` — read-only, ใช้ `<LocationAutocomplete>` แทน Select2 remote
3. **M-4** แผนที่สาธารณะ — ขึ้นกับคำตอบข้อ 11.5 ว่าต้อง login หรือไม่
4. เมื่อ M-1/M-2 ขึ้น production และใช้งานได้เสถียร → ลบ `controllers/{TypeCheck,OpenTime}Controller.php`, `models/{TypeCheck,OpenTime}{,Search}.php` และ `views/{type-check,open-time}/` ออกจาก Yii2
