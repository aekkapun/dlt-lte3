<?php

use yii\helpers\Html;
use kartik\form\ActiveForm;
use yii\helpers\ArrayHelper;
use kartik\widgets\FileInput;
use kartik\select2\Select2;
use yii\helpers\Url;
use yii\web\JsExpression;
use app\models\VehicleInspection;
use voime\GoogleMaps\MapInput;
/** @var yii\web\View $this */
/** @var app\models\InspectionLocation $model */
/** @var yii\widgets\ActiveForm $form */
?>
<script>
    // Your JavaScript code goes here
    function initMap() {
        var map = new google.maps.Map(document.getElementById('map'), {
            center: {lat: -34.397, lng: 150.644},
            zoom: 8
        });
    }
</script>
<div class="inspection-location-form">

    <?php $form = ActiveForm::begin([
        'options' => ['enctype' => 'multipart/form-data']
    ]); ?>
    <div class="row">
        <div class="col-md-4">
            <?= $form->field($model, 'name')->textInput(['maxlength' => true])->label('ชื่อสถานตรวจสภาพรถ') ?>
        </div>
        <div class="col-md-4">
            <?= $form->field($model, 'lic_no')->textInput(['maxlength' => true])->label('เลขที่ สถานตรวจสภาพรถ') ?>
        </div>
        <div class="col-md-4">
			<?php
                   $pdrb = VehicleInspection::find()
                       ->select('province_ab')
                       ->groupBy('province_ab')
                       ->all();
                   $listData=ArrayHelper::map($pdrb,'province_ab','province_ab');
                   echo $form->field($model, 'province_ab')->widget(Select2::classname(), [
                       'data' =>ArrayHelper::map($pdrb,'province_ab','province_ab'),
                       'options' => ['placeholder' => 'เลือก จังหวัด...',
                           // 'id' => 'ddl-province'
                       ],
                       'pluginOptions' => [
                           'allowClear' => true
                       ],
                   ])->label('จังหวัด');
                   ?>
        </div>
    </div>
    <div class="row">
        <div class="col-md-4"><?= $form->field($model, 'addr')->textInput(['maxlength' => true])->label('รายละเอียดที่ตั้ง ถนน ซอย') ?></div>
		 <div class="col-md-4"><?= $form->field($model, 'open_time')->textInput(['maxlength' => true]) ?></div>
        <div class="col-md-4">
            <?= $form->field($model, 'status')->radioList([
                    'ปกติ'=>'ปกติ',
                'เลิกกิจการ'=>'เลิกกิจการ',
                'โดนระงับ'=>'โดนระงับ','สิ้นสุดใบอนุญาต'=>'สิ้นสุดใบอนุญาต','เพิกถอนใบอนุญาต'=>'เพิกถอนใบอนุญาต',
            ])->label('สถานะตรวจสภาพรถ') ?>
        </div>
    </div>
    <div class="row">
        <div class="col-md-4"><?= $form->field($model, 'tel')->textInput(['maxlength' => true])->label('เบอร์โทร') ?></div>
        <div class="col-md-8">
            <?=
            $form->field($model, 'type_check')->widget(Select2::classname(), [
                'data' => ArrayHelper::map(\app\models\TypeCheck::find()->all(), 'dcode', 'desc'),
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
    <hr/>
    <?php
    echo $form->field($model, 'coordinates')->widget('\pigolab\locationpicker\CoordinatesPicker' , [
        'key' => Yii::$app->assetManager->bundles['dosamigos\google\maps\MapAsset']['options']['key'], // อ่านจาก GOOGLE_MAPS_API_KEY (SEC-3)
        'valueTemplate' => '{latitude},{longitude}' , // Optional , this is default result format
        'options' => [
            'style' => 'width: 100%; height: 400px',  // map canvas width and height
        ] ,
        'enableSearchBox' => true , // Optional , default is true
        'searchBoxOptions' => [
             'placeholder'=>'ระบุชื่อสถานที่',// searchBox html attributes
             'style' => 'width: 600px; display:none;',
             //'Optional , default width and height defined in css coordinates-picker.css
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
                //'locationNameInput' => new JsExpression("$('#"  .Html::getInputId($model, "google_place").  "')"),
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
