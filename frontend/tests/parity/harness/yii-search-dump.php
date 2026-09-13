<?php
/**
 * Harness สำหรับ contract test — เรียก TypeCheckSearch/OpenTimeSearch ของจริงในระบบ Yii2
 * แล้วพ่นผลลัพธ์เป็น JSON เพื่อให้ vitest เทียบกับผลจาก Nitro API
 *
 * ใช้:
 *   php yii-search-dump.php type_check '{"TypeCheckSearch":{"code":"1"},"page":1,"sort":"code"}' 20
 *   php yii-search-dump.php open_time  '{"OpenTimeSearch":{"desc":"จันทร์"}}' 20
 *
 * ผลลัพธ์: {"totalCount": N, "items": [{"id":..,"code":..,"desc":..}, ...]}
 *
 * หมายเหตุ: สคริปต์นี้อ่านอย่างเดียว ไม่แก้ไขข้อมูลใด ๆ
 */

$root = dirname(__DIR__, 4);

require $root . '/vendor/autoload.php';
require $root . '/vendor/yiisoft/yii2/Yii.php';

defined('YII_DEBUG') or define('YII_DEBUG', false);
defined('YII_ENV') or define('YII_ENV', 'prod');

$config = require $root . '/config/console.php';
new yii\console\Application($config);

$resource = isset($argv[1]) ? $argv[1] : 'type_check';
$paramsJson = isset($argv[2]) ? $argv[2] : '{}';
$pageSize = isset($argv[3]) ? (int) $argv[3] : 20;

$params = json_decode($paramsJson, true);

if (!is_array($params)) {
    fwrite(STDERR, "พารามิเตอร์ไม่ใช่ JSON ที่ถูกต้อง\n");
    exit(1);
}

switch ($resource) {
    case 'type_check':
        $searchModel = new app\models\TypeCheckSearch();
        break;
    case 'open_time':
        $searchModel = new app\models\OpenTimeSearch();
        break;
    case 'vehicle_inspection':
        $searchModel = new app\models\VehicleInspectionSearch();
        break;
    default:
        fwrite(STDERR, "ไม่รู้จัก resource: {$resource}\n");
        exit(1);
}

$dataProvider = $searchModel->search($params);
$dataProvider->pagination->pageSize = $pageSize;

$items = [];
foreach ($dataProvider->getModels() as $model) {
    if ($resource === 'vehicle_inspection') {
        $items[] = [
            'id' => (int) $model->id,
            'name' => $model->name,
            'lic_no' => $model->lic_no,
            'type_check' => $model->type_check,
            'province_ab' => $model->province_ab,
        ];
        continue;
    }

    $items[] = [
        'id' => (int) $model->id,
        'code' => $model->code === null ? null : (int) $model->code,
        'desc' => $model->desc,
    ];
}

echo json_encode([
    'totalCount' => (int) $dataProvider->getTotalCount(),
    'items' => $items,
    // เก็บ SQL ที่ Yii2 สร้างจริงไว้ช่วยวิเคราะห์เมื่อผลไม่ตรงกัน
    'sql' => $dataProvider->query->createCommand()->getRawSql(),
], JSON_UNESCAPED_UNICODE);
