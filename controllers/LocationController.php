<?php

namespace app\controllers;

use app\models\InspectionLocation;
use app\models\InspectionLocationSearch;
use yii\web\Controller;
use yii\web\NotFoundHttpException;
use yii;
use yii\filters\VerbFilter;
use app\models\TabtLocation;
use app\models\Uploads;
use yii\helpers\html;
use yii\web\UploadedFile;
use yii\helpers\BaseFileHelper;
use yii\helpers\Json;
use yii\helpers\ArrayHelper;
use yii\helpers\Url;
/**
 * LocationController implements the CRUD actions for InspectionLocation model.
 */
class LocationController extends BaseAuthController
{
    use UploadSecurityTrait;

    // เจ้าหน้าที่บันทึกข้อมูล ตรอ. ได้ (Phase 0 SEC-1)
    protected static $minRole = 10;
    protected static $writeMinRole = 10;
    protected static $publicActions = [];

    /**
     * @inheritDoc
     */
    public function behaviors()
    {
        return array_merge(
            parent::behaviors(),
            [
                'verbs' => [
                    'class' => VerbFilter::className(),
                    'actions' => [
                        'delete' => ['POST'],
                    ],
                ],
            ]
        );
    }

    /**
     * Lists all InspectionLocation models.
     *
     * @return string
     */
    public function actionIndex()
    {
        $searchModel = new InspectionLocationSearch();
        $dataProvider = $searchModel->search($this->request->queryParams);

        return $this->render('index', [
            'searchModel' => $searchModel,
            'dataProvider' => $dataProvider,
        ]);
    }

    /**
     * Displays a single InspectionLocation model.
     * @param int $id ID
     * @return string
     * @throws NotFoundHttpException if the model cannot be found
     */
    public function actionView($id)
    {
        $this->layout='page';
        return $this->render('view', [
            'model' => $this->findModel($id),
        ]);
    }

    /**
     * Creates a new InspectionLocation model.
     * If creation is successful, the browser will be redirected to the 'view' page.
     * @return string|\yii\web\Response
     */
    public function actionCreate()
    {
        $this->layout='page';/*
        $model = new InspectionLocation();

        if ($this->request->isPost) {
            if ($model->load($this->request->post())) {
                //model->photos = $model->uploadMultiple($model,'photos');
                $this->Uploads(false);
                $model->save();
                return $this->redirect(['view', 'id' => $model->id]);
            }
        } else {
            $model->ref = substr(Yii::$app->getSecurity()->generateRandomString(),5);
            $model->loadDefaultValues();
        }

        return $this->render('create', [
            'model' => $model,
        ]);
		*/
		return $this->render('line');
    }

    /**
     * Updates an existing InspectionLocation model.
     * If update is successful, the browser will be redirected to the 'view' page.
     * @param int $id ID
     * @return string|\yii\web\Response
     * @throws NotFoundHttpException if the model cannot be found
     */
    public function actionUpdate($id)
    {
        $this->layout='page';
        $model = $this->findModel($id);
        $loc_code = ArrayHelper::map($this->getCheckLocCode($model->loc_code), 'id', 'name');
        list($initialPreview,$initialPreviewConfig) = $this->getInitialPreview($model->ref);
        if ($this->request->isPost && $model->load($this->request->post()) && $model->save()) {
            return $this->redirect(['view', 'id' => $model->id]);
        }

        return $this->render('update', [
            'model' => $model,
            'initialPreview'=>$initialPreview,
            'loc_code'=>$loc_code,
            'initialPreviewConfig'=>$initialPreviewConfig
        ]);
    }

    /**
     * Deletes an existing InspectionLocation model.
     * If deletion is successful, the browser will be redirected to the 'index' page.
     * @param int $id ID
     * @return \yii\web\Response
     * @throws NotFoundHttpException if the model cannot be found
     */
    public function actionDelete($id)
    {
        $model = $this->findModel($id);
        //remove upload file & data
        $this->removeUploadDir($model->ref);
        Uploads::deleteAll(['ref'=>$model->ref]);

        $model->delete();

        return $this->redirect(['index']);
    }

