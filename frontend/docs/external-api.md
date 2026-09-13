# API สำหรับระบบภายนอก (v1)

ให้ระบบอื่นของกรม เช่น DLT One App ค้นหาสถานตรวจสภาพรถ (ตรอ.) จากระบบนี้

- Base URL: `https://<โดเมนของระบบ>/api/v1`
- อ่านอย่างเดียว ตอบกลับเป็น JSON (UTF-8)
- ทุก endpoint ต้องส่ง API key

## การยืนยันตัวตน

ส่ง key ใน header อย่างใดอย่างหนึ่ง

```http
X-API-Key: dltil_xxxxxxxxxxxxxxxx
```

```http
Authorization: Bearer dltil_xxxxxxxxxxxxxxxx
```

ระบบไม่รับ key จาก query string เพราะ URL ถูกบันทึกลง log ของ proxy และเซิร์ฟเวอร์
key เป็นความลับของระบบปลายทาง ห้ามฝังในแอปฝั่งเบราว์เซอร์ ให้เรียกจากฝั่ง server ของระบบนั้น

### ออก key ให้ระบบใหม่ (ผู้ดูแลระบบ)

```bash
npm run api-key:new -- one-app
```

1. ส่ง key ที่แสดงให้ระบบปลายทางผ่านช่องทางที่ปลอดภัย key แสดงครั้งเดียว
2. เพิ่มบรรทัด `one-app:<sha256>` ต่อท้าย `NUXT_EXTERNAL_API_KEYS` โดยคั่นแต่ละระบบด้วยจุลภาค
3. restart แอป

ยกเลิก key ของระบบใดให้ลบรายการของระบบนั้นออกแล้ว restart
ถ้า `NUXT_EXTERNAL_API_KEYS` ว่าง API ทั้งหมดจะตอบ 503

## โควตา

แต่ละระบบเรียกได้ `NUXT_EXTERNAL_API_RATE_LIMIT` ครั้งต่อนาที ค่าเริ่มต้น 300
เกินแล้วจะได้ 429 พร้อม `data.retryAfter` เป็นจำนวนวินาทีที่ต้องรอ
ผลลัพธ์มี `Cache-Control: private, max-age=300` ระบบปลายทางเก็บ cache ได้ 5 นาที

## Endpoint

### GET `/inspections/nearby`

ตรอ. ที่สถานะ "ปกติ" ใกล้พิกัดที่ระบุ เรียงจากใกล้ไปไกล พร้อมรูปของแต่ละแห่ง

| พารามิเตอร์ | จำเป็น | ค่าเริ่มต้น | ขอบเขต |
|---|---|---|---|
| `lat` | ใช่ | | -90 ถึง 90 |
| `lng` | ใช่ | | -180 ถึง 180 |
| `radius_km` | ไม่ | 50 | มากกว่า 0 ถึง 100 |
| `limit` | ไม่ | 20 | 1 ถึง 50 |

```bash
curl -H "X-API-Key: $KEY" "https://<โดเมน>/api/v1/inspections/nearby?lat=13.7563&lng=100.5018&radius_km=10&limit=5"
```

```json
{
  "items": [
    {
      "id": 1234,
      "name": "ตรอ. ตัวอย่าง",
      "lic_no": "กท.001/2567",
      "exp_date": "2027-01-02",
      "type_check": "รถตามกฎหมายว่าด้วยรถยนต์ ...",
      "addr": "99 ถ.ตัวอย่าง ...",
      "tambon": null,
      "amphur": null,
      "province": "กรุงเทพมหานคร เขตพื้นที่ 1",
      "province_ab": "สำนักงานขนส่งเขตพื้นที่1",
      "tel": "02-000-0000",
      "open_time": "วันจันทร์-เสาร์ เวลา 08.00 น. - 17.00 น.",
      "status": "ปกติ",
      "lat": 13.7601,
      "lng": 100.5102,
      "directions_url": "https://www.google.com/maps/dir/?api=1&destination=13.7601%2C100.5102",
      "photos": [
        {
          "id": 281,
          "thumbnail_url": "https://<โดเมน>/api/public/photos/281?size=thumb",
          "url": "https://<โดเมน>/api/public/photos/281"
        }
      ],
      "distance_km": 1.004
    }
  ],
  "meta": { "lat": 13.7563, "lng": 100.5018, "radius_km": 10, "limit": 5, "count": 1 }
}
```

