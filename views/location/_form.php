<?php

use yii\helpers\Html;
use kartik\form\ActiveForm;
use yii\helpers\ArrayHelper;
use kartik\widgets\FileInput;
use kartik\select2\Select2;
use yii\helpers\Url;
use yii\web\JsExpression;
use voime\GoogleMaps\MapInput;
/** @var yii\web\View $this */
/** @var app\models\InspectionLocation $model */
/** @var yii\widgets\ActiveForm $form */
?>

<div class="inspection-location-form">

    <?php $form = ActiveForm::begin([
        'options' => ['enctype' => 'multipart/form-data']
    ]); ?>
    <?= $form->field($model, 'name')->textInput(['maxlength' => true])->label('ชื่อสถานตรวจสภาพรถ') ?>
    <div class="row">
        <div class="col-md-6"><?= $form->field($model, 'addr')->textInput(['maxlength' => true])->label('รายละเอียดที่ตั้ง ถนน ซอย') ?></div>
        <div class="col-md-6"><?= $form->field($model, 'loc_code')->widget(kartik\select2\Select2::className(), [
                'options' => ['placeholder' => 'ตำบล อำเภอ จังหวัด ...'],
                'data' => $loc_code,
                'pluginOptions' => [
                    'allowClear' => true,
                    'minimumInputLength' => 4,
                    'ajax' => [
                        'url' => \yii\helpers\Url::to(['search']),
                        'dataType' => 'json',
                        'data' => new JsExpression('function(params) { return {q:params.term}; }'),
                        'cache' => true
                    ],
                    'escapeMarkup' => new JsExpression('function (markup) { return markup; }'),
                    'templateResult' => new JsExpression('function(res) { return res.text; }'),
                    'templateSelection' => new JsExpression('function (res) { return res.text; }'),
                ],
            ])->label('ตำบล อำเภอ จังหวัด');
            ?></div>
    </div>
    <div class="row">
        <div class="col-md-4"><?= $form->field($model, 'tel')->textInput(['maxlength' => true])->label('เบอร์โทร') ?></div>
        <div class="col-md-8">
            <?php 
            echo $form->field($model, 'type_check')->widget(Select2::classname(), [
                 'data' => ArrayHelper::map(\app\models\TypeCheck::find()->all(), 'code', 'desc'),
                'options' => ['placeholder' => 'เลือก ประเภทรถ ที่รับตรวจสภาพ...',
                    // 'id' => 'ddl-province'
                ],
                'pluginOptions' => [
                    'allowClear' => true
                ],
            ])->label('ประเภทรถ ที่รับตรวจสภาพ'); 
            ?>
        </div>
    </div>
    <div class="row">
        <div class="col-md-6">
            <?=
            $form->field($model, 'opentime')->widget(Select2::classname(), [
                'data' => ArrayHelper::map(\app\models\OpenTime::find()->all(), 'code', 'desc'),
                'options' => ['placeholder' => 'เลือก วัน-เวลาทำการ  ..',
                    // 'id' => 'ddl-province'
                ],
                'pluginOptions' => [
                    'allowClear' => true
                ],
            ])->label('วัน-เวลาทำการ ');
            ?>
        </div>
        <div class="col-md-6"><?= $form->field($model, 'opentime_etc')->textInput(['maxlength' => true,'placeholder' => 'เช่น 7.00-16.00 น.'])->label('รายละเอียดเพิ่มเติม') ?></div>
    </div>
    <hr/>
    <?= $form->field($model, 'google_place')->textInput(['maxlength' => true,'placeholder'=>'ระบุชื่อสถานที่',])->label('ระบุตำแหน่ง สถานที่ หรือ ตำบล อำเภอ จังหวัด แล้วลากหมุดที่อยู่บน Google Map ไปปักที่จุด ที่ต้องการ') ?>
    <?php
    echo $form->field($model, 'coordinates')->widget('\pigolab\locationpicker\CoordinatesPicker' , [
        // อ่านจาก environment ผ่าน assetManager config — ห้าม hardcode (Phase 0 SEC-3)
        'key' => Yii::$app->assetManager->bundles['dosamigos\google\maps\MapAsset']['options']['key'],
        'valueTemplate' => '{latitude},{longitude}' , // Optional , this is default result format
        'options' => [
            'style' => 'width: 100%; height: 400px',  // map canvas width and height
        ] ,
        'enableSearchBox' => true , // Optional , default is true
        'searchBoxOptions' => [
            // 'placeholder'=>'ระบุชื่อสถานที่',// searchBox html attributes
            // 'style' => 'width: 600px; display:none;',
            // Optional , default width and height defined in css coordinates-picker.css
        ],
        'searchBoxPosition' => new JsExpression('google.maps.ControlPosition.TOP_LEFT'), // optional , default is TOP_LEFT
        'mapOptions' => [
            // google map options
            // visit https://developers.google.com/maps/documentation/javascript/controls for other options
            'mapTypeControl' => true, // Enable Map Type Control
            'mapTypeControlOptions' => [
                'style'    => new JsExpression('google.maps.MapTypeControlStyle.HORIZONTAL_BAR'),
                'position' => new JsExpression('google.maps.ControlPosition.TOP_LEFT'),
            ],
            'streetViewControl' => true, // Enable Street View Control
        ],
        'clientOptions' => [
            'location' => [
                'latitude'  => $model->isNewRecord ? 13.7563309:$model->lat, //13.7250482
                'longitude' => $model->isNewRecord ? 100.5017651:$model->lng, //13.7250482
            ],
            'radius'    => 300,
            'addressFormat' => 'street_number',
            'inputBinding' => [
                'locationNameInput' => new JsExpression("$('#"  .Html::getInputId($model, "google_place").  "')"),
                'latitudeInput'     => new JsExpression("$('#"  .Html::getInputId($model, "lat").  "')"),
                'longitudeInput'    => new JsExpression("$('#"  .Html::getInputId($model, "lng").  "')"),
            ]
        ]
    ])->label(false);
    ?>
    <div class="row">
        <div class="col-md-6"><?= $form->field($model, 'lat')->textInput(['maxlength' => true,'readonly' => true])->label('ละติจูต') ?></div>
        <div class="col-md-6"><?= $form->field($model, 'lng')->textInput(['maxlength' => true,'readonly' => true])->label('ลองติจูต') ?></div>
    </div>
    <div class="form-group field-upload_files">
        <label class="control-label" for="upload_files[]"> ภาพถ่าย สถานตรวจสภาพรถ </label>
        <?= $form->field($model, 'ref')->hiddenInput()->label(false); ?>
        <div>
            <?= FileInput::widget([
                'name' => 'upload_ajax[]',
                'options' => ['multiple' => true,'accept' => 'image/*'], //'accept' => 'image/*' หากต้องเฉพาะ image
                'pluginOptions' => [
                    'overwriteInitial'=>false,
                    'encodeUrl'=>false,
                    'initialPreviewShowDelete'=>true,
                    'initialPreview'=> $initialPreview,
                    'initialPreviewConfig'=> $initialPreviewConfig,
                    'uploadUrl' => Url::to(['/location/upload-ajax']),
                    'uploadExtraData' => [
                        'ref' => $model->ref,
                    ],
                    'maxFileCount' => 100
                ]
            ]);
            ?>
        </div>
    </div>
    <div class="form-group">
        <hr/>
        <div class="row block ">

            <div class="col-md-6 col-xs-6">
                <?= Html::submitButton($model->isNewRecord ? '<i class="fa fa-floppy-o" aria-hidden="true"></i> บันทึก' : 'อัพเดทข้อมูล', ['class' => ($model->isNewRecord ? 'btn btn-success' : 'btn btn-primary') . '   btn-block',
                    'data' => [
                        'confirm' => 'กรุณา ตรวจสอบสถานที่ ปักหมุดบน Google Map ว่าถูกต้องหรือไม่ ถ้าถูกต้องกดตกลง ต้องการแก้ไข กด ยกเลิก ',
                        'method' => 'post',
                    ],
                ]) ?>
            </div>
            <div class="col-md-6 col-xs-6">
                <?= Html::resetButton($model->isNewRecord ? '<i class="glyphicon glyphicon-refresh"></i> ยกเลิก' : 'คืนค่าเดิม', ['id'=>'btnSubmit','class' => ($model->isNewRecord ? 'btn btn-danger' : 'btn btn-warning') . '   btn-block']) ?>
            </div>
        </div>
    </div>

    <?php ActiveForm::end(); ?>

</div>
