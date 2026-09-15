-- ลิงก์ให้ ตรอ. อัปโหลดรูปเอง — เจ้าหน้าที่เป็นผู้สร้าง เปิด และปิดลิงก์
--
-- ไม่เก็บลิงก์เต็มในฐานข้อมูล: ลิงก์ = id.nonce.HMAC(NUXT_AUTH_SECRET) คำนวณใหม่ได้ทุกครั้ง
-- สร้างลิงก์ใหม่ = เปลี่ยน nonce → ลิงก์เดิมใช้ไม่ได้ทันที
-- รันซ้ำได้ (IF NOT EXISTS) · ใช้ได้กับ MySQL 5.7.8+ และ 8.x

CREATE TABLE IF NOT EXISTS `location_upload_link` (
  `id`             INT          NOT NULL AUTO_INCREMENT,
  `location_id`    INT          NOT NULL COMMENT 'inspection_location.id — หนึ่งลิงก์ต่อหนึ่ง ตรอ.',
  `nonce`          CHAR(22)     NOT NULL COMMENT 'สุ่มใหม่ทุกครั้งที่สร้างลิงก์ใหม่',
  `enabled`        TINYINT(1)   NOT NULL DEFAULT 1,
  `expires_at`     DATETIME     NOT NULL,
  `max_uploads`    INT          NOT NULL DEFAULT 30 COMMENT 'จำนวนรูปสูงสุดต่อการสร้างลิงก์หนึ่งครั้ง',
  `upload_count`   INT          NOT NULL DEFAULT 0,
  `last_upload_at` DATETIME     NULL,
  `created_by`     INT          NOT NULL COMMENT 'user.id ผู้สร้างลิงก์',
  `updated_by`     INT          NOT NULL COMMENT 'user.id ผู้แก้ไขล่าสุด',
  `created_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_upload_link_location` (`location_id`),
  CONSTRAINT `fk_upload_link_location` FOREIGN KEY (`location_id`)
    REFERENCES `inspection_location` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- รูปที่ ตรอ. อัปโหลดผ่านลิงก์ — ใช้จำกัดให้ลบได้เฉพาะรูปของตัวเอง
CREATE TABLE IF NOT EXISTS `location_upload_link_file` (
  `upload_id`  INT      NOT NULL,
  `link_id`    INT      NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`upload_id`),
  KEY `idx_upload_link_file_link` (`link_id`, `created_at`),
  CONSTRAINT `fk_upload_link_file_upload` FOREIGN KEY (`upload_id`)
    REFERENCES `uploads` (`upload_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_upload_link_file_link` FOREIGN KEY (`link_id`)
    REFERENCES `location_upload_link` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
