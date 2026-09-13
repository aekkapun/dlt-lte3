<?php

namespace app\models;

use Yii;

/**
 * This is the model class for table "inspection_location".
 *
 * @property int $id
 * @property string|null $lic_no
 * @property string|null $exp_date
 * @property string|null $exp_year
 * @property string|null $exp_re
 * @property string|null $name
 * @property float|null $lat
 * @property float|null $lng
 * @property string|null $addr
 * @property string|null $tambon
 * @property string|null $amphur
 * @property string|null $province
 * @property string|null $province_ab
 * @property string $loc_code
 * @property string|null $tel
 * @property string|null $type_check
 * @property string|null $permit_name
 * @property string|null $photos
 * @property string|null $coordinates
 */
class MapLocation extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    public static function tableName()
    {
        return 'inspection_location';
    }

    /**
     * {@inheritdoc}
     */
    public function rules()
    {
        return [
            [['lat', 'lng'], 'number'],
            [['loc_code'], 'required'],
            [['permit_name', 'coordinates'], 'string'],
            [['lic_no', 'exp_date', 'tambon', 'amphur', 'province', 'province_ab', 'tel', 'type_check'], 'string', 'max' => 120],
            [['exp_year', 'exp_re'], 'string', 'max' => 50],
            [['name', 'addr', 'photos','google_place'], 'string', 'max' => 255],
            [['loc_code'], 'string', 'max' => 10],
        ];
    }

    /**
     * {@inheritdoc}
     */
    public function attributeLabels()
    {
        return [
            'id' => 'ID',
            'lic_no' => 'Lic No',
            'exp_date' => 'Exp Date',
            'exp_year' => 'Exp Year',
            'exp_re' => 'Exp Re',
            'name' => 'Name',
            'lat' => 'Lat',
            'lng' => 'Lng',
            'addr' => 'Addr',
            'tambon' => 'Tambon',
            'amphur' => 'Amphur',
            'province' => 'Province',
			'google_place'=>'google place',
            'province_ab' => 'Province Ab',
            'loc_code' => 'Loc Code',
            'tel' => 'Tel',
            'type_check' => 'Type Check',
            'permit_name' => 'Permit Name',
            'photos' => 'Photos',
            'coordinates' => 'Coordinates',
        ];
    }
}
