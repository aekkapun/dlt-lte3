<?php

namespace app\models;

use Yii;
use yii\helpers\Url;
/**
 * This is the model class for table "inspection_location".
 *
 * @property int $id
 * @property string|null $lic_no
 * @property string|null $ref
 * @property string|null $exp_date
 * @property string|null $google_place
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
 */
class InspectionLocation extends \yii\db\ActiveRecord
{
    /**
     * {@inheritdoc}
     */
    const UPLOAD_FOLDER='photo';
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
            [['name', 'addr','loc_code','type_check','opentime','opentime_etc','google_place'], 'required'],
            [['permit_name'], 'string'],
            [['lic_no', 'exp_date', 'tambon', 'amphur', 'province', 'province_ab', 'tel', 'type_check'], 'string', 'max' => 120],
            [['exp_year', 'exp_re'], 'string', 'max' => 50],
            [['name', 'addr','photos','ref','google_place'], 'string', 'max' => 255],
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
            'ref'=>'ref',
            'lic_no' => 'Lic No',
            'exp_date' => 'Exp Date',
            'exp_year' => 'Exp Year',
            'exp_re' => 'Exp Re',
            'name' => 'ชื่อสถานตรวจสภาพรถ',
            'lat' => 'Lat',
            'lng' => 'Lng',
            'addr' => 'รายละเอียดที่ตั้ง ถนน ซอย',
            'tambon' => 'Tambon',
            'amphur' => 'Amphur',
            'province' => 'Province',
            'province_ab' => 'Province Ab',
            'loc_code' => ' ตำบล อำเภอ จังหวัด ',
            'tel' => 'Tel',
            'type_check' => ' ประเภทรถ ที่รับตรวจสภาพ ',
            'permit_name' => 'Permit Name',
            'photos'=>'Photo',
            'google_place'=>'google place',
            'coordinates'=>'coordinates',
            'opentime'=>' วัน-เวลาทำการ ',
            'opentime_etc'=>' วัน-เวลาทำการ เพิ่มเติม'
        ];
    }
    public function uploadMultiple($model,$attribute)
    {
        $photos  = UploadedFile::getInstances($model, $attribute);
        $path = $this->getUploadPath();
        if ($this->validate() && $photos !== null) {
            $filenames = [];
            foreach ($photos as $file) {
                $filename = md5($file->baseName.time()) . '.' . $file->extension;
                if($file->saveAs($path . $filename)){
                    $filenames[] = $filename;
                }
            }
            if($model->isNewRecord){
                return implode(',', $filenames);
            }else{
                return implode(',',(ArrayHelper::merge($filenames,$model->getOwnPhotosToArray())));
            }
        }

        return $model->isNewRecord ? false : $model->getOldAttribute($attribute);
    }
    public function getPhotosViewer(){
        $photos = $this->photos ? @explode(',',$this->photos) : [];
        $img = '';
        foreach ($photos as  $photo) {
            $img.= ' '.Html::img($this->getUploadUrl().$photo,['class'=>'img-thumbnail','style'=>'max-width:100px;']);
        }
        return $img;
    }

    public function getOwnPhotosToArray()
    {
        return $this->getOldAttribute('photos') ? @explode(',',$this->getOldAttribute('photos')) : [];
    }

    public static function getUploadPath(){
        return Yii::getAlias('@webroot').'/'.self::UPLOAD_FOLDER.'/';
    }

    public static function getUploadUrl(){
        return Url::base(true).'/'.self::UPLOAD_FOLDER.'/';
    }

    public function getThumbnails($ref,$event_name){
        $uploadFiles   = Uploads::find()->where(['ref'=>$ref])->all();
        $preview = [];
        foreach ($uploadFiles as $file) {
            $preview[] = [
                'url'=>self::getUploadUrl(true).$ref.'/'.$file->real_filename,
                'src'=>self::getUploadUrl(true).$ref.'/thumbnail/'.$file->real_filename,
            ];
        }
        return $preview;
    }
    public function getLocDesc(){
        return @$this->hasOne(TabtLocation::className(), ['LOC_CODE' => 'loc_code']);

    }
    public function getAddress(){
        return @$this->addr.' '.@$this->locDesc->LOC_FULL_DESC;
    }
    public function getTypeCheck(){
        return $this->hasOne(TypeCheck::className(), ['code' => 'type_check']);

    }
    public function getOpenTime(){
        return $this->hasOne(OpenTime::className(), ['code' => 'opentime']);

    }
    public function getOpenTimeEtc(){
        return @$this->openTime->desc.' '. @$this->opentime_etc;

    }

}
