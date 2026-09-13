<?php

use yii\widgets\DetailView;

/* @var $this yii\web\View */
/* @var $model app\models\OpenTime */
?>
<div class="open-time-view">
 
    <?= DetailView::widget([
        'model' => $model,
        'attributes' => [
            'id',
            'code',
            'desc',
        ],
    ]) ?>

</div>
