<?php

namespace app\modules\api;

/**
 * โมดูล REST API สำหรับ Phase 1 ของแผน migration ไป Nuxt 4
 *
 * หน้าที่: expose business logic เดิมของ Yii2 ออกมาเป็น JSON ให้ Nuxt เรียกใช้
 * ข้อกำหนด: **ห้ามเขียน business logic ใหม่ในโมดูลนี้** — reuse Model/Service เดิมเท่านั้น
 *
 * ลงทะเบียนใน config/web.php:
 *   'modules' => ['api' => ['class' => 'app\modules\api\Module']]
 *
 * เส้นทาง: /index.php?r=api/v1/auth/login (หรือ /api/v1/auth/login เมื่อเปิด prettyUrl)
 */
class Module extends \yii\base\Module
{
    /**
     * @var string ให้ controller อยู่ใน namespace ย่อย v1 เพื่อรองรับการทำเวอร์ชันในอนาคต
     */
    public $controllerNamespace = 'app\modules\api\controllers';

    public function init()
    {
        parent::init();

        // API ตอบ JSON เสมอ ไม่ต้องใช้ layout
        $this->layout = false;
    }
}
