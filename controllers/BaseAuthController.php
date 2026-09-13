<?php

namespace app\controllers;

use Yii;
use yii\filters\AccessControl;
use yii\web\Controller;
use yii\web\ForbiddenHttpException;

/**
 * Controller ฐานที่บังคับตรวจสิทธิ์ก่อนเข้าถึงทุก action
 *
 * แก้ปัญหา Phase 0 SEC-1: ระบบเดิมไม่มี AccessControl บน CRUD controller ใดเลย
 * ผู้ใช้ที่ไม่ได้เข้าสู่ระบบสามารถสร้าง/ลบผู้ใช้ และแก้ URL ของ auth API
 * (`config.A002`) เพื่อยึดระบบยืนยันตัวตนทั้งหมดได้
 *
 * วิธีใช้ใน controller ลูก:
 *
 *   class FooController extends BaseAuthController
 *   {
 *       protected static $minRole       = 10;                          // สิทธิ์ขั้นต่ำในการอ่าน
 *       protected static $writeMinRole  = 99;                          // สิทธิ์ขั้นต่ำในการแก้ไข
 *       protected static $writeActions  = ['create', 'update', 'delete'];
 *       protected static $publicActions = ['index'];                   // ไม่ต้องเข้าสู่ระบบ
 *
 *       public function behaviors()
 *       {
 *           return array_merge(parent::behaviors(), [
 *               'verbs' => [ ... ],
 *           ]);
 *       }
 *   }
 *
 * ⚠️ ระดับสิทธิ์ใช้คอลัมน์ `user.role` ซึ่งเป็นสิ่งที่ระบบเดิมใช้จริง (10 = เจ้าหน้าที่, 99 = ผู้ดูแลระบบ)
 *    ตาราง auth_item ของ RBAC มีอยู่แต่ไม่มีโค้ดใดเรียกใช้ (ดู Phase 0 §5)
 *    เมื่อ RBAC ชุดใหม่ได้รับอนุมัติแล้ว แก้ที่คลาสนี้คลาสเดียว
 */
abstract class BaseAuthController extends Controller
{
    /** ระดับสิทธิ์ขั้นต่ำสำหรับ action ทั่วไป */
    protected static $minRole = 10;

    /** ระดับสิทธิ์ขั้นต่ำสำหรับ action ที่แก้ไขข้อมูล */
    protected static $writeMinRole = 99;

    /** รายชื่อ action ที่ถือว่าแก้ไขข้อมูล */
    protected static $writeActions = ['create', 'update', 'delete', 'bulkdelete'];

    /** action ที่เข้าถึงได้โดยไม่ต้องเข้าสู่ระบบ */
    protected static $publicActions = [];

    /**
     * ตรวจว่าผู้ใช้ปัจจุบันมีสิทธิ์ถึงระดับที่กำหนดหรือไม่
     *
     * @param int $minRole
     * @return bool
     */
    protected static function userHasRole($minRole)
    {
        $identity = Yii::$app->user->identity;

        return $identity !== null && (int) $identity->role >= (int) $minRole;
    }

    public function behaviors()
    {
        return array_merge(parent::behaviors(), [
            'access' => [
                'class' => AccessControl::className(),
                'except' => static::$publicActions,
                'rules' => [
                    // 1) action ที่แก้ไขข้อมูล ต้องมีสิทธิ์ระดับเขียน
                    [
                        'allow' => true,
                        'actions' => static::$writeActions,
                        'roles' => ['@'],
                        'matchCallback' => function () {
                            return static::userHasRole(static::$writeMinRole);
                        },
                    ],
                    // 2) action ที่เหลือ ต้องมีสิทธิ์ระดับอ่าน
                    [
                        'allow' => true,
                        'roles' => ['@'],
                        'matchCallback' => function () {
                            return static::userHasRole(static::$minRole);
                        },
                    ],
                ],
                'denyCallback' => function () {
                    if (Yii::$app->user->isGuest) {
                        return Yii::$app->response->redirect(['/site/login']);
                    }

                    throw new ForbiddenHttpException('คุณไม่มีสิทธิ์ดำเนินการนี้');
                },
            ],
        ]);
    }
}
