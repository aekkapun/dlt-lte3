<?php
use yii\helpers\Url;

return [
    [
        'class' => 'kartik\grid\SerialColumn',
        'width' => '30px',
    ],
        // [
        // 'class'=>'\kartik\grid\DataColumn',
        // 'attribute'=>'id',
    // ],
    [
        'header' => 'สถานตรวจสภาพรถ',
        'format'=>'raw',
        'value'=>function ($model, $key, $index) {
            return @$model->name;
        }
    ],
    [
        'label' => 'เลขที่อนุญาต',
        'value'=>function ($model, $key, $index) {
            return @$model->lic_no;
        }
    ],
    [
        'label' => ' ประเภทรถ ที่รับตรวจสภาพ ',
        'value'=>function ($model, $key, $index) {
            return @$model->type_check;
        }
    ],
    [
        'label' => ' จังหวัด ',
        'value'=>function ($model, $key, $index) {
            return @$model->province_ab;
        }
    ],
    [
        'class' => 'kartik\grid\ActionColumn',
        'dropdown' => false,
        'vAlign'=>'middle',
        'buttonOptions'=>['class'=>'btn btn-default'],
        //'template'=>'<div class="btn-group btn-group-sm text-center" role="group">{view}{pdf}</div>',
        'options'=> ['style'=>'width:140px;'],
        'urlCreator' => function($action, $model, $key, $index) { 
                return Url::to([$action,'id'=>$key]);
        },
        'viewOptions'=>['role'=>'modal-remote','title'=>'View','data-toggle'=>'tooltip'],
        'updateOptions'=>['title'=>'Update', 'data-toggle'=>'tooltip'],
        'deleteOptions'=>['role'=>'modal-remote','title'=>'Delete', 
                          'data-confirm'=>false, 'data-method'=>false,// for overide yii data api
                          'data-request-method'=>'post',
                          'data-toggle'=>'tooltip',
                          'data-confirm-title'=>'Are you sure?',
                          'data-confirm-message'=>'ต้องการลบรายการนี้หรือไม่ ถ้าต้องการกด OK | ถ้าไม่ต้องการ กด CANCEL'],
    ],

];   