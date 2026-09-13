<?php

use yii\helpers\Html;

/** @var yii\web\View $this */
/** @var app\models\InspectionLocation $model */

$this->title = 'ติดต่อ สอบถาม ข้อมูลสถานตรวจสภาพรถ ตรอ. ได้ที่ Line นี้ครับ';
$this->params['breadcrumbs'][] = $this->title;
?>
<div class="inspection-location-create">
    <hr/>
    <div class="row">
        <div class="col-lg-12">
            <div class="card">
                <div class="card-header bg-green">
                    <h5 class="card-title m-0 text-center">ข้อมูลสถานตรวจสภาพรถ ตรอ.</h5>
                </div>
            </div>
            <div class="card card-success card-outline">
                <div class="card-header">
                    <h5 class="card-title m-0"> <?= Html::encode($this->title) ?></h5>
                </div>
                <div class="card-body">
                    <div class="text-center">
                        <a href="https://lin.ee/QJ5XeqM7">
                        <img src="images/LINE_Brand_icon.png"  width="50" height="50" class="rounded" alt="ข้อมูลสถานตรวจสภาพรถ ตรอ">
                        </a>
                    </div>
                </div>
            </div>
        </div>

    </div>
</div>
