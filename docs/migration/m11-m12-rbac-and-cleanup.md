# M-11 (RBAC) + M-12 (Module D) — พร้อมคำตอบข้อ 11.1 และ 11.4

> ต่อจาก [m6-m7-m9.md](m6-m7-m9.md)
> ยืนยันผล: `nuxt typecheck` 0 error · `nuxt build` สำเร็จ · **237 tests passed** · `php -l` ผ่านทุกไฟล์
> · **ทดสอบ end-to-end กับฐานข้อมูลจริง `vehicle_inspection_map` บน localhost แล้ว**

---

## คำตอบข้อ 11.1 และ 11.4 — จากข้อมูลจริง ไม่ใช่การเดา

เชื่อมต่อฐานข้อมูล `vehicle_inspection_map` บน localhost (MySQL 8.4.3) แล้วสำรวจได้ผลดังนี้

### ตารางทั้งหมดที่มีอยู่จริง (9 ตาราง)

| ตาราง | จำนวนแถวจริง | charset |
|---|---:|---|
| `inspection_location` | 5,598 | utf8mb3 |
| `vehicle_inspection` | 4,280 | utf8mb3 |
| `vehicle_inspection_bak` | 236 | utf8mb3 |
| `tabt_location` | 9,345 | utf8mb3 |
| `uploads` | 2,881 | utf8mb3 |
| `open_time` | 4 | utf8mb3 |
| `type_check` | 3 | utf8mb3 |
| `config` | 2 | utf8mb3 |
| `user` | 3 | utf8mb3 |

### ✅ ข้อ 11.1 — Module D (Helpdesk): **ทิ้ง**

**หลักฐาน:** ตาราง `job_request`, `system_list`, `line_token`, `manual` **ไม่มีอยู่ในฐานข้อมูลเลย**
(รวมถึง `booking`, `admin`, `tabt_office_location`, `profile_dlt`, `pbl_person`, `room`)

แปลว่า controller ทั้ง 4 ตัวไม่เคยทำงานได้เลยในระบบนี้ — ทุก action จะ error ที่ query แรก
ไม่ใช่ "โมดูลที่ยังไม่ได้ใช้" แต่เป็น **โค้ดที่คัดลอกมาจากโปรเจกต์อื่นแล้วลืมลบ**

ประกอบกับ LINE Notify (`notify-api.line.me`) ที่ `JobController` เรียกใช้ **ปิดบริการไปแล้วตั้งแต่ 31 มี.ค. 2568**
จึงไม่มีเหตุผลใดที่จะ migrate ต่อ

### ✅ ข้อ 11.4 — RBAC: **ออกแบบใหม่ 3 ระดับ + จำกัดขอบเขตตามสำนักงาน**

**หลักฐานที่นำมาตัดสินใจ:**

| สิ่งที่ตรวจพบ | ผลต่อการออกแบบ |
|---|---|
| ตาราง `auth_item`, `auth_item_child`, `auth_assignment`, `auth_rule` **ไม่มีอยู่จริง** | ไม่มี matrix เดิมให้ย้าย · โมดูล `mdm/admin` ที่ตั้งค่าไว้ใน `web.php` ใช้งานไม่ได้มาตลอด |
| `user.role` เป็น `smallint` **DEFAULT = 10** | ผู้ใช้ใหม่จาก SSO ได้สิทธิ์เจ้าหน้าที่อัตโนมัติ (`AuthService` ไม่เคย set ค่านี้ จึงพึ่ง default) → เก็บสิทธิ์ในคอลัมน์นี้ต่อได้เลย |
| ผู้ใช้ทั้ง 3 คนมี `role = 99`, `offLocCode = '00100'` เหมือนกัน | ระดับ 10 ไม่เคยถูกใช้จริง — ออกแบบใหม่ได้โดยไม่กระทบใคร |
| `inspection_location.province_ab` เป็น **NULL ทั้ง 5,598 แถว** | ใช้คอลัมน์นี้จำกัดขอบเขตไม่ได้ |
| `loc_code → tabt_location.RESP_OFF_LOC_CODE` จับคู่ได้ **5,584/5,598 (99.75%)** ครอบคลุม **184 สำนักงาน** | ✅ นี่คือเส้นทางที่ใช้จำกัดขอบเขตได้จริง |

