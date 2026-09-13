# เข้าสู่ระบบด้วย DLT Auth MDM Gateway + MFA

> ต่อจาก [ui-nuxt-ui-dashboard.md](ui-nuxt-ui-dashboard.md) · 13 ก.ย. 2569
> ยืนยันผล: `nuxt typecheck` 0 error · `nuxt build` สำเร็จ · **307 tests passed**
> · ทดสอบ end-to-end บน dev server กับ Gateway จำลอง · ตรวจ app credentials กับ Gateway จริงแล้ว

---

## ลำดับการเข้าสู่ระบบ

```
รหัสผ่าน ──► Auth MDM Gateway ──► upsert ตาราง user ──┬─► ไม่ต้อง MFA ─────────────► เข้าสู่ระบบ
                                                      ├─► เปิด MFA แล้ว ─► /mfa/verify ─► เข้าสู่ระบบ
                                                      └─► บังคับแต่ยังไม่ตั้ง ─► /mfa/setup ─► รหัสสำรอง ─► เข้าสู่ระบบ
```

ระหว่างรอ MFA (5 นาที, ผิดได้ 5 ครั้ง) **ยังไม่ถือว่าเข้าสู่ระบบ** — API ที่ต้องมีสิทธิ์ตอบ 401

## ความต่างจากแบบเดิม

| เรื่อง | เดิม (SSO tpms + JWT) | ใหม่ |
|---|---|---|
| ปลายทาง | `config.A002` (tpms.dlt.go.th/mdm-auth) | env `NUXT_AUTH_GATEWAY_URL` + app id/secret |
| session | JWT ใน cookie อายุ 8 ชม. | cookie เข้ารหัส (h3 session) อายุ 8 ชม. เก็บ token ของ Gateway ไว้เพิกถอน |
| ปิดบัญชี / เปลี่ยนสิทธิ์ | มีผลเมื่อ token หมดอายุ | **มีผลทันที** — โหลดผู้ใช้จาก DB ทุกคำขอ |
| ออกจากระบบ | ลบ cookie | เพิกถอน token ที่ Gateway แล้วลบ session |
| hash รหัสผ่านในเครื่อง | เก็บทุกครั้ง (โหมดสำรอง A001 = N) | **ไม่เก็บ** — ไม่มีโหมดสำรองแล้ว |
| MFA | ไม่มี | TOTP (Google/Microsoft Authenticator) + รหัสสำรอง 8 ชุด |

## MFA

| ค่าตั้ง | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `NUXT_MFA_ENABLED` | `true` | `false` ปิดทั้งระบบ |
| `NUXT_MFA_REQUIRED_MIN_ROLE` | `99` | role ตั้งแต่ค่านี้ต้องใช้ MFA — 99 ผู้ดูแลระบบ · 50 หัวหน้างานขึ้นไป · 10 ทุกคน · 0 สมัครใจ |
| `NUXT_MFA_SECRET_KEY` | — | hex 64 ตัว เข้ารหัส TOTP secret · **ห้ามเปลี่ยนหลังเริ่มใช้** ไม่งั้นทุกคนต้องรีเซ็ต |

- secret เข้ารหัส AES-256-GCM · รหัสสำรองเก็บเป็น bcrypt hash และใช้ได้ครั้งเดียว
- กันใช้รหัสเดิมซ้ำด้วย `last_used_step` (ตรวจแบบมีเงื่อนไขใน SQL กันคำขอพร้อมกัน)
- ผู้ที่รู้แค่รหัสผ่านตั้ง MFA ทับของเจ้าของบัญชีไม่ได้ (`/api/mfa/setup` ตอบ 403)
- ผู้ถูกยกระดับเป็นสิทธิ์ที่บังคับ MFA ระหว่างใช้งาน จะถูกให้เข้าสู่ระบบใหม่เพื่อตั้งค่า
- ผู้ดูแลระบบรีเซ็ต MFA ให้ผู้ใช้ได้ที่หน้า "ผู้ใช้และสิทธิ์" — บันทึก audit log (`mfa_reset`)
- ผู้ใช้เปิด/ปิดเองได้ที่ "ความปลอดภัยของบัญชี" ในเมนูผู้ใช้ (ระดับที่บังคับปิดเองไม่ได้)

## ไฟล์หลัก

