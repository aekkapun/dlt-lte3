<?php

use app\models\VehicleInspection;
use yii\helpers\Html;
use yii\widgets\ActiveForm;
use yii\helpers\ArrayHelper;
use kartik\select2\Select2;
/* @var $this yii\web\View */
/* @var $model app\models\UserSearch */
/* @var $form yii\widgets\ActiveForm */
?>

<div class="user-search">

    <?php $form = ActiveForm::begin([
        'action' => ['index'],
        'method' => 'get',
        'options' => [
            'data-pjax' => 1
        ],
    ]); ?>
    <div class="card">
        <div class="card-body">
           <div class="row">
               <div class="col-md-3">
                   <?= $form->field($model, 'name') ?>
               </div>
               <div class="col-md-3">
                   <?= $form->field($model, 'lic_no') ?>
               </div>
			                  <div class="col-md-3">
                   <?= $form->field($model, 'google_place') ?>
               </div>
               <div class="col-md-3">
                   <?php /*
                   $pdrb = VehicleInspection::find()
                       ->select('province_ab')
                       ->groupBy('province_ab')
                       ->all();
                   $listData=ArrayHelper::map($pdrb,'province_ab','province_ab');
                   echo $form->field($model, 'province_ab')->widget(Select2::classname(), [
                       'data' =>ArrayHelper::map($pdrb,'province_ab','province_ab'),
                       'options' => ['placeholder' => 'เลือก จังหวัด...',
                           // 'id' => 'ddl-province'
                       ],
                       'pluginOptions' => [
                           'allowClear' => true
                       ],
                   ])->label('จังหวัด'); 
				   */
                   ?>
               </div>
               <div class="col-md-3">
                   <label></label>
                   <div class="form-group">
                       <?= Html::submitButton('<i class="fa fa-search" aria-hidden="true"></i> ค้นหา', ['class' => 'btn btn-primary']) ?>
                       <?= Html::a('<i class="fa fa-undo" aria-hidden="true"></i> Reset', ['index'], ['class' => 'btn btn-warning']) ?>
                   </div>

               </div>
           </div>
        </div>
    </div>
    <?php ActiveForm::end(); ?>

</div>
