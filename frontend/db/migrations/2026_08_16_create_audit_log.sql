-- Audit trail สำหรับ PDPA compliance (กฎข้อ 9)
-- ระบบ Yii2 เดิมไม่มีตารางนี้ — สร้างใหม่พร้อมกับ M-1/M-2
--
-- รัน:  mysql -u <user> -p vehicle_inspection_map < 2026_08_16_create_audit_log.sql

CREATE TABLE IF NOT EXISTS `audit_log` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT NOT NULL COMMENT 'user.id ผู้กระทำ',
  `username`    VARCHAR(255) NOT NULL COMMENT 'เก็บซ้ำไว้เผื่อ user ถูกลบภายหลัง',
  `action`      VARCHAR(32) NOT NULL COMMENT 'create | update | delete | bulk_delete',
  `resource`    VARCHAR(64) NOT NULL COMMENT 'ชื่อตารางที่ถูกกระทำ',
  `resource_id` VARCHAR(255) DEFAULT NULL COMMENT 'PK ที่ถูกกระทำ (bulk = คั่นด้วยจุลภาค)',
  `before_data` JSON DEFAULT NULL COMMENT 'ค่าก่อนแก้ไข',
  `after_data`  JSON DEFAULT NULL COMMENT 'ค่าหลังแก้ไข',
  `ip_address`  VARCHAR(45) NOT NULL COMMENT 'รองรับ IPv6',
  `user_agent`  VARCHAR(255) NOT NULL DEFAULT '',
  `created_at`  DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_user`     (`user_id`, `created_at`),
  KEY `idx_audit_resource` (`resource`, `resource_id`, `created_at`),
  KEY `idx_audit_created`  (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