### GET `/inspection/:lat/:lng`

รูปแบบเดียวกับ route เดิมของ Express ใช้สำหรับระบบที่ย้ายมาจาก route นั้น
คืน **array** ของรายการแบบเดียวกับ `items` ด้านบน รัศมี 50 กม. ใกล้สุด 20 แห่ง

```bash
curl -H "X-API-Key: $KEY" "https://<โดเมน>/api/v1/inspection/13.7563/100.5018"
```

ต่างจาก route เดิม:

- ไม่มี `permit_idno`, `permit_name` และ `coordinates` เพราะเป็นข้อมูลส่วนบุคคลหรือข้อมูลภายใน
- `photos` เป็น array ของรูปที่มี URL เต็ม คอลัมน์ `photos` เดิมว่างทุกแถว
- ร้านที่อยู่ตรงพิกัดที่ส่งมาพอดีจะแสดงด้วย สูตรเดิมหาร้านเหล่านี้ไม่เจอ
- ไม่นับร้าน 2 แห่งที่ยังใช้พิกัดค่าเริ่มต้นของระบบเดิมกลางกรุงเทพฯ
- `lat` และ `lng` เป็นตัวเลข ไม่ใช่ข้อความ
- เพิ่ม `directions_url` และ `province` ที่เป็นชื่อจังหวัด

ระบบใหม่ควรใช้ `/inspections/nearby` ที่กำหนดรัศมีและจำนวนได้

### GET `/inspections/:id`

รายละเอียด ตรอ. หนึ่งแห่ง พร้อมรูป ไม่กรองสถานะ ให้ดูจากฟิลด์ `status`

```json
{
  "id": 80,
  "name": "ส.บัณฑิตยนต์",
  "status": "ปกติ",
  "...": "ฟิลด์เดียวกับรายการด้านบน ยกเว้น distance_km",
  "photos": [
    {
      "id": 281,
      "thumbnail_url": "https://<โดเมน>/api/public/photos/281?size=thumb",
      "url": "https://<โดเมน>/api/public/photos/281"
    }
  ]
}
```

## รูปภาพ

ทุก endpoint ส่ง `photos` มาในแต่ละรายการ

- รูปมาจากข้อมูลที่เจ้าหน้าที่บันทึก และจับคู่ด้วยชื่อกับพิกัด ถ้าไม่มั่นใจว่าตรงร้าน `photos` จะเป็น array ว่าง
- เรียงตามลำดับที่อัปโหลด รูปแรกใช้เป็นหน้าปกได้ สูงสุด 12 รูปต่อแห่ง
- `thumbnail_url` เป็นรูปย่อสำหรับรายการ `url` เป็นรูปขนาดเต็ม
- เปิด URL ของรูปได้โดยไม่ต้องใช้ API key และเก็บ cache ได้ 1 วัน
- ส่งเฉพาะไฟล์ jpg, png, gif และ webp ไม่ส่ง PDF หรือ HEIC
- ตั้ง `NUXT_SITE_URL` บน production เพื่อให้ลิงก์รูปเป็นโดเมนจริง

## รหัสข้อผิดพลาด

| Status | สาเหตุ |
|---|---|
| 400 | พารามิเตอร์ไม่ถูกต้อง รายละเอียดอยู่ใน `data.errors` |
| 401 | ไม่ส่ง key หรือ key ไม่ถูกต้อง |
| 404 | ไม่พบ `id` ที่ขอ |
| 429 | เกินโควตา รอตาม `data.retryAfter` วินาที |
| 503 | ผู้ดูแลยังไม่ได้เปิดใช้งาน API |

```json
{
  "statusCode": 400,
  "message": "พารามิเตอร์การค้นหาไม่ถูกต้อง",
  "data": { "errors": { "lat": ["lat ต้องเป็นตัวเลข"] } }
}
```
