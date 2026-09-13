<?php

use yii\helpers\Html;

/** @var yii\web\View $this */
/** @var app\models\InspectionLocation $model */

$this->title = 'อัพเดทข้อมูล สถานตรวจสภาพ: ' . $model->name;
$this->params['breadcrumbs'][] = ['label' => 'Inspection Locations', 'url' => ['index']];
$this->params['breadcrumbs'][] = ['label' => $model->name, 'url' => ['view', 'id' => $model->id]];
$this->params['breadcrumbs'][] = 'Update';
?>
<div class="inspection-location-update">
    <hr/>
    <div class="row">
        <div class="col-lg-12">
            <div class="card">
                <div class="card-header bg-gradient-yellow">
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
                        'loc_code'=>$loc_code,
                        'initialPreview'=>$initialPreview,
                        'initialPreviewConfig'=>$initialPreviewConfig
                    ]) ?>
                </div>
            </div>
        </div>

    </div>
</div>
