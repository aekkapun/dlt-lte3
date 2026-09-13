<?php

use yii\widgets\DetailView;

/* @var $this yii\web\View */
/* @var $model app\models\TypeCheck */
?>
<div class="type-check-view">
 
    <?= DetailView::widget([
        'model' => $model,
        'attributes' => [
            'id',
            'code',
            'desc',
        ],
    ]) ?>

</div>