**ไม่สร้างตาราง RBAC ใหม่** — เก็บสิทธิ์ใน `user.role` เดิม แล้วนิยาม matrix ไว้ในโค้ด
([shared/rbac.ts](../../frontend/shared/rbac.ts)) เหตุผล: เข้ากับ SSO ที่สร้างผู้ใช้อัตโนมัติ ·
ตรวจสิทธิ์ได้จาก JWT โดยไม่ต้อง query ทุก request · matrix อยู่ไฟล์เดียว ทดสอบและ review ผ่าน diff ได้

#### Permission Matrix

| สิทธิ์ | ผู้เยี่ยมชม | เจ้าหน้าที่ (10) | หัวหน้างาน (50) | ผู้ดูแลระบบ (99) |
|---|:--:|:--:|:--:|:--:|
| `map:view` ดูแผนที่สาธารณะ | ✅ | ✅ | ✅ | ✅ |
| `inspection:view` ดูรายการ ตรอ. จากระบบกลาง | — | ✅ | ✅ | ✅ |
| `location:view` / `create` / `update` | — | ✅ | ✅ | ✅ |
| `upload:create` / `upload:delete` | — | ✅ | ✅ | ✅ |
| `master:view` ใช้เป็น dropdown | — | ✅ | ✅ | ✅ |
| `location:delete` ลบ ตรอ. พร้อมรูป | — | ❌ | ✅ | ✅ |
| `dashboard:view` | — | ❌ | ✅ | ✅ |
| `master:manage` แก้ข้อมูลตั้งต้น | — | ❌ | ❌ | ✅ |
| `config:manage` ตั้งค่าระบบ | — | ❌ | ❌ | ✅ |
| `user:manage` กำหนดสิทธิ์ | — | ❌ | ❌ | ✅ |
| `audit:view` | — | ❌ | ❌ | ✅ |
| **จำกัดขอบเขตตามสำนักงาน** | — | ✅ **ใช่** | ❌ ไม่ | ❌ ไม่ |

---

## M-11 — สิ่งที่สร้าง

```
shared/rbac.ts                          matrix + can() + isOfficeScoped()
shared/schemas/user.ts                  Zod ของหน้าจัดการผู้ใช้
server/services/user.service.ts         listUsers / updateUserAccess / countActiveAdmins
server/api/users/{index.get,offices.get,[id].put}.ts
app/pages/master/users.vue              หน้ากำหนดสิทธิ์
```

**เปลี่ยนทุก endpoint จาก `requireRole(event, ตัวเลข)` เป็น `requirePermission(event, PERMISSIONS.X)`**
เมนูฝั่ง client สร้างจาก permission ชุดเดียวกัน (`/api/auth/me` คืน permission ที่คำนวณแล้ว)
จึงไม่มี matrix สองชุดที่หลุดจากกัน — แต่การบังคับใช้จริงยังอยู่ฝั่ง server เท่านั้น (กฎข้อ 8)

### การจำกัดขอบเขตกัน IDOR ที่ทุกจุด

`assertLocationInScope()` ถูกเรียกก่อนอ่าน/แก้/ลบ **รายการเดียว** ทุกครั้ง ไม่ใช่แค่ตอน list
ครอบคลุม: `GET/PUT/DELETE /api/inspection-locations/:id` · `POST /api/inspection-locations`
(ตรวจว่า `loc_code` ใหม่อยู่ในขอบเขต) · `PUT` (ตรวจ **ทั้งค่าเดิมและค่าใหม่** กันการย้ายข้อมูลข้ามสำนักงาน) ·
`GET/POST /api/uploads` · `DELETE /api/uploads/:id` · **`GET /api/files/...`** (ไม่งั้นรู้ `ref` ก็เปิดรูปได้)

ตอบ **404 ไม่ใช่ 403** เมื่ออยู่นอกขอบเขต — ไม่ยืนยันว่ามี id นั้นอยู่จริงในสำนักงานอื่น

### มาตรการกันล็อกตัวเองออกจากระบบ

- ลดสิทธิ์/ปิดบัญชีผู้ดูแลระบบคนสุดท้ายไม่ได้ → 409
- ลดสิทธิ์บัญชีของตัวเองไม่ได้ → 409
- ทุกการเปลี่ยนสิทธิ์บันทึก audit log + log ระดับ `warn` แยกพร้อม before/after

