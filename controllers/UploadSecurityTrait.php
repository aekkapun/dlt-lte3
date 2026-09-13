<?php

namespace app\controllers;

use finfo;
use yii\web\BadRequestHttpException;
use yii\web\UploadedFile;

/**
 * การตรวจสอบไฟล์อัปโหลดที่ใช้ร่วมกันระหว่าง LocationController และ JobController
 *
 * แก้ปัญหา Phase 0 SEC-2 — ระบบเดิม:
 *   1. ไม่ตรวจนามสกุล/MIME/ขนาดเลย (`accept="image/*"` เป็น client-side เท่านั้น bypass ได้)
 *   2. นำ `ref` จาก POST ไปต่อ path ตรง ๆ → เขียนไฟล์ออกนอกโฟลเดอร์ที่ตั้งใจได้ (path traversal)
 *   3. บันทึกลง web/photo/ ซึ่งอยู่ใน document root → อัปโหลด .php แล้วเรียกได้ทันที
 *
 * (ข้อ 3 ปิดเพิ่มด้วย web/photo/.htaccess และจะหมดไปเมื่อย้าย storage ใน M-9)
 *
 * โค้ดชุดนี้เคยถูกคัดลอกซ้ำใน 2 controller (Phase 0 DUP-1) — รวมไว้ที่นี่ที่เดียว
 */
trait UploadSecurityTrait
{
    /** นามสกุลที่อนุญาต — ครอบคลุมไฟล์ที่มีอยู่จริงในระบบ (jpg/jpeg/jfif/png + heic จาก iPhone) */
    protected static $allowedUploadExtensions = [
        'jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp', 'heic', 'heif',
    ];

    /** MIME ที่ยอมรับ — ตรวจจากเนื้อไฟล์จริง ไม่เชื่อ header ที่ client ส่งมา */
    protected static $allowedUploadMimeTypes = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
    ];

    /** MIME ที่ getimagesize() อ่านไม่ได้ จึงข้ามขั้นตอนนั้นแต่ยังตรวจ MIME */
    protected static $mimeTypesWithoutGetImageSize = ['image/heic', 'image/heif'];

    /** ขนาดสูงสุดต่อไฟล์ */
    protected static $maxUploadBytes = 10485760; // 10 MB

    /**
     * ตรวจว่า ref ปลอดภัยต่อการนำไปต่อเป็นชื่อโฟลเดอร์
     *
     * ระบบเดิมรับค่านี้จาก POST แล้วต่อ path ทันที ทำให้ส่ง `../../` เขียนไฟล์นอกโฟลเดอร์ได้
     *
     * @param mixed $ref
     * @return string
     * @throws BadRequestHttpException
     */
    protected function sanitizeUploadRef($ref)
    {
        $ref = is_string($ref) ? trim($ref) : '';

        if (!preg_match('/^[A-Za-z0-9_-]{4,64}$/', $ref)) {
            throw new BadRequestHttpException('รหัสอ้างอิงไฟล์ไม่ถูกต้อง');
        }

        return $ref;
    }

    /**
     * ตรวจไฟล์อัปโหลดทั้งขนาด นามสกุล และเนื้อไฟล์จริง
     *
     * @param UploadedFile $file
     * @return string นามสกุลที่ผ่าน whitelist แล้ว (ใช้ตั้งชื่อไฟล์ปลายทาง)
     * @throws BadRequestHttpException
     */
    protected function assertUploadIsImage(UploadedFile $file)
    {
        if ($file->error !== UPLOAD_ERR_OK) {
            throw new BadRequestHttpException('อัปโหลดไฟล์ไม่สำเร็จ (รหัส ' . $file->error . ')');
        }

        if ($file->size <= 0 || $file->size > static::$maxUploadBytes) {
            throw new BadRequestHttpException(
                'ขนาดไฟล์ต้องไม่เกิน ' . round(static::$maxUploadBytes / 1048576) . ' MB'
            );
        }

        $extension = strtolower((string) $file->extension);

        if (!in_array($extension, static::$allowedUploadExtensions, true)) {
            throw new BadRequestHttpException(
                'อนุญาตเฉพาะไฟล์ภาพ: ' . implode(', ', static::$allowedUploadExtensions)
            );
        }

        if (!is_uploaded_file($file->tempName) && !is_readable($file->tempName)) {
            throw new BadRequestHttpException('ไม่สามารถอ่านไฟล์ที่อัปโหลดได้');
        }

        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file->tempName);

        if (!in_array($mime, static::$allowedUploadMimeTypes, true)) {
            throw new BadRequestHttpException('เนื้อหาของไฟล์ไม่ใช่ภาพที่รองรับ');
        }

        // ตรวจซ้ำด้วย getimagesize บน path ในเครื่อง
        // (ระบบเดิมเรียกผ่าน URL ซึ่งต้องเปิด allow_url_fopen และช้ามาก)
        if (!in_array($mime, static::$mimeTypesWithoutGetImageSize, true)) {
            if (@getimagesize($file->tempName) === false) {
                throw new BadRequestHttpException('ไฟล์ภาพเสียหายหรือไม่ใช่ภาพจริง');
            }
        }

        return $extension;
    }

    /**
     * ตั้งชื่อไฟล์ปลายทางจากค่าที่ระบบสร้างเองทั้งหมด
     * ไม่นำชื่อไฟล์ของผู้ใช้มาประกอบเป็น path (ระบบเดิมใช้ md5(baseName.time()) ซึ่งเดาได้)
     *
     * @param string $extension นามสกุลที่ผ่าน whitelist แล้ว
     * @return string
     */
    protected function generateUploadFileName($extension)
    {
        return bin2hex(\Yii::$app->security->generateRandomKey(16)) . '.' . $extension;
    }

    /**
     * ตรวจว่าไฟล์เป็นภาพ โดยอ่านจาก path ในเครื่อง
     *
     * @param string $absolutePath
     * @return bool
     */
    protected function isLocalImage($absolutePath)
    {
        return is_readable($absolutePath) && @getimagesize($absolutePath) !== false;
    }
}
