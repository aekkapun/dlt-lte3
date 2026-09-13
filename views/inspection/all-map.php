<?php
use yii\helpers\Url;
use yii\helpers\Html;
use yii\grid\GridView;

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

$this->title = "แสดงข้อมูลแบบแผนที่ Google Maps";

$coord = new LatLng(['lat' => 14.1868722, 'lng' => 100.8088285]);
$map = new Map([
    'center' => $coord,
    'zoom' => 10,
    'width' => '100%',
    'height' => '800',
]);
foreach ($maps as $s) {
    // set  pin maker
    /*
    if ($s->POINT_TYPE==1){
        $pin = 'pdlt.png';
    }else if ($s->POINT_TYPE==2){
        $pin = 'bst.png';
    }else if ($s->POINT_TYPE==4) {
        $pin = 'rs.png';
    }else{
        $pin = 'phw.png';
    }*/
    //echo $s->school_name;
    $coords = new LatLng(['lat' => $s->lat, 'lng' => $s->lng]);//กำหนด lat lng
    // สร้าง marker ในแผนที่
    $marker = new Marker([
        'position' => $coords,
        'icon' => 'pininsx.png',
    ]);


    // กำหนด InfoWindow ให้กับ Marker
    // ข้อมูลทุกช่องต้องผ่าน Html::encode() ก่อนต่อเป็น HTML
    // เนื้อหามาจากฐานข้อมูลที่เจ้าหน้าที่กรอก — ไม่ encode = stored XSS (Phase 0 SEC-5)
    $marker->attachInfoWindow(
        new InfoWindow([
            'content' => '<h5>'. Html::encode($s->name) . '</h5>
                <table class="table table-bordered">
            <tr><td>ที่อยู่</td><td>' . Html::encode($s->lic_no) . '</td></tr>
            <tr><td>Lat</td><td>' . Html::encode($s->lat) . '</td></tr>
            <tr><td>Long</td><td>' . Html::encode($s->lng) . '</td></tr>
            </table>'. Html::a('<i class="fa fa-map" aria-hidden="true"></i> Go To Google Map',"https://www.google.com/maps/search/?api=1&query=".urlencode($s->lat).",".urlencode($s->lng),['class' => 'btn btn-success', 'target'=>'_blank', 'rel'=>'noopener noreferrer'])
        ])
    );

    // นำ Marker ที่ได้ใส่ในแผนที่
    $map->addOverlay($marker);
}

// กำหนดให้แสดงแผนที่

$this->title = 'ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) Inspection Locator';

?>
<style>
    .bs-callout+.bs-callout {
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
    <div class="card secondary mb-3">
        <div class="card-header bg-primary text-white "><h5>ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) Inspection Locator</h5></div>
        <div class="card-body text-secondary">

            <?php
            echo $map->display();
            ?>
        </div>
    </div>

</div>

