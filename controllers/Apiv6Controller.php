<?php
namespace app\controllers;

use Yii;
use yii\filters\AccessControl;
use yii\filters\VerbFilter;
use yii\rest\Controller;
use yii\web\BadRequestHttpException;
use yii\web\ForbiddenHttpException;
use yii\web\Response;

/**
 * Proxy ไปยัง API กลางของกรม (v6 inspection)
 *
 * แก้ปัญหา Phase 0 SEC-7 — ระบบเดิม:
 *   1. ไม่มีการตรวจสิทธิ์เลย → ใครก็ใช้เซิร์ฟเวอร์นี้เป็น proxy ปกปิดตัวตนยิงไป api.dlt.go.th ได้
 *   2. ปิด CURLOPT_SSL_VERIFYPEER และ VERIFYHOST → เสี่ยงถูกดักกลางทาง
 *   3. ไม่ตรวจรูปแบบ $datalink ก่อนส่งต่อ
 *   4. URL และ Referer ถูก hardcode
 */
class Apiv6Controller extends Controller
{
    /** จำนวนคำขอสูงสุดต่อผู้ใช้ต่อนาที */
    const RATE_LIMIT_PER_MINUTE = 30;

    public function behaviors()
    {
        return array_merge(parent::behaviors(), [
            'access' => [
                'class' => AccessControl::className(),
                'rules' => [
                    [
                        'allow' => true,
                        'roles' => ['@'],
                    ],
                ],
                'denyCallback' => function () {
                    throw new ForbiddenHttpException('ต้องเข้าสู่ระบบก่อนใช้งาน');
                },
            ],
            'verbs' => [
                'class' => VerbFilter::className(),
                'actions' => [
                    'data-link' => ['GET', 'POST'],
                ],
            ],
        ]);
    }

    /**
     * สร้าง key รายวันตามอัลกอริทึมเดิมของ API ปลายทาง
     *
     * ⚠️ key นี้คำนวณจากวันที่ล้วน ๆ ใครอ่านโค้ดก็สร้างเองได้ ไม่ใช่การยืนยันตัวตนจริง
     *    คงไว้เพราะ API ปลายทางเป็นผู้กำหนด — ควรประสานทีมเจ้าของ API ให้เปลี่ยนเป็น
     *    shared secret ที่หมุนได้ (บันทึกไว้เป็นงานติดตาม)
     *
     * @return string
     */
    private function buildDailyKey()
    {
        $tz = new \DateTimeZone('Asia/Bangkok');
        $now = new \DateTime('now', $tz);

        $y = $now->format('Y');
        $m = (int) $now->format('m');
        $d = (int) $now->format('d');

        return 'In$' . $y . $now->format('d') . 'Pt' . ((($d * 3) + ($m * 5)) * 2) . 'i0n';
    }

    /**
     * จำกัดจำนวนคำขอต่อผู้ใช้ — กันการใช้ endpoint นี้ดูดข้อมูลจำนวนมาก
     *
     * @throws \yii\web\TooManyRequestsHttpException
     */
    private function enforceRateLimit()
    {
        $cache = Yii::$app->cache;
        $key = 'apiv6:' . Yii::$app->user->id;
        $count = (int) $cache->get($key);

        if ($count >= self::RATE_LIMIT_PER_MINUTE) {
            throw new \yii\web\TooManyRequestsHttpException('เรียกใช้บ่อยเกินไป กรุณารอสักครู่');
        }

        $cache->set($key, $count + 1, 60);
    }

    /**
     * GET /apiv6/data-link?datalink=...
     *
     * @param string $datalink
     * @return array
     * @throws BadRequestHttpException
     */
    public function actionDataLink($datalink)
    {
        Yii::$app->response->format = Response::FORMAT_JSON;

        $this->enforceRateLimit();

        // ยอมรับเฉพาะรูปแบบที่คาดหวัง — ไม่ส่งค่าอะไรก็ได้ต่อไปยัง API ปลายทาง
        if (!is_string($datalink) || !preg_match('/^[A-Za-z0-9_\-]{1,128}$/', $datalink)) {
            throw new BadRequestHttpException('รูปแบบ datalink ไม่ถูกต้อง');
        }

        require_once Yii::getAlias('@app') . '/config/env.php';

        $url = dlt_env('DLT_V6_API_URL', 'https://api.dlt.go.th/inspection/details.php');
        $referer = dlt_env('DLT_V6_API_REFERER', 'https://v6inspection.dlt.go.th');

        $payload = json_encode([
            'key' => $this->buildDailyKey(),
            'datalink' => $datalink,
        ]);

        $curl = curl_init($url);
        curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($curl, CURLOPT_POST, true);
        curl_setopt($curl, CURLOPT_POSTFIELDS, $payload);
        curl_setopt($curl, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($curl, CURLOPT_REFERER, $referer);
        // เปิดการตรวจใบรับรองกลับมา — ของเดิมปิดไว้ทั้งคู่ (Phase 0 SEC-7)
        curl_setopt($curl, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($curl, CURLOPT_SSL_VERIFYHOST, 2);
        curl_setopt($curl, CURLOPT_CONNECTTIMEOUT, 5);
        curl_setopt($curl, CURLOPT_TIMEOUT, 15);
        curl_setopt($curl, CURLOPT_FOLLOWLOCATION, false);

        $resp = curl_exec($curl);
        $httpCode = curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $curlError = curl_error($curl);
        curl_close($curl);

        if ($resp === false) {
            Yii::error('เรียก API v6 ไม่สำเร็จ: ' . $curlError, __METHOD__);
            Yii::$app->response->statusCode = 502;

            return ['error' => 'ไม่สามารถติดต่อระบบปลายทางได้'];
        }

        if ($httpCode < 200 || $httpCode >= 300) {
            Yii::warning('API v6 ตอบรหัส ' . $httpCode, __METHOD__);
            Yii::$app->response->statusCode = 502;

            return ['error' => 'ระบบปลายทางตอบกลับผิดปกติ'];
        }

        $data = json_decode($resp, true);

        if (!is_array($data) || !array_key_exists('datas', $data)) {
            Yii::warning('API v6 ตอบในรูปแบบที่ไม่คาดหมาย', __METHOD__);
            Yii::$app->response->statusCode = 502;

            return ['error' => 'รูปแบบข้อมูลจากระบบปลายทางไม่ถูกต้อง'];
        }

        // ระบบเดิมใช้ `?:` ซึ่งเปลี่ยน array ว่างให้กลายเป็น error
        // ที่นี่แยกกรณี "ไม่มีข้อมูล" ออกจาก "เกิดข้อผิดพลาด"
        return $data['datas'] === null ? [] : $data['datas'];
    }
}