    /**
     * Finds the InspectionLocation model based on its primary key value.
     * If the model is not found, a 404 HTTP exception will be thrown.
     * @param int $id ID
     * @return InspectionLocation the loaded model
     * @throws NotFoundHttpException if the model cannot be found
     */
    protected function findModel($id)
    {
        if (($model = InspectionLocation::findOne(['id' => $id])) !== null) {
            return $model;
        }

        throw new NotFoundHttpException('The requested page does not exist.');
    }

    protected function getCheckLocCode($check_code){
        $datas = TabtLocation::find()->where(['LOC_CODE'=>$check_code])->all();
        return $this->MapData($datas,'LOC_CODE','LOC_FULL_DESC');
    }
    // dropdown option ในการเลือกข้อมูลแล้วนำมา Map ข้อมูลแล้วคืนค่าไปที่ Depdrop
    protected function MapData($datas, $fieldId, $fieldName) {
        $obj = [];
        foreach ($datas as $key => $value) {
            array_push($obj, ['id' => $value->{$fieldId}, 'name' => $value->{$fieldName}]);
        }
        return $obj;
    }
    public function actionSearch($q = null, $id = null)
    {
        Yii::$app->response->format = \yii\web\Response::FORMAT_JSON; //กำหนดการแสดงผลข้อมูลแบบ json
        $out = ['results' => ['id' => '', 'text' => '']];
        if (!is_null($q)) {
            $data = TabtLocation::find()
                ->select(['LOC_CODE', 'LOC_FULL_DESC'])
                ->limit(20)
                ->where(['LIKE', 'LOC_FULL_DESC', $q])
                ->all();
            $out['results'] = array_map([$this, 'format'], $data);

            return $out;
        }
    }
    private function format($data)
    {
        $result = [];
        $result['id'] = $data['LOC_CODE'];
        $result['text'] = $data['LOC_FULL_DESC'];
        return $result;
    }
    public function actionUploadAjax(){
        $this->Uploads(true);
    }
    public function actionUploadimg(){
        $this->Uploads(true);
    }

    private function CreateDir($folderName){
        if($folderName != NULL){
            $basePath = InspectionLocation::getUploadPath();
            // 0755 แทน 0777 — ไม่มีเหตุผลให้ผู้ใช้อื่นบนเครื่องเขียนไฟล์ในโฟลเดอร์นี้ได้
            if(BaseFileHelper::createDirectory($basePath.$folderName,0755)){
                BaseFileHelper::createDirectory($basePath.$folderName.'/thumbnail',0755);
            }
        }
        return;
    }

    private function removeUploadDir($dir){
        BaseFileHelper::removeDirectory(InspectionLocation::getUploadPath().$dir);
    }

