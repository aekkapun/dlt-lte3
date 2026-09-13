<?php

namespace app\controllers;

use app\models\VehicleInspection;
use Yii;
use yii\filters\AccessControl;
use yii\web\Controller;
use yii\web\Response;
use yii\filters\VerbFilter;
use app\models\AuthService;
use app\models\LoginForm;
use app\models\ContactForm;
use app\models\User;
use app\models\Config;

use yii\helpers\Json;
use yii\helpers\VarDumper;
use yii\httpclient\Client;
use yii\data\ActiveDataProvider;
class SiteController extends Controller
{
    /**
     * {@inheritdoc}
     */
    public function behaviors()
    {
        return [
            'access' => [
                'class' => AccessControl::className(),
                'only' => ['logout'],
                'rules' => [
                    [
                        'actions' => ['logout','index','admin'],
                        'allow' => true,
                        'roles' => ['@'],
                    ],
                ],
            ],
            'verbs' => [
                'class' => VerbFilter::className(),
                'actions' => [
                    'logout' => ['post'],
                ],
            ],
        ];
    }

    /**
     * {@inheritdoc}
     */
    public function actions()
    {
        return [
            'error' => [
                'class' => 'yii\web\ErrorAction',
            ],
            'captcha' => [
                'class' => 'yii\captcha\CaptchaAction',
                'fixedVerifyCode' => YII_ENV_TEST ? 'testme' : null,
            ],
        ];
    }

    /**
     * Displays homepage.
     *
     * @return string
     */
    public function actionIndex()
    {
        if (@Yii::$app->user->identity->role==99){
            return $this->redirect(['site/admin']);
        } else if (@Yii::$app->user->identity->role==10){
            return $this->render('index');
        } else {
            return $this->redirect(['site/login']);
        }
    }
    public function actionAdmin()
    {
        $sql= "SELECT COUNT(vehicle_inspection.type_check) as cunt , vehicle_inspection.type_check FROM vehicle_inspection GROUP BY vehicle_inspection.type_check
		        ";
        try {
            $rawData = \Yii::$app->db->createCommand($sql)->queryAll();
        } catch (\yii\db\Exception $e) {
            throw new \yii\web\ConflictHttpException('เกิดข้อผิดพลาด');
        }
        if (!empty($rawData[0])) {
            $cols = array_keys($rawData[0]);
        }
        $dataProvider = new \yii\data\ArrayDataProvider([
            'allModels' => $rawData,
            'sort' => !empty($cols) ? ['attributes' => $cols] : FALSE,
            'pagination' => FALSE,
        ]);

        if (@Yii::$app->user->identity->role==99){
            return $this->render('index-admin',[
                'dataProvider'=>$dataProvider
            ]);
        } else if (@Yii::$app->user->identity->role==10){
            return $this->render('index');
        } else {
            return $this->redirect(['site/login']);
        }
    }

    /**
     * Login action.
     *
     * @return Response|string
     */
    
    public function actionLoginx()
    {
        if (!Yii::$app->user->isGuest) {
            return $this->goHome();
        }

        $model = new LoginForm();
        if ($model->load(Yii::$app->request->post()) && $model->login()) {
            return $this->goBack();
        }

        $model->password = '';
        return $this->render('login', [
            'model' => $model,
        ]);
    }

  

    /**
     * Logout action.
     *
     * @return Response
     */

    /**
     * ตรรกะการยืนยันตัวตนถูกย้ายไปที่ app\models\AuthService แบบคงพฤติกรรมเดิม
     * เพื่อให้หน้าเว็บนี้และ REST API (modules/api) ใช้โค้ดชุดเดียวกัน
     * ตามข้อกำหนด Phase 1 ของแผน migration ไป Nuxt 4
     */
    public function actionLogin()
    {
        $this->layout = 'main-login';
        $model = new LoginForm();

        if ($model->load(Yii::$app->request->post())) {
            if ($model->username === null || trim($model->username) === '' || $model->password === null || $model->password === '') {
                $model->addError('username', 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน');
            } else {
                try {
                    $user = AuthService::authenticate($model->username, $model->password);

                    if ($user !== null) {
                        Yii::$app->user->login($user, $model->rememberMe ? 3600 * 24 * 30 : 0);

                        return $this->goBack();
                    }

                    $model->addError('password', 'Incorrect username or password.');
                } catch (\Exception $e) {
                    Yii::error('Login failed: ' . $e->getMessage(), __METHOD__);
                    $model->addError('username', 'ไม่สามารถติดต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง');
                }
            }
        }

        // ระบบเดิมกรณีรหัสผ่านผิดตอนปิด SSO จะตกไปท้ายเมธอดแล้วคืนหน้าว่าง
        // ที่นี่คืนหน้า login พร้อมข้อความผิดพลาดเสมอ ซึ่งตรงกับพฤติกรรมสาขา SSO ของเดิม
        $model->password = '';

        return $this->render('login', [
            'model' => $model,
        ]);
    }

    public function actionLogout()
    {
        Yii::$app->user->logout();

        return $this->goHome();
    }

    /**
     * Displays contact page.
     *
     * @return Response|string
     */
    public function actionContact()
    {
        $model = new ContactForm();
        if ($model->load(Yii::$app->request->post()) && $model->contact(Yii::$app->params['adminEmail'])) {
            Yii::$app->session->setFlash('contactFormSubmitted');

            return $this->refresh();
        }
        return $this->render('contact', [
            'model' => $model,
        ]);
    }

    /**
     * Displays about page.
     *
     * @return string
     */
    public function actionAbout()
    {
        return $this->render('about');
    }
}
