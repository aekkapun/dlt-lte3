<?php

namespace app\models;

use Yii;

/**
 * This is the model class for table "type_check".
 *
 * @property int $id
 * @property int|null $code
 * @property string|null $desc
 */
class TypeCheck extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    public static function tableName()
    {
        return 'type_check';
    }

    /**
     * {@inheritdoc}
     */
    public function rules()
    {
        return [
            [['code'], 'integer'],
            [['desc'], 'string', 'max' => 255],
        ];
    }

    /**
     * {@inheritdoc}
     */
    public function attributeLabels()
    {
        return [
            'id' => 'ID',
            'code' => 'Code',
            'desc' => 'Desc',
        ];
    }
}
