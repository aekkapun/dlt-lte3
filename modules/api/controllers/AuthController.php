<?php

namespace app\modules\api\controllers;

use app\models\AuthService;
use app\models\User;
use app\modules\api\Jwt;
use Yii;
use yii\filters\VerbFilter;
use yii\rest\Controller;
use yii\web\Response;

/**
 * Endpoint ยืนยันตัวตนสำหรับ Nuxt 4 (Phase 1)
 *
 * เรียกโดย `frontend/server/api/auth/login.post.ts` แบบ server-to-server เท่านั้น
 * ไม่ควรเปิดให้เบราว์เซอร์เรียกตรง — จำกัดด้วย firewall / Nginx allow list
 *
 * business logic ทั้งหมดอยู่ใน app\models\AuthService ซึ่งย้ายมาจาก
 * SiteController::actionLogin() แบบคงพฤติกรรมเดิม
 */
class AuthController extends Controller
{
    public function behaviors()
    {
        $behaviors = parent::behaviors();

        // API นี้ไม่มี session — ปิด CSRF ของ Yii2 แล้วป้องกันด้วย network boundary แทน
        $behaviors['verbs'] = [
            'class' => VerbFilter::className(),
            'actions' => [
                'login' => ['POST'],
                'verify' => ['POST'],
            ],
        ];

        return $behaviors;
    }

    public function beforeAction($action)
    {
        Yii::$app->request->enableCsrfValidation = false;
        Yii::$app->response->format = Response::FORMAT_JSON;

        return parent::beforeAction($action);
    }

    /**
     * POST /api/v1/auth/login
     * body: {"username": "...", "password": "..."}
     *
     * @return array
     */
    public function actionLogin()
    {
        $body = Yii::$app->request->getBodyParams();

        $username = isset($body['username']) ? trim((string) $body['username']) : '';
        $password = isset($body['password']) ? (string) $body['password'] : '';

        // เทียบเท่า LoginForm rules: [['username', 'password'], 'required']
        if ($username === '' || $password === '') {
            Yii::$app->response->statusCode = 422;
            return [
                'message' => 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน',
                'errors' => [
                    'username' => $username === '' ? ['กรุณากรอกชื่อผู้ใช้งาน'] : [],
                    'password' => $password === '' ? ['กรุณากรอกรหัสผ่าน'] : [],
                ],
            ];
        }

        try {
            $user = AuthService::authenticate($username, $password);
        } catch (\Exception $e) {
            Yii::error('Login failed: ' . $e->getMessage(), __METHOD__);
            Yii::$app->response->statusCode = 502;
            return ['message' => 'ไม่สามารถติดต่อระบบยืนยันตัวตนได้'];
        }

        if ($user === null) {
            Yii::warning(
                'Login rejected for username=' . $username . ' ip=' . Yii::$app->request->userIP,
                __METHOD__
            );
            Yii::$app->response->statusCode = 401;
            return ['message' => 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง'];
        }

        $issued = Jwt::issue([
            'uid' => (int) $user->id,
            'username' => (string) $user->username,
            'role' => (int) $user->role,
            'fullName' => $user->getFullname(),
            'offLocCode' => $user->offLocCode,
            'offLocDesc' => $user->offLocDesc,
        ]);

        Yii::info(
            'Login success uid=' . $user->id . ' ip=' . Yii::$app->request->userIP,
            __METHOD__
        );

        return [
            'token' => $issued['token'],
            'expiresIn' => $issued['expiresIn'],
            'user' => [
                'id' => (int) $user->id,
                'username' => (string) $user->username,
                'role' => (int) $user->role,
                'fullName' => $user->getFullname(),
                'offLocCode' => $user->offLocCode,
                'offLocDesc' => $user->offLocDesc,
            ],
        ];
    }

    /**
     * POST /api/v1/auth/verify
     * body: {"token": "..."}
     *
     * ใช้ตรวจสอบ token ระหว่างทำ contract test เทียบ Yii2 กับ Nitro
     *
     * @return array
     */
    public function actionVerify()
    {
        $body = Yii::$app->request->getBodyParams();
        $token = isset($body['token']) ? (string) $body['token'] : '';

        $payload = Jwt::verify($token);

        if ($payload === null) {
            Yii::$app->response->statusCode = 401;
            return ['valid' => false];
        }

        $user = User::findIdentity(isset($payload['uid']) ? $payload['uid'] : 0);

        return [
            'valid' => true,
            'payload' => $payload,
            'userExists' => $user !== null,
        ];
    }
}
