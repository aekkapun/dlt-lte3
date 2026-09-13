<?php

namespace app\models;

use Yii;
use yii\base\Exception;
use yii\helpers\Json;
use yii\httpclient\Client;

/**
 * บริการยืนยันตัวตน — ย้ายมาจาก SiteController::actionLogin() แบบคงตรรกะเดิมทุกบรรทัด
 *
 * เหตุผลที่แยกออกมา: Phase 1 ของแผน migration กำหนดว่า REST API ที่ Nuxt เรียกใช้
 * ต้อง reuse business logic เดิม ห้ามเขียนใหม่ การมีตรรกะ login อยู่ในตัว controller
 * ทำให้ทั้งหน้าเว็บเดิมและ API ใหม่ใช้โค้ดชุดเดียวกันไม่ได้ จึงต้องดึงออกมาเป็น service
 *
 * ⚠️ พฤติกรรมที่คงไว้ตามของเดิมโดยตั้งใจ (มีปัญหาด้านความปลอดภัย ดู Phase 0 หัวข้อ SEC-8)
 *    การแก้ต้องทำเป็นงานแยกที่มีการทดสอบกับ SSO จริง ไม่ใช่แก้ระหว่าง migration:
 *      1. re-hash รหัสผ่านที่ผู้ใช้กรอกเก็บลง password_hash ทุกครั้งที่ login
 *      2. เขียน accessToken ของ SSO ลงคอลัมน์ password_reset_token
 *      3. บังคับ status = 10 ทุกครั้ง (บัญชีที่ถูกระงับถูกเปิดคืนอัตโนมัติ)
 *      4. ไม่ตรวจค่าที่คืนจาก $user->save()
 */
class AuthService
{
    /** รหัส config: เปิด/ปิดการใช้ SSO ('N' = ใช้รหัสผ่านในเครื่อง) */
    const CONFIG_SSO_ENABLED = 'A001';

    /** รหัส config: URL ของ SSO API */
    const CONFIG_SSO_URL = 'A002';

    /**
     * ยืนยันตัวตนและคืน User ที่พร้อมใช้งาน
     *
     * @param string $username
     * @param string $password
     * @return User|null คืน null เมื่อยืนยันตัวตนไม่ผ่าน
     * @throws Exception เมื่อไม่ได้ตั้งค่า config หรือติดต่อ SSO ไม่ได้
     */
    public static function authenticate($username, $password)
    {
        $onServiceConfig = Config::findOne(['code' => self::CONFIG_SSO_ENABLED]);

        if ($onServiceConfig === null) {
            throw new Exception('ไม่พบการตั้งค่าระบบยืนยันตัวตน (config ' . self::CONFIG_SSO_ENABLED . ')');
        }

        // ระบบเดิม: ตรวจเฉพาะค่า 'N' เท่านั้นที่ใช้รหัสผ่านในเครื่อง ค่าอื่นทั้งหมดใช้ SSO
        if ($onServiceConfig->value === 'N') {
            return self::authenticateLocal($username, $password);
        }

        $urlConfig = Config::findOne(['code' => self::CONFIG_SSO_URL]);

        if ($urlConfig === null || $urlConfig->value === '') {
            throw new Exception('ไม่พบ URL ของระบบยืนยันตัวตน (config ' . self::CONFIG_SSO_URL . ')');
        }

        return self::authenticateSso($urlConfig->value, $username, $password);
    }

    /**
     * ตรวจรหัสผ่านจาก password_hash ในเครื่อง — ตรรกะเดียวกับ LoginForm::validatePassword()
     *
     * @return User|null
     */
    private static function authenticateLocal($username, $password)
    {
        $user = User::findByUsername($username);

        if ($user === null || !$user->validatePassword($password)) {
            return null;
        }

        return $user;
    }

    /**
     * ยืนยันตัวตนผ่าน SSO API ของ DLT แล้ว upsert ข้อมูลผู้ใช้ลงตาราง user
     *
     * @return User|null
     * @throws Exception
     */
    private static function authenticateSso($url, $username, $password)
    {
        $client = new Client();

        try {
            $response = $client->createRequest()
                ->setMethod('post')
                ->setHeaders(['content-type' => 'application/json'])
                ->setUrl($url)
                ->setData([
                    'username' => $username,
                    'password' => $password,
                ])
                ->setOptions([
                    'timeout' => 15,
                ])
                ->send();
        } catch (\Exception $e) {
            Yii::error('SSO request failed: ' . $e->getMessage(), __METHOD__);
            throw new Exception('ไม่สามารถติดต่อระบบยืนยันตัวตนได้');
        }

        $raw = Json::decode($response->content);

        if (!isset($raw['status']) || $raw['status'] != 1) {
            return null;
        }

        if (!isset($raw['data']) || !is_array($raw['data'])) {
            Yii::error('SSO response missing data payload', __METHOD__);
            throw new Exception('ระบบยืนยันตัวตนตอบกลับในรูปแบบที่ไม่ถูกต้อง');
        }

        $idNo = isset($raw['data']['id']) ? $raw['data']['id'] : null;

        if ($idNo === null || $idNo === '') {
            Yii::error('SSO response missing data.id', __METHOD__);
            throw new Exception('ระบบยืนยันตัวตนไม่ได้ส่งเลขประจำตัวกลับมา');
        }

        self::upsertFromSso($raw['data'], $password);

        // ค้นผู้ใช้ด้วย "เลขประจำตัวจาก SSO" ซึ่งเป็นค่าเดียวกับที่ใช้เป็น username
        // (ดูเหตุผลของการทำให้ค่าทั้งสองตรงกันในหมายเหตุของ upsertFromSso)
        return self::authenticateLocal($idNo, $password);
    }