> ⚠️ **ข้อจำกัดของการปิดบัญชี:** `AuthService` บังคับ `status = 10` ทุกครั้งที่ login สำเร็จ (SEC-8 ข้อ 4)
> การปิดบัญชีที่นี่จึงกันได้เฉพาะ session ปัจจุบัน — ถ้าผู้ใช้ยัง login ผ่าน SSO ได้ บัญชีจะเปิดคืนทันที
> การปิดกั้นถาวรต้องทำที่ระบบ SSO ของกรม หรือแก้ SEC-8 ก่อน (เขียนกำกับไว้ในหน้าจอแล้ว)

---

## M-12 — สิ่งที่ลบ

| กลุ่ม | ไฟล์ |
|---|---|
| Controller | `Job`, `SystemList`, `LineToken`, `Manual`, `Report`, `User` |
| Model | `JobRequest(+Search)`, `SystemList(+Search)`, `LineToken(+Search)`, `Manual(+Search)`, `AdminModel(+Search)`, `UserAdmin`, `ProfileDlt`, `OffLocCode(+Search)`, `UserSearch` |
| View | `views/job/`, `views/system-list/`, `views/line-token/`, `views/manual/`, `views/report/`, `views/user/`, `views/site/support.php`, `views/site/index - Copy.php` |
| Config | ถอด `mdm/admin` module ออกจาก `config/web.php` |
| Menu | ตัดเมนู แจ้งปัญหา / คู่มือ / รายงาน / ระบบต่างๆ / Line Token / RBAC ออกจาก sidebar |

**ทุกไฟล์ถูก track ใน git แล้ว** — กู้คืนได้ด้วย `git checkout HEAD -- <path>`

`UserController` + `views/user/` ถูกลบด้วยเพราะใช้ attribute `org_code` และ relation `$model->org`
ที่ **ไม่มีอยู่ใน `User` model** และเรียก `OffLocCode` ที่ชี้ตาราง `tabt_office_location` ซึ่งไม่มีอยู่จริง
— ใช้งานไม่ได้มาตลอด และถูกแทนที่ด้วยหน้า `/master/users` ของระบบ Nuxt แล้ว

**เก็บไว้:** `UserManagerController` + `UserDlt` + `views/user-manager/` — ตัวนี้ชี้ตาราง `user` ที่มีอยู่จริง ทำงานได้

---

## บั๊กที่พบจากการทดสอบ end-to-end (ไม่มีทางเจอจาก unit test)

รันเซิร์ฟเวอร์ที่ build แล้วต่อกับฐานข้อมูลจริง แล้วยิง API ด้วย JWT ของแต่ละระดับ พบว่า
**ทุก endpoint ที่มีการแบ่งหน้าคืน HTTP 500**

```
Error: Incorrect arguments to mysqld_stmt_execute
```

**สาเหตุ:** `mysql2` ใช้ prepared statement จริง ซึ่ง MySQL **ไม่รับ parameter ที่ตำแหน่ง `LIMIT`/`OFFSET`**
โค้ดเดิมเขียน `LIMIT ? OFFSET ?` แล้วผูกค่าเข้าไป — ผ่าน typecheck ผ่าน build ผ่าน unit test
แต่พังทันทีที่แตะฐานข้อมูลจริง กระทบ **6 service** (master-code, inspection, inspection-location, config, user, location)

**แก้:** เพิ่ม `buildLimitClause()` ใน `server/utils/yii-filter.ts` ที่บังคับให้ค่าเป็นจำนวนเต็มไม่ติดลบ
(`Number.isSafeInteger`) ก่อนฝังลง SQL — ค่าที่ไม่ใช่จำนวนเต็มจะ **throw** ไม่ใช่ถูกต่อเข้า SQL
พร้อม test 4 เคสรวมกรณีปลอมค่าเป็น string ผ่าน type assertion

---

## ผลการทดสอบ end-to-end กับฐานข้อมูลจริง

รันเซิร์ฟเวอร์ที่ build แล้ว ต่อกับ `vehicle_inspection_map` และออก JWT ด้วย `modules/api/Jwt.php` ตัวจริง

### สิทธิ์ตามระดับ

| endpoint | ไม่ login | เจ้าหน้าที่ (10) | หัวหน้างาน (50) | ผู้ดูแล (99) |
|---|:--:|:--:|:--:|:--:|
| `GET /api/inspections/provinces` | **200** | 200 | 200 | 200 |
| `GET /api/inspection-locations` | 401 | **200** | 200 | 200 |
| `GET /api/type-checks/options` | 401 | **200** | 200 | 200 |
| `GET /api/type-checks` | 401 | **403** | **403** | 200 |
| `GET /api/dashboard/summary` | 401 | **403** | **200** | 200 |
| `GET /api/configs` | 401 | **403** | **403** | 200 |
| `GET /api/users` | 401 | **403** | **403** | 200 |

