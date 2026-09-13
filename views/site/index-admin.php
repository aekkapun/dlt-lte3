<?php

use yii\helpers\Url;
use yii\bootstrap4\Carousel;
use yii\widgets\Pjax;
use yii\bootstrap4\Modal;
use yii\helpers\Html;
use kartik\select2\Select2;
use yii\helpers\ArrayHelper;
use kartik\grid\GridView;

/* @var $this yii\web\View */
/* @var $searchModel app\models\EventsSearch */

/* @var $dataProvider yii\data\ActiveDataProvider */

use aryelds\sweetalert\SweetAlert;

$this->title = 'ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) Inspection Locator';

?>
<style>
    .bs-callout + .bs-callout {
        margin-top: -5px;
    }

    .bs-callout-warning {
        border-left-color: #aa6708;
    }

    .bs-callout {
        padding: 20px;
        margin: 20px 0;
        border: 1px solid #eb9d43;
        border-left-width: 5px;
        border-radius: 3px;
    }
</style>

<div class="site-index ">
    <div class="row">
        <div class="col-lg-3 col-6">
            <div class="small-box bg-success">
                <div class="inner text-center bold">
                    <h3>
                        <?php
                        $count_use =app\models\VehicleInspection::find()->where(['status'=>'ปกติ'])
                            ->count();
                        echo number_format($count_use);
                        ?>
                        <sup style="font-size: 20px"></sup></h3>
                    <p>ปกติ</p>
                </div>
                <div class="icon">
                    <i class="ion ion-stats-bars"></i>
                </div>
                <a href="#" class="small-box-footer">... <i class="fas fa-arrow-circle-right"></i></a>
            </div>
        </div>
        <div class="col-lg-3 col-6">
            <div class="small-box bg-info">
                <div class="inner text-center">
                    <h3>
                        <?php
                        $count_hold =app\models\VehicleInspection::find()->where(['status'=>'โดนระงับ'])
                            ->count();
                        echo number_format($count_hold);
                        ?>
                    </h3>
                    <p>โดนระงับ</p>
                </div>
                <div class="icon">
                    <i class="ion ion-bag"></i>
                </div>
                <a href="#" class="small-box-footer">More info <i class="fas fa-arrow-circle-right"></i></a>
            </div>
        </div>
        <div class="col-lg-2 col-6">

            <div class="small-box bg-warning">
                <div class="inner text-center">
                    <h3>
                        <?php
                        $count_cal =app\models\VehicleInspection::find()->where(['status'=>'เลิกกิจการ'])
                            ->count();
                        echo number_format($count_cal);
                        ?>
                    </h3>
                    <p>เลิกกิจการ</p>
                </div>
                <div class="icon">
                    <i class="ion ion-person-add"></i>
                </div>
                <a href="#" class="small-box-footer">... <i class="fas fa-arrow-circle-right"></i></a>
            </div>
        </div>

        <div class="col-lg-4 col-6">
            <div class="row">
                <div class="col-lg-6 col-6">
                    <div class="small-box bg-danger">
                        <div class="inner text-center">
                            <h3>
                                <?php
                                $count_end =app\models\VehicleInspection::find()->where(['status'=>'สิ้นสุดใบอนุญาต'])
                                    ->count();
                                echo number_format($count_end);
                                ?>
                            </h3>
                            <p>สิ้นสุดใบอนุญาต</p>
                        </div>
                        <div class="icon">
                            <i class="ion ion-pie-graph"></i>
                        </div>
                        <a href="#" class="small-box-footer">... <i class="fas fa-arrow-circle-right"></i></a>
                    </div>
                </div>
                <div class="col-lg-6 col-6">
                    <div class="small-box bg-black">
                        <div class="inner text-center">
                            <h3><?php
                                $count_dei =app\models\VehicleInspection::find()->where(['status'=>'เพิกถอนใบอนุญาต'])
                                    ->count();
                                echo number_format($count_dei);
                                ?></h3>
                            <p>เพิกถอนใบอนุญาต</p>
                        </div>
                        <div class="icon">
                            <i class="ion ion-pie-graph"></i>
                        </div>
                        <a href="#" class="small-box-footer">... <i class="fas fa-arrow-circle-right"></i></a>
                    </div>
                </div>
            </div>
        </div>
    </div>
	<hr/>
    <div class="row">
        <div class="col-md-12">
            <?php
            echo GridView::widget([
                'id' => 'kv-grid-demo',
                'dataProvider' => $dataProvider,
                'columns' => [
                    ['class' => 'yii\grid\SerialColumn',
                        'header' => ' ลำดับ',],
                    [
                        'label' => ' จำนวน',
                        'value'=>function ($data) {
                            return number_format(@$data['cunt']);
                        }
                    ],
                    [
                        'label' => ' ประเภทรถ ที่รับตรวจสภาพ ',
                        'value'=>function ($data) {
                            return @$data['type_check'];
                        }
                    ],
                ], // check this value by clicking GRID COLUMNS SETUP button at top of the page
                'headerContainer' => false,
                'floatFooter' => false, // disable floating of table footer
                'pjax' => false, // pjax is set to always false for this demo
                // parameters from the demo form
                'responsive' => false,
                'bordered' => false,
                'summary' => "",
                'striped' => false,
                'condensed' => false,
                'hover' => true,
            ]);
            ?>
        </div>

    </div>
</div>

