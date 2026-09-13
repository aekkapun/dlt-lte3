<?php

namespace app\models;

use Yii;

/**
 * This is the model class for table "vehicle_inspection".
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
 * @property string|null $tel
 * @property string|null $type_check
 * @property string|null $permit_name
 */
class VehicleInspection extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    public static function tableName()
    {
        return 'vehicle_inspection';
    }

    /**
     * {@inheritdoc}
     */
    public function rules()
    {
        return [
            [['lat', 'lng'], 'number'],
            [['permit_name'], 'string'],
            [['lic_no', 'exp_date', 'tambon', 'amphur', 'province', 'province_ab', 'tel', 'type_check'], 'string', 'max' => 120],
            [['exp_year', 'exp_re','status'], 'string', 'max' => 50],
            [['name', 'addr','open_time' ], 'string', 'max' => 255],
        ];
    }

  public function getAddress()
  {
      return @$this->addr .''.@$this->tambon.' '.@$this->province.' | โทร : '.@$this->tel.' |'.$this->province_ab;
  }
    public function attributeLabels()
    {
        return [
            'id' => 'ID',
            'lic_no' => 'เลขที่ใบอนุญาต',
            'exp_date' => 'สิ้นอายุ',
            'exp_year' => 'ปีสิ้นอายุ',
            'exp_re' => 'ต่ออายุฯ',
            'name' => 'สถานตรวจสภาพรถ',
            'lat' => 'Lat',
            'lng' => 'Long',
            'addr' => 'ที่อยู่',
            'tambon' => 'ตำบล/แขวง',
            'amphur' => 'อำเภอ',
            'province' => 'จังหวัด',
            'province_ab' => 'เขตที่รับผิดชอบ',
            'tel' => 'Tel',
            'type_check' => 'ประเภทที่ตรวจ',
            'permit_name' => 'ผู้ได้รับใบอนุญาต',
			'open_time' => 'เปิดบริการ',
            'status'=>'สถานะ'
        ];
    }
}