    /**
     * สร้างหรืออัปเดตผู้ใช้จากข้อมูลที่ SSO ส่งกลับมา
     *
     * ═══ คำตอบข้อ 11.2 ═══
     *
     * ระบบเดิมมีความไม่สอดคล้องกันเอง:
     *   - ค้นผู้ใช้ด้วย `['username' => $data['id']]`
     *   - แต่ตอน **สร้างใหม่** เขียน `username` = ค่าที่ผู้ใช้พิมพ์
     *   - และตอน **อัปเดต** เขียนทับด้วย `$data['username']`
     * ถ้าสามค่านี้ไม่ตรงกัน การค้นครั้งต่อไปจะไม่เจอ แล้ว **สร้างบัญชีซ้ำทุกครั้งที่ login**
     *
     * ตรวจข้อมูลจริงในตาราง `user` แล้วพบว่า:
     *   - ผู้ใช้ทุกคนมี `username` = `id_no` = เลขประจำตัวประชาชน 13 หลัก
     *   - ไม่มี username ซ้ำ
     * แปลว่า SSO ส่ง `id` และ `username` เป็นค่าเดียวกัน (เลขประจำตัวประชาชน)
     * และผู้ใช้ก็พิมพ์เลขเดียวกันนี้เป็นชื่อผู้ใช้
     *
     * จึงกำหนดให้ **`username` = `$data['id']` เสมอ ทั้งตอนสร้างและตอนอัปเดต**
     * ผลกับข้อมูลที่มีอยู่: ไม่เปลี่ยนแปลง (ค่าตรงกันอยู่แล้ว)
     * ผลที่ได้เพิ่ม: กระบวนการ upsert เป็น idempotent ไม่มีทางสร้างบัญชีซ้ำอีก
     * และปลอดภัยพอที่จะเพิ่ม UNIQUE index บน `user.username` ได้แล้ว
     *
     * @return User|null
     */
    private static function upsertFromSso(array $data, $password)
    {
        $idNo = $data['id'];

        $user = User::find()->where(['username' => $idNo])->one();

        if ($user === null) {
            $user = new User();
        }

        // ค่าเดียวที่ใช้ระบุตัวตน — ต้องตรงกับเงื่อนไขค้นหาด้านบนเสมอ
        $user->username = $idNo;

        $user->password_hash        = Yii::$app->security->generatePasswordHash($password);
        $user->auth_key             = Yii::$app->security->generateRandomString();
        $user->id_no                = $idNo;
        $user->password_reset_token = isset($data['accessToken']) ? $data['accessToken'] : null;
        $user->title                = isset($data['title']) ? $data['title'] : null;
        $user->name                 = isset($data['name']) ? $data['name'] : null;
        $user->surname              = isset($data['surname']) ? $data['surname'] : null;
        $user->positionDesc         = isset($data['positionDesc']) ? $data['positionDesc'] : null;
        $user->offLocDesc           = isset($data['offLocDesc']) ? $data['offLocDesc'] : null;
        $user->orgFullNameDes       = isset($data['orgFullNameDes']) ? $data['orgFullNameDes'] : null;
        $user->offLocCode           = isset($data['offLocCode']) ? $data['offLocCode'] : null;
        $user->status               = User::STATUS_ACTIVE;

        if (!$user->save()) {
            // ระบบเดิมไม่ตรวจค่านี้เลยทำให้ login ล้มเหลวแบบเงียบ
            // ที่นี่ยังคงคืนค่าให้ผู้เรียกตัดสินใจเหมือนเดิม แต่บันทึก log ไว้เพื่อสืบสวนได้
            Yii::error(
                'ไม่สามารถบันทึกข้อมูลผู้ใช้จาก SSO: ' . Json::encode($user->getErrors()),
                __METHOD__
            );
            return null;
        }

        return $user;
    }
}