### การจำกัดขอบเขต (ข้อมูลจริง 5,598 แถว)

| ผู้ใช้ | เห็นกี่แถว |
|---|---:|
| ผู้ดูแลระบบ (99, สังกัด 00100) | **5,598** |
| หัวหน้างาน (50, สังกัด 50200) | **5,598** |
| เจ้าหน้าที่ (10, สังกัด 50200) | **342** |

342 ตรงกับผลของ query ตรงในฐานข้อมูล (`RESP_OFF_LOC_CODE = '50200'` มี 342 แถว)

### กัน IDOR

| คำขอ | ผล |
|---|---|
| ผู้ดูแลระบบ `GET /api/inspection-locations/3` | **200** |
| เจ้าหน้าที่ (สังกัด 50200) `GET /api/inspection-locations/3` | **404** |

---

## Migration ที่รันบน localhost แล้ว

### `2026_08_16_indexes.sql` — สร้าง index 11 ตัว ✅ รันแล้ว

ตรวจพบว่าตารางหลัก **แทบไม่มี index เลยนอกจาก PRIMARY KEY** — `tabt_location` ไม่มี index บน
`LOC_CODE` ที่ใช้ JOIN ทั้งที่มี 9,345 แถว

ยืนยันด้วย `EXPLAIN` หลังสร้าง index:

```
t  ref  idx_tabt_resp_office  rows=146  Using where; Using index
l  ref  idx_il_loc_code       rows=3    Using where; Using index
```

ทั้งสองตารางใช้ covering index แล้ว ไม่มี full scan เหลือ

> **ยังไม่สร้าง unique index บน `user.username` โดยเจตนา** — `AuthService::upsertFromSso()`
> ค้นด้วย `username = data.id` แต่ตอนสร้างใหม่เขียนค่าที่ผู้ใช้พิมพ์ (คำถามข้อ 11.2 ที่ยังค้าง)
> ถ้าใส่ตอนนี้ การ login ของบางรายอาจล้มเหลวทันที — คำสั่งและวิธีตรวจค่าซ้ำเขียนไว้ในไฟล์แล้ว

### `2026_08_16_create_audit_log.sql` ✅ รันแล้ว

### ยังไม่ได้รัน

- `2026_08_16_utf8mb4.sql` — ตารางทั้งหมดยังเป็น `utf8mb3` (schema default เป็น utf8mb4 แล้ว)
  ต้องสำรองฐานข้อมูลก่อนและทำนอกเวลาราชการ
- `scripts/migrate-photos.mjs` — ย้ายไฟล์แนบออกจาก document root

---

## สิ่งที่พบเพิ่มระหว่างสำรวจฐานข้อมูล (นอกเหนือจากที่ถาม)

| # | สิ่งที่พบ | ผลกระทบ |
|---|---|---|
| 1 | `sql_mode` มี `STRICT_TRANS_TABLES` และคอลัมน์จริงคือ `opentime` char(10), `opentime_etc` varchar(120) | Zod เดิมกำหนด 50/255 → ค่าที่ยาวเกินจะ **error ตอน INSERT** ไม่ใช่ถูกตัด · **แก้แล้ว** ให้ตรงกับคอลัมน์ |
| 2 | `inspection_location.province_ab` เป็น NULL ทั้ง 5,598 แถว | คอลัมน์ "เขตที่รับผิดชอบ" ในหน้าจอไม่มีข้อมูลให้แสดง |
| 3 | `inspection_location.lic_no` ว่างทั้ง 5,598 แถว ขณะที่ `vehicle_inspection` มี 4,253 ค่า | **จับคู่สองตารางด้วย `lic_no` ไม่ได้เลย** (0 แถว) — ข้อมูลประกอบของคำถามข้อ 11.3 |
| 4 | `vehicle_inspection` มีคอลัมน์ `permit_idno` (เลขบัตรประชาชนผู้รับใบอนุญาต) 3,843 ค่า | ข้อมูลส่วนบุคคลตาม PDPA · endpoint แผนที่สาธารณะไม่ส่งออกไปอยู่แล้ว |
| 5 | `uploads` มี **80 แถวกำพร้า** (ref ไม่ตรงกับ ตรอ. ใดเลย) และ **1 ไฟล์เป็น pdf** | สคริปต์ย้ายไฟล์จะรายงานไว้ · endpoint ลบไฟล์จะตอบ 403 สำหรับไฟล์กำพร้า |
| 6 | `vehicle_inspection` **ไม่มีคอลัมน์ `PHASE`** | `InspectionController::actionProvinceMap()` ที่ query `WHERE PHASE = 3` จะ error ที่ SQL ด้วย ไม่ใช่แค่ view หาย |
| 7 | มีตาราง `vehicle_inspection_bak` (236 แถว) | สำเนาที่ทำด้วยมือ ไม่มีโค้ดใดอ้างถึง |
| 8 | ผู้ใช้ทั้ง 3 คนสังกัด `00100` ซึ่งรับผิดชอบเพียง **28 แถว** จาก 5,598 | ⚠️ ทั้งสามคนเป็นเจ้าหน้าที่ส่วนกลาง (สำนักวิศวกรรมยานยนต์ / ศูนย์เทคโนโลยีสารสนเทศ) **ต้องเป็นระดับหัวหน้างานขึ้นไป** ถ้าตั้งเป็นเจ้าหน้าที่จะเห็นแค่ 28 แถว |
| 9 | 14 แถวไม่มีสำนักงานรับผิดชอบ (`RESP_OFF_LOC_CODE` ว่าง) | เจ้าหน้าที่จะไม่เห็นแถวเหล่านี้เลย · หัวหน้างานขึ้นไปเห็นปกติ |

