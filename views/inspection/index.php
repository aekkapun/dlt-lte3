<?php
use yii\helpers\Url;
use yii\helpers\Html;
use yii\bootstrap4\Modal;
use kartik\grid\GridView;
use hoaaah\ajaxcrud\CrudAsset; 
use hoaaah\ajaxcrud\BulkButtonWidget;

/* @var $this yii\web\View */
/* @var $searchModel app\models\VehicleInspectionSearch */
/* @var $dataProvider yii\data\ActiveDataProvider */

$this->title = 'สถานตรวจสภาพรถ (ตรอ.) ';
$this->params['breadcrumbs'][] = $this->title;

CrudAsset::register($this);

?>
<div class="vehicle-inspection-index">
    <?php  echo $this->render('_search', ['model' => $searchModel]); ?>
	  <?= Html::a('เพิ่ม สถานตรวจสภาพรถ (ตรอ.) ', ['create'], ['class' => 'btn btn-success']) ?><hr/>
    <div id="ajaxCrudDatatable">
        <?=GridView::widget([
            'id'=>'crud-datatable',
            'dataProvider' => $dataProvider,
            'filterModel' => $searchModel,
            'formatter' => ['class' => 'yii\i18n\Formatter','nullDisplay' => '-'],
            'responsive' => true,
            'responsiveWrap' => false,
            'striped' => true,
            'pjax'=>true,
            'columns' => require(__DIR__.'/_columns.php'),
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
            ]
        ])?>
    </div>
</div>
<?php Modal::begin([
    "id"=>"ajaxCrudModal",
    'size' => 'modal-xl',
    "footer"=>"",// always need it for jquery plugin
])?>
<?php Modal::end(); ?>
