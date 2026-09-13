<?php

namespace app\models;

use Yii;

/**
 * This is the model class for table "tabt_location".
 *
 * @property int $ID
 * @property string $LOC_CODE
 * @property string $LOC_DESC
 * @property string|null $LOC_ABREV
 * @property string|null $LOC_ENG_DESC
 * @property string|null $LOC_ABREV_ENG
 * @property string|null $REGION_CODE
 * @property string|null $OLD_REGION_CODE
 * @property string|null $CUSTOM_CODE
 * @property string|null $RESP_OFF_LOC_CODE
 * @property string|null $ZIP_CODE
 * @property string|null $LOC_FLAG
 * @property string|null $MOI_LOC_CODE
 * @property string|null $CREATE_TIME
 * @property string|null $CREATE_USER_ID
 * @property string|null $LAST_UPD_TIME
 * @property string|null $LAST_UPD_USER_ID
 * @property string|null $LOC_FULL_DESC
 * @property string|null $CANC_FLAG
 * @property string|null $LOC_FULL_DESC_REVERSE
 * @property string|null $LOC_DESC_AMPHUR
 * @property string|null $LOC_DESC_PROVINCE
 * @property string|null $LOC_ENG_DESC_AMPHUR
 * @property string|null $LOC_ENG_DESC_PROVINCE
 * @property string|null $KING_AMPHUR_FLAG
 * @property string|null $TRS_REGION_CODE
 * @property string|null $MOI_LOC_DESC_AMPHUR
 */
class TabtLocation extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    public static function tableName()
    {
        return 'tabt_location';
    }

    /**
     * {@inheritdoc}
     */
    public function rules()
    {
        return [
            [['LOC_CODE', 'LOC_DESC'], 'required'],
            [['LOC_CODE'], 'string', 'max' => 7],
            [['LOC_DESC', 'LOC_ENG_DESC', 'LOC_DESC_AMPHUR', 'LOC_DESC_PROVINCE', 'LOC_ENG_DESC_AMPHUR', 'LOC_ENG_DESC_PROVINCE', 'MOI_LOC_DESC_AMPHUR'], 'string', 'max' => 25],
            [['LOC_ABREV', 'CUSTOM_CODE'], 'string', 'max' => 2],
            [['LOC_ABREV_ENG'], 'string', 'max' => 3],
            [['REGION_CODE', 'OLD_REGION_CODE', 'LOC_FLAG', 'CANC_FLAG', 'KING_AMPHUR_FLAG', 'TRS_REGION_CODE'], 'string', 'max' => 1],
            [['RESP_OFF_LOC_CODE'], 'string', 'max' => 5],
            [['ZIP_CODE'], 'string', 'max' => 15],
            [['MOI_LOC_CODE'], 'string', 'max' => 8],
            [['CREATE_TIME', 'LAST_UPD_TIME', 'LOC_FULL_DESC', 'LOC_FULL_DESC_REVERSE'], 'string', 'max' => 100],
            [['CREATE_USER_ID', 'LAST_UPD_USER_ID'], 'string', 'max' => 20],
        ];
    }

    /**
     * {@inheritdoc}
     */
    public function attributeLabels()
    {
        return [
            'ID' => 'ID',
            'LOC_CODE' => 'Loc Code',
            'LOC_DESC' => 'Loc Desc',
            'LOC_ABREV' => 'Loc Abrev',
            'LOC_ENG_DESC' => 'Loc Eng Desc',
            'LOC_ABREV_ENG' => 'Loc Abrev Eng',
            'REGION_CODE' => 'Region Code',
            'OLD_REGION_CODE' => 'Old Region Code',
            'CUSTOM_CODE' => 'Custom Code',
            'RESP_OFF_LOC_CODE' => 'Resp Off Loc Code',
            'ZIP_CODE' => 'Zip Code',
            'LOC_FLAG' => 'Loc Flag',
            'MOI_LOC_CODE' => 'Moi Loc Code',
            'CREATE_TIME' => 'Create Time',
            'CREATE_USER_ID' => 'Create User ID',
            'LAST_UPD_TIME' => 'Last Upd Time',
            'LAST_UPD_USER_ID' => 'Last Upd User ID',
            'LOC_FULL_DESC' => 'Loc Full Desc',
            'CANC_FLAG' => 'Canc Flag',
            'LOC_FULL_DESC_REVERSE' => 'Loc Full Desc Reverse',
            'LOC_DESC_AMPHUR' => 'Loc Desc Amphur',
            'LOC_DESC_PROVINCE' => 'Loc Desc Province',
            'LOC_ENG_DESC_AMPHUR' => 'Loc Eng Desc Amphur',
            'LOC_ENG_DESC_PROVINCE' => 'Loc Eng Desc Province',
            'KING_AMPHUR_FLAG' => 'King Amphur Flag',
            'TRS_REGION_CODE' => 'Trs Region Code',
            'MOI_LOC_DESC_AMPHUR' => 'Moi Loc Desc Amphur',
        ];
    }
}