---

## ผลการตรวจสอบ

```
nuxt typecheck   0 error
nuxt build       สำเร็จ
vitest run       237 passed | 17 skipped
php -l           ผ่านทุกไฟล์
end-to-end       ยืนยันสิทธิ์ 7 endpoint × 4 ระดับ + การจำกัดขอบเขต + IDOR กับฐานข้อมูลจริง
```

ชุดทดสอบใหม่: `tests/parity/rbac.test.ts` 67 เคส — ครอบคลุมทุกช่องในตาราง matrix,
การสืบทอดสิทธิ์, ค่า role ติดลบ/เกินขอบเขต, ค่าคาบเกี่ยว (49, 98) และการจำกัดขอบเขต

---

## สถานะ Migration Checklist — ครบทุกข้อแล้ว

| ข้อ | งาน | สถานะ |
|---|---|---|
| P-0 | ย้ายความลับไป env | ✅ โค้ด · ⏳ **รอหมุนความลับด้วยมือ** |
| P-1…P-5 | AccessControl · upload · XSS · dead code · TLS | ✅ |
| P-6 | utf8mb4 | ✅ สคริปต์พร้อม · ⏳ **รอรัน** |
| M-1…M-10 | master code · ค้นหา · แผนที่ · รายการ · CRUD · config · แดชบอร์ด · ไฟล์ · auth | ✅ |
| M-9 | ย้ายไฟล์แนบจริง | ✅ โค้ด · ⏳ **รอรันสคริปต์** |
| M-11 | RBAC | ✅ |
| M-12 | Module D | ✅ ลบแล้ว |

### เหลือ 3 อย่างที่ต้องทำบนเครื่องจริง

1. **หมุนความลับ 3 ตัว** — MySQL password (ตอนนี้ localhost ใช้ `root` ไม่มีรหัสผ่าน), `COOKIE_VALIDATION_KEY`, Google Maps key
2. **รัน `2026_08_16_utf8mb4.sql`**
3. **รัน `scripts/migrate-photos.mjs --apply --thumbnails`**

### ยังค้าง 2 คำถาม

- **ข้อ 11.2** — `username` ตอน upsert จาก SSO ควรเป็นค่าไหน (กระทบการสร้าง unique index)
- **ข้อ 11.3** — `vehicle_inspection` เป็นข้อมูล sync จากระบบกลางหรือไม่ (กำหนดว่า M-5 จะมีส่วนเขียนไหม)
  หลักฐานใหม่: สองตารางจับคู่ด้วย `lic_no` ไม่ได้เลย และ `vehicle_inspection` มีคอลัมน์
  `permit_idno` / `permit_date` / `status` ที่เป็นข้อมูลจากระบบออกใบอนุญาต ขณะที่ `inspection_location`
  มี `ref` / `opentime` / `google_place` ครบ 100% ซึ่งเป็นฟิลด์ที่เจ้าหน้าที่กรอกเอง
  → **น่าจะเป็นคนละแหล่งข้อมูลกันจริง** แต่ยังต้องการคำยืนยัน
