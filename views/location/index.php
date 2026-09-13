<?php

use app\models\InspectionLocation;
use yii\helpers\Html;
use yii\helpers\Url;
use yii\grid\ActionColumn;
use kartik\grid\GridView;

/** @var yii\web\View $this */
/** @var app\models\InspectionLocationSearch $searchModel */
/** @var yii\data\ActiveDataProvider $dataProvider */

$this->title = 'Inspection Locations';
$this->params['breadcrumbs'][] = $this->title;
?>
<div class="inspection-location-index">

    <h1><?= Html::encode($this->title) ?></h1>

    <p>
        <?= Html::a('บันทึกข้อมูลสถานตรวจสภาพรถ ตรอ. รูปภาพสถานที่ Location', ['create'], ['class' => 'btn btn-success']) ?>
    </p>

    <?php   echo $this->render('_search', ['model' => $searchModel]); ?>

    <?= GridView::widget([
        'dataProvider' => $dataProvider,
            'toolbar'=> [
                ['content'=>
                    Html::a('Refresh', [''],
                    ['data-pjax'=>1, 'class'=>'btn btn-info', 'title'=>'Reset Grid']).
                    '{toggleData}'.
                    '{export}'
                ],
            ],          
            'striped' => true,
            'condensed' => true,
            'responsive' => true,          
            'panel' => [
                'type' => 'primary',
                'heading' => '<i class="glyphicon glyphicon-list"></i> สถานตรวจสภาพรถ (ตรอ.) ',
               // 'before'=>'<em>* Resize table columns just like a spreadsheet by dragging the column edges.</em>',
                        '<div class="clearfix"></div>',
            ],
        'columns' => [
            ['class' => 'yii\grid\SerialColumn'],

            'id',
            'name',
            'lat',
            'lng',
            'addr',
            //'tambon',
            //'amphur',
            //'province',
            //'province_ab',
            //'loc_code',
            //'tel',
            'type_check',
            //'permit_name:ntext',
            [
                'class' => ActionColumn::className(),
                'urlCreator' => function ($action, InspectionLocation $model, $key, $index, $column) {
                    return Url::toRoute([$action, 'id' => $model->id]);
                 }
            ],
        ],
    ]); ?>


</div>
