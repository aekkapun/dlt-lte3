<?php

use kartik\detail\DetailView;
use dosamigos\google\maps\LatLng;
use dosamigos\google\maps\services\DirectionsWayPoint;
use dosamigos\google\maps\services\TravelMode;
use dosamigos\google\maps\overlays\PolylineOptions;
use dosamigos\google\maps\services\DirectionsRenderer;
use dosamigos\google\maps\services\DirectionsService;
use dosamigos\google\maps\overlays\InfoWindow;
use dosamigos\google\maps\overlays\Marker;
use dosamigos\google\maps\Map;
use dosamigos\google\maps\services\DirectionsRequest;
use dosamigos\google\maps\overlays\Polygon;
use dosamigos\google\maps\layers\BicyclingLayer;
use dosamigos\leaflet\LeafLet;
use yii\helpers\Html;
/* @var $this yii\web\View */
/* @var $model app\models\VehicleInspection */
?>
<div class="vehicle-inspection-view" style="width:800px;">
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
                        <?= DetailView::widget([
                            'model' => $model,
                            'attributes' => [
                                [
                                    'label' => 'สถานตรวจสภาพรถ',
                                    'value' => $model->name,
                                ],
                                [
                                    'label' => 'ที่อยู่',
                                    'value' => $model->getAddress(),
                                ],
                                [
                                    'label' => ' ประเภทรถ ที่รับตรวจสภาพ ',
                                    'value' => @$model->typeCheck->desc,
                                ],
                                [
                                    'label' => '  วัน-เวลาทำการ  ',
                                    'value' => @$model->openTimeEtc,
                                ],
                            ],
                        ]) ?>
                        <div class="card card-primary card-outline">
                            <div class="card-header">รูปสถาน ตรวจสภาพรถ</div>
                            <div class="card-body"> <?= dosamigos\gallery\Gallery::widget(['items' => $model->getThumbnails($model->ref,$model->name)]);?></div>
                        </div>
                        <div class="card card-primary card-outline">
                            <div class="card-header">แผนที่บน Google Map</div>
                            <div class="card-body">
                                <?php
                                $coord = new LatLng(['lat' => $model->lat, 'lng' => $model->lng]);//กำหนด lat lng
                                $map = new Map([
                                    'center' => $coord,
                                    'zoom' => 13,
                                    'width' => '100%',
                                    'height' => '460',
                                ]);

                                // สร้าง marker ในแผนที่
                                $marker = new Marker([
                                    'position' => $coord,
                                    'icon' => 'pininsx.png',
                                ]);

                                // กำหนด InfoWindow ให้กับ Marker
                                // ทุกช่องต้อง encode ก่อนต่อเป็น HTML (Phase 0 SEC-5)
                                $marker->attachInfoWindow(
                                    new InfoWindow([
                                        'content' => '<h5>'. Html::encode($model->name) . '</h5>
                <table class="table table-bordered">
            <tr><td>ที่อยู่</td><td>' . Html::encode($model->getAddress()) . '</td></tr>
            <tr><td>Lat</td><td>' . Html::encode($model->lat) . '</td></tr>
            <tr><td>Long</td><td>' . Html::encode($model->lng) . '</td></tr>
            </table>'
                                    ])
                                );

                                // นำ Marker ที่ได้ใส่ในแผนที่
                                $map->addOverlay($marker);
                                echo $map->display();
                                ?>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

        </div>
    </div>
</div>