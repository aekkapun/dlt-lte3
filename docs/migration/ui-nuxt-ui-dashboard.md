# UI ใหม่ตาม Nuxt UI Dashboard Template

> ต่อจาก [sso-direct-and-dlt-gis.md](sso-direct-and-dlt-gis.md) · 13 ก.ย. 2569
> ต้นแบบ: https://dashboard-template.nuxt.dev/ (github.com/nuxt-ui-templates/dashboard)
> ยืนยันผล: `nuxt typecheck` 0 error · `nuxt build` สำเร็จ · **272 tests passed** · ทดสอบทุกหน้าบน dev server

---

## ฐานที่เปลี่ยน

| เดิม | ใหม่ |
|---|---|
| `@nuxtjs/tailwindcss` (Tailwind v3) + `tailwind.config.ts` | `@nuxt/ui` 4.11 + Tailwind v4 (ตั้งค่าใน `app/assets/css/main.css`) |
| คลาสเอง `dlt-btn`, `dlt-input`, `dlt-card` ฯลฯ | คอมโพเนนต์ Nuxt UI (`UButton`, `UInput`, `UPageCard` …) |
| Pinia store `toast` + `AppToast.vue` | `useNotify()` ห่อ `useToast()` — API เดิม `success / error / warning / info` |
| header + แถบเมนูแนวนอน | `UDashboardGroup` + `UDashboardSidebar` พับ/ขยาย/ปรับกว้างได้ + ค้นหาเมนู Ctrl+K |
| modal เขียนเองด้วย Teleport | `UModal` |

ไอคอนใช้ `@iconify-json/lucide` ที่ติดตั้งในโปรเจกต์ — ไม่ต้องเรียก Iconify API ภายนอก
ปิด `@nuxt/fonts` (`ui.fonts: false`) เพื่อไม่ให้ build ต้องดาวน์โหลดฟอนต์

## อัตลักษณ์ DLT บนธีม Nuxt UI

| บทบาท | ค่า |
|---|---|
| primary | `violet` — เลื่อนเฉดที่ใช้จริงเป็น 700 = **#6D28D9** (ม่วง DLT) · ธีมมืดใช้ 400 |
| secondary | ชุดสี `dltred` ที่ 500 = **#ED1C24** (แดง DLT) |
| เหลือง / เทา | `bg-dlt-yellow`, `text-dlt-gray` — ใช้เป็นจุดเน้นเท่านั้น |
| ฟอนต์ | Sarabun ก่อน แล้ว TH Sarabun New เป็น fallback — TH Sarabun New ตัวเล็กเกินไปที่ขนาดตัวอักษรของ dashboard |

โลโก้ `BrandMark` เป็นบล็อกม่วงลาย grid ของ DLT · ธีมสว่างเป็นค่าเริ่มต้น เปลี่ยนเป็นมืดได้จากเมนูผู้ใช้

## โครงสร้าง

| ไฟล์ | หน้าที่ |
|---|---|
| `app/layouts/default.vue` | แถบข้าง + ค้นหาเมนู + เมนูผู้ใช้ |
| `app/composables/useAppNavigation.ts` | เมนูตาม permission — ใช้ร่วมกันทั้งแถบข้าง ค้นหา และการ์ดเมนูหน้าหลัก |
| `app/components/AppPage.vue` | `UDashboardPanel` + navbar + toolbar ของทุกหน้า |
| `app/components/DataTable.vue` | `UTable` แบ่งหน้าฝั่ง server — API เดิม เพิ่ม `badge`, `removable`, `editLabel` |
| `app/components/FilterBar.vue` | แถบตัวกรองเหนือตาราง |
| `app/components/UserMenu.vue`, `BrandMark.vue` | เมนูผู้ใช้ / โลโก้ |

ช่องเลือกพื้นที่ (`LocationAutocomplete`) และช่องค้นหาสถานที่บนแผนที่ (`MapPicker`) เปลี่ยนเป็น `UInputMenu`
แบบค้นหาฝั่ง server — พฤติกรรมเดิมคงไว้ (พิมพ์อย่างน้อย 4 และ 2 ตัวอักษรตามลำดับ)

## ผลทดสอบบน dev server

| หน้า | ตรวจแล้ว |
|---|---|
| หน้าหลัก | ตัวเลขสรุป, แท่งเปรียบเทียบ, การ์ดเมนูลัด · ธีมมืด |
| แผนที่ | tile DLT GIS, หมุด 500 จุด, ตัวกรอง · ผู้ไม่ได้ login เห็นเฉพาะเมนูแผนที่ |
| รายการ / จัดการ ตรอ. | ตาราง เรียงลำดับ แบ่งหน้า ป้าย "ยังไม่มีพิกัด" · มือถือ 375 px |
| บันทึก / แก้ไข ตรอ. | ค้นหาพื้นที่, ค้นหาสถานที่ NOSTRA เติมพิกัดและชื่อ, ข้อความ validation ทุกช่อง, แท็บรูปภาพ, ดูรูปเต็มจอ |
| ข้อมูลหลัก / ตั้งค่า / ผู้ใช้ | ตาราง, modal แก้ไข, กล่องยืนยันการแก้ A001/A002, เลือกระดับสิทธิ์แบบการ์ด |
| เข้าสู่ระบบ | `UAuthForm` + ข้อความ validation ภาษาไทย (ไม่ได้ส่งรหัสผ่านจริงไป SSO) |

## แก้ปัญหาจังหวัด (`province` → `province_ab`)

คอลัมน์ `vehicle_inspection.province` **ว่างทั้ง 4,280 แถว** ทำให้การ์ด "จังหวัดที่มีข้อมูล" แสดง 0
และตัวเลือกจังหวัดบนหน้าแผนที่ว่างเปล่า — ระบบ Yii2 เดิมใช้ `province_ab` เป็นตัวเลือกจังหวัดอยู่แล้ว
(`views/inspection/_search.php:34-39`)

ค่าใน `province_ab`: ชื่อจังหวัด 76 จังหวัด · กรุงเทพฯ แยกเป็น `สำนักงานขนส่งเขตพื้นที่1`–`5` (287 แถว) · ว่าง 25 แถว

| จุด | เดิม | ใหม่ |
|---|---|---|
| การ์ดหน้าหลัก | 0 จังหวัด | **77 จังหวัด** (กรุงเทพฯ ทุกเขตนับเป็น 1) + บอกจำนวนที่ไม่ระบุจังหวัด |
| ตัวเลือกบนแผนที่ | ว่าง | 82 ตัวเลือก — "กรุงเทพมหานคร (ทุกเขตพื้นที่)", เขตพื้นที่ 1–5, แล้วจังหวัดเรียงตามพจนานุกรมไทย |
| ตัวกรองแผนที่ | `province = ?` ไม่เคยตรง | `province_ab = ?` · กรุงเทพฯ ใช้ `LIKE 'สำนักงานขนส่งเขตพื้นที่%'` (parameterized) |
| คอลัมน์จังหวัดในรายการ ตรอ. | `สำนักงานขนส่งเขตพื้นที่1` | `กรุงเทพมหานคร เขตพื้นที่ 1` |

ตรรกะอยู่ใน `frontend/shared/province.ts` · test 15 เคสใน `tests/parity/province.test.ts`

ตรวจกับฐานข้อมูลจริงผ่าน API: กรุงเทพฯ ทั้งหมด 287 · เขตพื้นที่ 1 = 45 · กระบี่ 31 — ตรงกับ SQL ตรงทุกค่า
