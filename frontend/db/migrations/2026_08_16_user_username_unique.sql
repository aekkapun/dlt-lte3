-- UNIQUE index บน `user.username`  (คำตอบข้อ 11.2)
--
-- เดิมยังใส่ไม่ได้เพราะ `AuthService::upsertFromSso()` ค้นผู้ใช้ด้วย `username = data.id`
-- แต่ตอนสร้างใหม่เขียนค่าที่ผู้ใช้พิมพ์ และตอนอัปเดตเขียนทับด้วย `data.username`
-- ถ้าสามค่านั้นไม่ตรงกันจะเกิดบัญชีซ้ำ แล้ว unique index จะทำให้ login ล้มเหลวทันที
--
-- แก้ที่ต้นเหตุแล้วใน models/AuthService.php — กำหนดให้ `username = data.id` เสมอ
-- ทั้งตอนสร้างและตอนอัปเดต ทำให้ upsert เป็น idempotent จึงใส่ unique ได้อย่างปลอดภัย
--
-- ตรวจก่อนรันเสมอ (ต้องได้ 0 แถว):
--   SELECT `username`, COUNT(*) n FROM `user` GROUP BY `username` HAVING n > 1;
--
-- ถ้าเจอค่าซ้ำ ต้องรวมบัญชีด้วยมือก่อน — อย่ารันคำสั่งนี้ทับ

CREATE UNIQUE INDEX `uq_user_username` ON `user` (`username`);

-- ย้อนกลับ:  DROP INDEX `uq_user_username` ON `user`;
