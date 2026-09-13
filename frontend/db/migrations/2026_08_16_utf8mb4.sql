-- P-6 — เปลี่ยน charset จาก utf8 (3 ไบต์) เป็น utf8mb4 (4 ไบต์)
--
-- ทำไมต้องทำ: `utf8` ของ MySQL เก็บได้สูงสุด 3 ไบต์ต่ออักขระ
--   - ภาษาไทยใน BMP ใช้ 3 ไบต์ → เก็บได้ปกติ
--   - อักขระนอก BMP (emoji, อักษรโบราณ) ใช้ 4 ไบต์ → ถูกตัดทิ้งหรือทำให้ INSERT ล้มเหลว
--   - การเรียงลำดับและการเทียบข้อความบาง collation ให้ผลไม่ตรงกับ utf8mb4
--
-- ⚠️ ก่อนรัน:
--   1. สำรองฐานข้อมูลก่อนเสมอ
--        mysqldump --default-character-set=utf8mb4 --single-transaction \
--                  -u <user> -p vehicle_inspection_map > backup_before_utf8mb4.sql
--   2. ตรวจว่า MySQL เป็นเวอร์ชัน 5.7.7 ขึ้นไป (รองรับ index ยาว 3072 ไบต์)
--        SELECT VERSION();
--   3. รันนอกเวลาราชการ — ALTER TABLE ล็อกตารางระหว่างทำงาน
--   4. หลังรันเสร็จ เปลี่ยน DB_CHARSET=utf8mb4 ใน .env ของ Yii2
--      (ฝั่ง Nuxt ตั้ง utf8mb4 ไว้แล้วใน server/utils/db.ts)

-- ── ขั้นที่ 1: ตรวจสภาพก่อนแปลง ────────────────────────────────────────────
-- ดู charset ปัจจุบันของทุกตาราง
--   SELECT TABLE_NAME, TABLE_COLLATION
--   FROM information_schema.TABLES
--   WHERE TABLE_SCHEMA = 'vehicle_inspection_map';
--
-- หาคอลัมน์ที่ index ยาวเกิน 191 ตัวอักษร (utf8mb4 ใช้ 4 ไบต์ → 767/4 = 191)
-- ถ้าเจอ ต้องย่อความยาว index ก่อน มิฉะนั้น ALTER จะล้มเหลว
--   SELECT s.TABLE_NAME, s.INDEX_NAME, s.COLUMN_NAME, c.CHARACTER_MAXIMUM_LENGTH
--   FROM information_schema.STATISTICS s
--   JOIN information_schema.COLUMNS c
--     ON c.TABLE_SCHEMA = s.TABLE_SCHEMA
--    AND c.TABLE_NAME   = s.TABLE_NAME
--    AND c.COLUMN_NAME  = s.COLUMN_NAME
--   WHERE s.TABLE_SCHEMA = 'vehicle_inspection_map'
--     AND c.CHARACTER_MAXIMUM_LENGTH > 191;

-- ── ผลการตรวจก่อนรันจริง (16 ส.ค. 2569) ─────────────────────────────────────
--   MySQL 8.4.3 · ทุกตารางเป็น InnoDB ROW_FORMAT = Dynamic
--   → เพดาน index prefix = 3072 ไบต์ ไม่ใช่ 767 ไบต์แบบ COMPACT
--   คอลัมน์ที่ยาวกว่า 191 ตัวอักษรและมี index:
--     vehicle_inspection.type_check varchar(250) → 250 × 4 = 1,000 ไบต์  ✅ ผ่าน
--     audit_log.resource_id        varchar(255) → เป็น utf8mb4 อยู่แล้ว ✅
--   จึงแปลงได้โดยไม่ต้องย่อคอลัมน์ใด

-- ── ขั้นที่ 2: เปลี่ยน default ของ schema ───────────────────────────────────
ALTER DATABASE `vehicle_inspection_map`
  CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

-- index บนข้อความอิสระยาว 250 ตัวอักษรกินพื้นที่มากโดยไม่จำเป็น
-- ย่อเป็น prefix 191 ตัวอักษร ซึ่งยังใช้กับเงื่อนไข `type_check = ?` ได้ตามปกติ
DROP INDEX `idx_vi_type_check` ON `vehicle_inspection`;

-- ── ขั้นที่ 3: แปลงตารางทีละตาราง ──────────────────────────────────────────
-- CONVERT TO แปลงทั้งตารางรวมทุกคอลัมน์ข้อความ
-- เรียงจากตารางเล็กไปใหญ่ เพื่อให้เห็นปัญหาเร็วโดยกระทบน้อย

ALTER TABLE `type_check`          CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `open_time`           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `config`              CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `uploads`             CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `user`                CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `inspection_location` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `vehicle_inspection`  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `tabt_location`       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- สำเนาที่ทำด้วยมือ ไม่มีโค้ดใดอ้างถึง แต่ต้องแปลงด้วยเพื่อไม่ให้เกิด
-- "Illegal mix of collations" ถ้าวันหนึ่งมีใคร JOIN กับตารางหลัก
ALTER TABLE `vehicle_inspection_bak` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- สร้าง index ของ type_check คืนแบบ prefix
CREATE INDEX `idx_vi_type_check` ON `vehicle_inspection` (`type_check`(191));

-- ตารางของโมดูล Helpdesk — รันเฉพาะกรณีที่ยังใช้งานอยู่ (คำถามข้อ 11.1)
-- ALTER TABLE `job_request` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `system_list` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `line_token`  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `manual`      CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ตาราง RBAC ของ mdm/admin (ถ้ามี)
-- ALTER TABLE `auth_item`       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `auth_item_child` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `auth_assignment` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- ALTER TABLE `auth_rule`       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── ขั้นที่ 4: ตรวจสอบผลลัพธ์ภาษาไทย ────────────────────────────────────────
-- ต้องอ่านได้ปกติทั้ง พยัญชนะ สระบน สระล่าง และวรรณยุกต์
--   SET NAMES utf8mb4;
--   SELECT `id`, `desc`, CHAR_LENGTH(`desc`) AS chars, LENGTH(`desc`) AS bytes
--   FROM `type_check` ORDER BY `id`;
--
--   SELECT `name`, `addr` FROM `inspection_location`
--   WHERE `name` REGEXP '[ก-ฮ]' LIMIT 20;
--
-- ตรวจว่าไม่มีอักขระเสียหาย (ควรได้ 0 แถว)
--   SELECT COUNT(*) FROM `inspection_location` WHERE `name` LIKE '%?%';
--   SELECT COUNT(*) FROM `vehicle_inspection`  WHERE `name` LIKE '%?%';
