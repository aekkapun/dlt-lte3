-- Index ที่จำเป็นสำหรับ query ของระบบใหม่
--
-- ตรวจฐานข้อมูลจริงแล้วพบว่าตารางหลักแทบไม่มี index เลยนอกจาก PRIMARY KEY:
--
--   config                PRIMARY(id)
--   inspection_location   PRIMARY(id)
--   tabt_location         PRIMARY(ID)          ← ไม่มี index บน LOC_CODE ที่ใช้ JOIN
--   uploads               PRIMARY(upload_id), ref
--   vehicle_inspection    PRIMARY(id)
--   user                  PRIMARY(id)          ← ไม่มี unique บน username
--
-- ผลคือทุก JOIN และทุกการกรองต้อง full table scan
-- (tabt_location 9,345 แถว · inspection_location 5,598 แถว · vehicle_inspection 4,280 แถว)
--
-- รัน:  mysql -u <user> -p vehicle_inspection_map < 2026_08_16_indexes.sql
--
-- MySQL 8.4 ไม่รองรับ CREATE INDEX IF NOT EXISTS จึงต้องตรวจก่อนว่ามี index อยู่แล้วหรือไม่:
--   SHOW INDEX FROM `tabt_location`;

-- ── tabt_location ────────────────────────────────────────────────────────────
-- ใช้ JOIN กับ inspection_location.loc_code และใช้ค้นหาพื้นที่ (M-3)
CREATE INDEX `idx_tabt_loc_code`     ON `tabt_location` (`LOC_CODE`);
-- ใช้จำกัดขอบเขตตามสำนักงานของเจ้าหน้าที่ (M-11)
CREATE INDEX `idx_tabt_resp_office`  ON `tabt_location` (`RESP_OFF_LOC_CODE`, `LOC_CODE`);

-- ── inspection_location ──────────────────────────────────────────────────────
CREATE INDEX `idx_il_loc_code`   ON `inspection_location` (`loc_code`);
CREATE INDEX `idx_il_ref`        ON `inspection_location` (`ref`);
CREATE INDEX `idx_il_type_check` ON `inspection_location` (`type_check`);
CREATE INDEX `idx_il_opentime`   ON `inspection_location` (`opentime`);

-- ── vehicle_inspection ───────────────────────────────────────────────────────
-- ใช้กรองจุดบนแผนที่สาธารณะ (M-4) และสถิติหน้าแดชบอร์ด (M-8)
CREATE INDEX `idx_vi_province`   ON `vehicle_inspection` (`province`);
CREATE INDEX `idx_vi_type_check` ON `vehicle_inspection` (`type_check`);
CREATE INDEX `idx_vi_coords`     ON `vehicle_inspection` (`lat`, `lng`);

-- ── user ─────────────────────────────────────────────────────────────────────
-- ใช้กรองในหน้าจัดการผู้ใช้ (M-11)
CREATE INDEX `idx_user_office` ON `user` (`offLocCode`);
CREATE INDEX `idx_user_role`   ON `user` (`role`, `status`);

-- ⚠️ **ยังไม่สร้าง unique index บน `user.username`** โดยเจตนา
--
--    `AuthService::upsertFromSso()` ค้นผู้ใช้ด้วย `username = data.id` แต่ตอนสร้างใหม่
--    เขียน `username` เป็นค่าที่ผู้ใช้พิมพ์ (ความไม่สอดคล้องในคำถามข้อ 11.2)
--    ถ้าใส่ unique ตอนนี้ การ login ของผู้ใช้บางรายอาจล้มเหลวทันทีเมื่อเกิดค่าซ้ำ
--
--    ตรวจก่อนว่ามีค่าซ้ำอยู่แล้วหรือไม่:
--      SELECT `username`, COUNT(*) n FROM `user` GROUP BY `username` HAVING n > 1;
--
--    ถ้าไม่มีค่าซ้ำ และได้ข้อสรุปข้อ 11.2 แล้ว จึงค่อยเพิ่ม:
--      CREATE UNIQUE INDEX `uq_user_username` ON `user` (`username`);

-- ── ตรวจผลหลังรัน ────────────────────────────────────────────────────────────
--   SELECT TABLE_NAME, INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) cols
--   FROM information_schema.STATISTICS
--   WHERE TABLE_SCHEMA = 'vehicle_inspection_map'
--   GROUP BY TABLE_NAME, INDEX_NAME ORDER BY TABLE_NAME, INDEX_NAME;