| ไฟล์ | หน้าที่ |
|---|---|
| `server/utils/auth-gateway.ts` | เรียก Gateway (login / logout) และแปลผล |
| `server/utils/session.ts` | session เข้ารหัส สถานะ pending / เข้าสู่ระบบ |
| `server/utils/mfa.ts`, `mfa-runtime.ts` | TOTP, เข้ารหัส, รหัสสำรอง, นโยบาย |
| `server/services/auth.service.ts`, `mfa.service.ts` | ตาราง `user` และ `user_mfa` |
| `server/api/mfa/*` | setup · enable · verify · cancel · disable |
| `server/api/users/[id]/mfa-reset.post.ts` | ผู้ดูแลระบบรีเซ็ต MFA |
| `app/pages/mfa/*`, `app/pages/account/security.vue` | หน้าจอ |
| `db/migrations/2026_09_13_create_user_mfa.sql` | ตาราง `user_mfa` (รันบน localhost แล้ว) |

## ผลทดสอบ end-to-end (Gateway จำลองบน localhost)

| กรณี | ผล |
|---|---|
| รหัสผ่านผิด | 401 · ข้อความภาษาไทย |
| เข้าสู่ระบบครั้งแรก (บังคับ MFA) | ไปหน้าตั้งค่า · สแกน/พิมพ์ key · รหัสผิดถูกปฏิเสธ · รหัสถูกได้รหัสสำรอง 8 ชุด |
| ฐานข้อมูล | secret ไม่มี plaintext · รหัสสำรองเป็น bcrypt · audit `mfa_enable` |
| ระหว่างรอ MFA | API ที่ต้องมีสิทธิ์ 401 · setup/enable 403 |
| เข้าสู่ระบบด้วยรหัสสำรอง | สำเร็จ เหลือ 7 · ใช้ซ้ำไม่ได้ |
| เข้าสู่ระบบด้วยรหัสจากแอป | สำเร็จ · ใช้รหัสเดิมซ้ำ → "รหัสนี้ถูกใช้ไปแล้ว" |
| กรอกบ่อยเกิน | 429 |
| ออกจากระบบ / ยกเลิก MFA | Gateway ได้รับการเพิกถอน token ทุกครั้ง |
| ผู้ดูแลระบบรีเซ็ต MFA | สำเร็จ · เข้าสู่ระบบครั้งถัดไปถูกบังคับตั้งค่าใหม่ |
| ปิดบัญชีระหว่างใช้งาน | คำขอถัดไป 401 ทันที · เข้าสู่ระบบใหม่ 403 และเพิกถอน token |

Gateway จริง: app credentials ที่ลงทะเบียนผ่านการตรวจ (ส่ง body ว่างได้ 400 "Username and password are required")
secret ผิดได้ 401 "Invalid app credentials" ซึ่งระบบจัดเป็นปัญหาการตั้งค่าตามที่ออกแบบ

**ยังไม่ได้ทดสอบ:** เข้าสู่ระบบด้วยบัญชี MDM จริง

## แก้เพิ่มระหว่างทำ

- **CSRF ใช้ไม่ได้ตอนพัฒนา** — cookie `__Host-csrf` ถูกเบราว์เซอร์ทิ้งบน http ทำให้ทุก POST/PUT/DELETE ได้ 403
  เปลี่ยนเป็นใช้ `__Host-` เฉพาะ production
- **หน้า login / logout ไม่แนบ CSRF token** — เปลี่ยนเป็น `$csrfFetch`

## ก่อนขึ้น production

1. รัน `db/migrations/2026_09_13_create_user_mfa.sql`
2. ตั้ง env: `NUXT_AUTH_APP_ID`, `NUXT_AUTH_APP_SECRET`, `NUXT_MFA_SECRET_KEY` (สร้างใหม่ ห้ามใช้ค่าจากเครื่องพัฒนา)
3. ผู้ดูแลระบบ 3 คนเดิมมี `username` เป็นเลขประจำตัวประชาชน — ถ้า MDM username ไม่ใช่เลขเดียวกัน
   จะได้บัญชีใหม่ระดับเจ้าหน้าที่ ต้องยกระดับด้วย SQL:
   `UPDATE user SET role = 99 WHERE username = '<MDM username>';`
4. ผู้ดูแลระบบทุกคนต้องเตรียมโทรศัพท์ที่มีแอป Authenticator สำหรับการเข้าสู่ระบบครั้งแรก
