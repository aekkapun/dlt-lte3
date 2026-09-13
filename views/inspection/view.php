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
<div class="vehicle-inspection-view">
    <div class="row">
        <div class="col-lg-12">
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
                                'label' => ' เลขที่อนุญาต ',
                                'value' => @$model->lic_no,
                            ],
                            [
                                'label' => 'ที่อยู่',
                                'value' => $model->getAddress(),
                            ],
                            [
                                'label' => ' ประเภทรถ ที่รับตรวจสภาพ ',
                                'value' => @$model->type_check,
                            ],
							'open_time' ,
							                            [
                                'label' => ' สถานะตรวจสภาพรถ',
                                'value' => @$model->status,
                            ],

                        ],
                    ]) ?>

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
                            $marker->attachInfoWindow(
                                new InfoWindow([
                                    'content' => '<h5>'.$model->name . '</h5>
                <table class="table table-bordered">
            <tr><td>ที่อยู่</td><td>' . $model->getAddress() . '</td>
            <tr><td>Lat</td><td>' . $model->lat . '</td>
            <tr><td>Long</td><td>' . $model->lng . '</td>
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