    /**
     * รับไฟล์อัปโหลด — ตรวจ ref, นามสกุล, MIME และขนาดก่อนบันทึกทุกครั้ง (Phase 0 SEC-2)
     */
    private function Uploads($isAjax=false) {
        if (!Yii::$app->request->isPost) {
            return;
        }

        $images = UploadedFile::getInstancesByName('upload_ajax');

        if (!$images) {
            return;
        }

        if ($isAjax === true) {
            $rawRef = Yii::$app->request->post('ref');
        } else {
            $PhotoLibrary = Yii::$app->request->post('InspectionLocation');
            $rawRef = isset($PhotoLibrary['ref']) ? $PhotoLibrary['ref'] : null;
        }

        // กัน path traversal — ระบบเดิมนำค่าจาก POST ไปต่อ path โดยตรง
        $ref = $this->sanitizeUploadRef($rawRef);

        $this->CreateDir($ref);

        $basePath = InspectionLocation::getUploadPath() . $ref . '/';

        foreach ($images as $file) {
            try {
                $extension = $this->assertUploadIsImage($file);
            } catch (\yii\web\BadRequestHttpException $e) {
                Yii::warning(
                    'ปฏิเสธไฟล์อัปโหลด: ' . $e->getMessage() . ' ip=' . Yii::$app->request->userIP,
                    __METHOD__
                );

                if ($isAjax === true) {
                    Yii::$app->response->statusCode = 400;
                    echo json_encode(['success' => 'false', 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
                    return;
                }

                throw $e;
            }

            $realFileName = $this->generateUploadFileName($extension);
            $savePath     = $basePath . $realFileName;

            if ($file->saveAs($savePath)) {
                if ($this->isLocalImage($savePath)) {
                    $this->createThumbnail($ref, $realFileName);
                }

                $model                = new Uploads;
                $model->ref           = $ref;
                // เก็บชื่อเดิมไว้แสดงผลเท่านั้น ตัดตัวคั่น path ออกกันการนำไปใช้ต่อผิด ๆ
                $model->file_name     = mb_substr(str_replace(['/', '\\', "\0"], '', $file->baseName), 0, 140) . '.' . $extension;
                $model->real_filename = $realFileName;
                $model->save();

                if ($isAjax === true) {
                    echo json_encode(['success' => 'true']);
                }
            } else {
                if ($isAjax === true) {
                    echo json_encode(['success' => 'false', 'eror' => $file->error]);
                }
            }
        }
    }

    private function getInitialPreview($ref) {
        $datas = Uploads::find()->where(['ref'=>$ref])->all();
        $initialPreview = [];
        $initialPreviewConfig = [];
        foreach ($datas as $key => $value) {
            array_push($initialPreview, $this->getTemplatePreview($value));
            array_push($initialPreviewConfig, [
                'caption'=> $value->file_name,
                'width'  => '120px',
                'url'    => Url::to(['/location/deletefile-ajax']),
                'key'    => $value->upload_id
            ]);
        }
        return  [$initialPreview,$initialPreviewConfig];
    }

    private function getTemplatePreview(Uploads $model){
        // ตรวจจาก path ในเครื่อง — ระบบเดิมเรียก getimagesize() ผ่าน URL
        // ซึ่งต้องเปิด allow_url_fopen และยิง HTTP กลับมาที่ตัวเองทุกไฟล์
        $localPath = InspectionLocation::getUploadPath().$model->ref.'/thumbnail/'.$model->real_filename;
        $filePath  = InspectionLocation::getUploadUrl().$model->ref.'/thumbnail/'.$model->real_filename;
        $isImage   = $this->isLocalImage($localPath);
        if($isImage){
            $file = Html::img($filePath,['class'=>'file-preview-image', 'alt'=>$model->file_name, 'title'=>$model->file_name]);
        }else{
            $file =  "<div class='file-preview-other'> " .
                "<h2><i class='glyphicon glyphicon-file'></i></h2>" .
                "</div>";
        }
        return $file;
    }

    private function createThumbnail($folderName,$fileName){
        $uploadPath   = InspectionLocation::getUploadPath().'/'.$folderName.'/';
        $file         = $uploadPath.$fileName;
        $image        = Yii::$app->image->load($file);
        $image->resize(250);
        $image->save($uploadPath.'thumbnail/'.$fileName);

       // yii\helpers\VarDumper::dump($image);
        return;
    }

    public function actionDeletefileAjax(){

        Yii::$app->response->format = \yii\web\Response::FORMAT_JSON;

        $model = Uploads::findOne(Yii::$app->request->post('key'));

        // ตรวจว่าไฟล์ผูกกับข้อมูล ตรอ. ที่มีอยู่จริง — ระบบเดิมลบตาม key ที่ส่งมาได้ทุกแถว
        // ทำให้ไล่เลข key ลบรูปทั้งระบบได้ (Phase 0 SEC-6)
        if ($model !== NULL && !InspectionLocation::find()->where(['ref' => $model->ref])->exists()) {
            Yii::warning(
                'ปฏิเสธการลบไฟล์ upload_id=' . $model->upload_id . ' เพราะไม่พบ ตรอ. ที่อ้างถึง ref นี้'
                . ' ip=' . Yii::$app->request->userIP,
                __METHOD__
            );

            return ['success' => false];
        }

        if($model!==NULL){
            $filename  = InspectionLocation::getUploadPath().$model->ref.'/'.$model->real_filename;
            $thumbnail = InspectionLocation::getUploadPath().$model->ref.'/thumbnail/'.$model->real_filename;
            if($model->delete()){
                @unlink($filename);
                @unlink($thumbnail);

                return ['success' => true];
            }

            return ['success' => false];
        }

        return ['success' => false];
    }
}
