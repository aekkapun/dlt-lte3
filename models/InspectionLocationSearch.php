<?php

namespace app\models;

use yii\base\Model;
use yii\data\ActiveDataProvider;
use app\models\InspectionLocation;

/**
 * InspectionLocationSearch represents the model behind the search form of `app\models\InspectionLocation`.
 */
class InspectionLocationSearch extends InspectionLocation
{
    /**
     * {@inheritdoc}
     */
    public function rules()
    {
        return [
            [['id'], 'integer'],
            [['lic_no', 'exp_date', 'exp_year', 'exp_re', 'name', 'addr', 'tambon', 'amphur', 'province', 'province_ab', 'loc_code', 'tel', 'type_check', 'permit_name'], 'safe'],
            [['lat', 'lng'], 'number'],
        ];
    }

    /**
     * {@inheritdoc}
     */
    public function scenarios()
    {
        // bypass scenarios() implementation in the parent class
        return Model::scenarios();
    }

    /**
     * Creates data provider instance with search query applied
     *
     * @param array $params
     *
     * @return ActiveDataProvider
     */
    public function search($params)
    {
        $query = InspectionLocation::find();

        // add conditions that should always apply here

        $dataProvider = new ActiveDataProvider([
            'query' => $query,
        ]);

        $this->load($params);

        if (!$this->validate()) {
            // uncomment the following line if you do not want to return any records when validation fails
            // $query->where('0=1');
            return $dataProvider;
        }

        // grid filtering conditions
        $query->andFilterWhere([
            'id' => $this->id,
            'lat' => $this->lat,
            'lng' => $this->lng,
        ]);

        $query->andFilterWhere(['like', 'lic_no', $this->lic_no])
            ->andFilterWhere(['like', 'exp_date', $this->exp_date])
            ->andFilterWhere(['like', 'exp_year', $this->exp_year])
            ->andFilterWhere(['like', 'exp_re', $this->exp_re])
            ->andFilterWhere(['like', 'name', $this->name])
            ->andFilterWhere(['like', 'addr', $this->addr])
            ->andFilterWhere(['like', 'tambon', $this->tambon])
            ->andFilterWhere(['like', 'amphur', $this->amphur])
            ->andFilterWhere(['like', 'province', $this->province])
            ->andFilterWhere(['like', 'province_ab', $this->province_ab])
            ->andFilterWhere(['like', 'loc_code', $this->loc_code])
            ->andFilterWhere(['like', 'tel', $this->tel])
            ->andFilterWhere(['like', 'type_check', $this->type_check])
            ->andFilterWhere(['like', 'permit_name', $this->permit_name]);

        return $dataProvider;
    }
}
