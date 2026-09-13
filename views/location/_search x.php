<?php

use yii\helpers\Html;
use yii\widgets\ActiveForm;

/** @var yii\web\View $this */
/** @var app\models\InspectionLocationSearch $model */
/** @var yii\widgets\ActiveForm $form */
?>

<div class="inspection-location-search">

    <?php $form = ActiveForm::begin([
        'action' => ['index'],
        'method' => 'get',
    ]); ?>

    <?= $form->field($model, 'id') ?>

    <?= $form->field($model, 'lic_no') ?>

    <?= $form->field($model, 'exp_date') ?>

    <?= $form->field($model, 'exp_year') ?>

    <?= $form->field($model, 'exp_re') ?>

    <?php // echo $form->field($model, 'name') ?>

    <?php // echo $form->field($model, 'lat') ?>

    <?php // echo $form->field($model, 'lng') ?>

    <?php // echo $form->field($model, 'addr') ?>

    <?php // echo $form->field($model, 'tambon') ?>

    <?php // echo $form->field($model, 'amphur') ?>

    <?php // echo $form->field($model, 'province') ?>

    <?php // echo $form->field($model, 'province_ab') ?>

    <?php // echo $form->field($model, 'loc_code') ?>

    <?php // echo $form->field($model, 'tel') ?>

    <?php // echo $form->field($model, 'type_check') ?>

    <?php // echo $form->field($model, 'permit_name') ?>

    <div class="form-group">
        <?= Html::submitButton('Search', ['class' => 'btn btn-primary']) ?>
        <?= Html::resetButton('Reset', ['class' => 'btn btn-outline-secondary']) ?>
    </div>

    <?php ActiveForm::end(); ?>

</div>
