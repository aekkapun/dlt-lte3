<?php

require_once __DIR__ . '/env.php';

/**
 * การเชื่อมต่อฐานข้อมูล
 *
 * ⚠️ ห้ามใส่รหัสผ่านในไฟล์นี้ — ตั้งค่าผ่าน environment variable หรือไฟล์ .env
 *    (Phase 0 SEC-3: ไฟล์นี้เคยมี ชื่อผู้ใช้และรหัสผ่านฐานข้อมูล อยู่ในประวัติ Git
 *     ต้องหมุนรหัสผ่านและใช้ MySQL user เฉพาะแอปที่มีสิทธิ์เท่าที่จำเป็น)
 */
return [
    'class' => 'yii\db\Connection',
    'dsn' => 'mysql:host=' . dlt_env('DB_HOST', 'localhost')
        . ';port=' . dlt_env('DB_PORT', '3306')
        . ';dbname=' . dlt_env('DB_NAME', 'vehicle_inspection_map'),
    'username' => dlt_env('DB_USER', 'root'),
    'password' => dlt_env('DB_PASS', ''),
    // ฐานข้อมูลถูกแปลงเป็น utf8mb4_unicode_ci แล้ว (migration 2026_08_16_utf8mb4.sql)
    'charset' => dlt_env('DB_CHARSET', 'utf8mb4'),
];
