<?php

namespace app\models;

use Yii;

/**
 * This is the model class for table "open_time".
 *
 * @property int $id
 * @property int|null $code
 * @property string|null $desc
 */
class OpenTime extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    public static function tableName()
    {
        return 'open_time';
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
