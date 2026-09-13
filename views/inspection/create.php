<?php

use yii\helpers\Html;

/** @var yii\web\View $this */
/** @var app\models\InspectionLocation $model */

$this->title = 'บันทึกข้อมูลสถานตรวจสภาพรถ ตรอ. รูปภาพสถานที่ Location';
$this->params['breadcrumbs'][] = ['label' => 'Inspection Locations', 'url' => ['index']];
$this->params['breadcrumbs'][] = $this->title;
?>
<div class="inspection-location-create">
    <hr/>
    <div class="row">
        <div class="col-lg-12">
            <div class="card">
                <div class="card-header bg-blue">
                    <h5 class="card-title m-0 text-center">ข้อมูลสถานตรวจสภาพรถ ตรอ.</h5>
                </div>
            </div>
            <div class="card card-primary card-outline">
                <div class="card-header">
                    <h5 class="card-title m-0"> <?= Html::encode($this->title) ?></h5>
                </div>
                <div class="card-body">
                    <?= $this->render('_form', [
                        'model' => $model,
                        'loc_code'=>[],
                        'initialPreview'=>[],
                        'initialPreviewConfig'=>[]
                    ]) ?>
                </div>
            </div>
        </div>

    </div>
</div>
