-- MFA (TOTP / Google Authenticator) ของผู้ใช้ — ปัจจัยที่สองหลังยืนยันรหัสผ่านกับ Auth MDM Gateway
--
-- - secret_enc     : TOTP secret เข้ารหัส AES-256-GCM ด้วย NUXT_MFA_SECRET_KEY (ห้ามเก็บ plaintext)
-- - enabled        : 0 = เริ่มตั้งค่าแล้วแต่ยังไม่ยืนยันรหัสแรก · 1 = ใช้งานแล้ว
-- - backup_codes   : JSON array ของ bcrypt hash — แต่ละรหัสใช้ได้ครั้งเดียว
-- - last_used_step : ช่วงเวลา TOTP (30 วินาที) ที่ใช้ล่าสุด — กันการใช้รหัสเดิมซ้ำ (replay)
--
-- รัน: mysql -u <user> -p vehicle_inspection_map < db/migrations/2026_09_13_create_user_mfa.sql

CREATE TABLE IF NOT EXISTS `user_mfa` (
  `user_id`        INT          NOT NULL,
  `secret_enc`     VARCHAR(255) NOT NULL,
  `enabled`        TINYINT(1)   NOT NULL DEFAULT 0,
  `backup_codes`   JSON         NULL,
  `last_used_step` BIGINT       NULL,
  `enabled_at`     DATETIME     NULL,
  `created_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_mfa_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
