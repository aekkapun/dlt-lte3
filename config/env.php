<?php
/**
 * ตัวโหลด environment variable ขนาดเล็ก — ไม่ต้องเพิ่ม composer dependency
 *
 * ลำดับความสำคัญ:
 *   1. environment variable จริงของระบบ (ตั้งผ่าน Apache SetEnv / Nginx fastcgi_param / systemd)
 *   2. ไฟล์ `.env` ที่ราก project (สำหรับเครื่อง developer)
 *   3. ค่า default ที่ส่งเข้ามา
 *
 * ไฟล์ `.env` ถูกกันไว้ใน .gitignore แล้ว — ห้าม commit เด็ดขาด (Phase 0 SEC-3)
 */

if (!function_exists('dlt_load_env_file')) {
    /**
     * อ่านไฟล์ .env เข้าสู่ตัวแปรสภาพแวดล้อมของ process
     *
     * @param string $path
     * @return void
     */
    function dlt_load_env_file($path)
    {
        static $loaded = [];

        if (isset($loaded[$path]) || !is_readable($path)) {
            return;
        }

        $loaded[$path] = true;

        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);

        if ($lines === false) {
            return;
        }

        foreach ($lines as $line) {
            $line = trim($line);

            if ($line === '' || strpos($line, '#') === 0) {
                continue;
            }

            $pos = strpos($line, '=');

            if ($pos === false) {
                continue;
            }

            $name = trim(substr($line, 0, $pos));
            $value = trim(substr($line, $pos + 1));

            // ตัดเครื่องหมายคำพูดครอบค่าออก
            $length = strlen($value);
            if ($length >= 2) {
                $first = $value[0];
                $last = $value[$length - 1];
                if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                    $value = substr($value, 1, -1);
                }
            }

            // ไม่เขียนทับ environment variable จริงของระบบ
            if (getenv($name) === false) {
                putenv($name . '=' . $value);
            }
        }
    }
}

if (!function_exists('dlt_env')) {
    /**
     * อ่านค่า config จาก environment
     *
     * @param string $name
     * @param mixed $default ส่ง null เพื่อบังคับว่าต้องมีค่า มิฉะนั้นโยน exception
     * @return mixed
     * @throws \RuntimeException เมื่อไม่พบค่าและไม่มี default
     */
    function dlt_env($name, $default = null)
    {
        dlt_load_env_file(dirname(__DIR__) . '/.env');

        $value = getenv($name);

        if ($value === false || $value === '') {
            if ($default === null) {
                throw new \RuntimeException(
                    'ไม่พบการตั้งค่า environment variable ที่จำเป็น: ' . $name
                    . ' — ดูตัวอย่างที่ .env.example'
                );
            }

            return $default;
        }

        return $value;
    }
}
