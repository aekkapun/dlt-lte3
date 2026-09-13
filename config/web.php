<?php

require_once __DIR__ . '/env.php';

$params = require __DIR__ . '/params.php';
$db = require __DIR__ . '/db.php';

$config = [
    'id' => 'DLT_INSPECTION_LOCATOR',
    'basePath' => dirname(__DIR__),
    'bootstrap' => ['log'],
    'aliases' => [
        '@bower' => '@vendor/bower-asset',
        '@npm'   => '@vendor/npm-asset',
    ],
    'components' => [
        'request' => [
            // คีย์ต้องมาจาก environment เท่านั้น — ค่าที่เคย hardcode ไว้รั่วในประวัติ Git แล้ว
            // ใครที่มีคีย์นี้สามารถปลอม identity cookie เป็นผู้ใช้คนใดก็ได้ (Phase 0 SEC-3)
            'cookieValidationKey' => dlt_env('COOKIE_VALIDATION_KEY'),
        ],
        'assetManager' => [
            'bundles' => [
                'dosamigos\google\maps\MapAsset' => [
                    'options' => [
                        'key' => dlt_env('GOOGLE_MAPS_API_KEY', ''),
                        'language' => 'th',
                        'version' => '3.1.18'
                    ]
                ]
            ]
        ],
        'cache' => [
            'class' => 'yii\caching\FileCache',
        ],
        'user' => [
            'identityClass' => 'app\models\User',
            'enableAutoLogin' => true,
        ],
        'image' => [
            'class' => 'yii\image\ImageDriver',
            'driver' => 'GD',  //GD or Imagick
        ],
                'view' => [
            'theme' => [
                'pathMap' => [
                    '@app/views' => '@app/themes/adminlte/'
                ],
            ],
        ],
                'errorHandler' => [
            'errorAction' => 'site/error',
        ],
        'cache' => [
            'class' => 'yii\caching\FileCache',
        ],
                'user' => [
            'identityClass' => 'app\models\User',
            'enableAutoLogin' => true,
            'identityCookie' => [
                'name' => 'DLT_INSPECTION_LOCATOR', // unique for backend
            ],
        ],
        'image' => [
            'class' => 'yii\image\ImageDriver',
            'driver' => 'GD',  //GD or Imagick
        ],
        'authManager' => [
            'class' => 'yii\rbac\DbManager',
        ],
        'errorHandler' => [
            'errorAction' => 'site/error',
        ],
        'authManager' => [
            'class' => 'yii\rbac\DbManager', // or use 'yii\rbac\DbManager'
        ],
        'mailer' => [
            'class' => 'yii\swiftmailer\Mailer',
            // send all mails to a file by default. You have to set
            // 'useFileTransport' to false and configure transport
            // for the mailer to send real emails.
            'useFileTransport' => true,
        ],
        'log' => [
            'traceLevel' => YII_DEBUG ? 3 : 0,
            'targets' => [
                [
                    'class' => 'yii\log\FileTarget',
                    'levels' => ['error', 'warning'],
                ],
            ],
        ],
        'db' => $db,
        /*
        'urlManager' => [
            'enablePrettyUrl' => true,
            'showScriptName' => false,
            'rules' => [
            ],
        ],
        */
    ],
        'modules' => [
        // REST API สำหรับ Nuxt 4 (Phase 1 ของแผน migration)
        // ต้องกำหนด env DLT_API_JWT_SECRET ก่อนใช้งาน มิฉะนั้น endpoint จะโยน InvalidConfigException
        'api' => [
            'class' => 'app\modules\api\Module',
        ],
        'pdfjs' => [
            'class' => '\yii2assets\pdfjs\Module',
        ],
        'gridview' => [
            'class' => '\kartik\grid\Module'
        ],
        // ถอดโมดูล mdm/admin ออก (M-11)
        // โมดูลนี้ต้องใช้ตาราง auth_item, auth_item_child, auth_assignment, auth_rule
        // ซึ่งตรวจแล้วว่า **ไม่มีอยู่ในฐานข้อมูล** ทุกหน้าใต้ /admin จึงเปิดแล้ว error
        // การกำหนดสิทธิ์ย้ายไปที่ shared/rbac.ts + หน้า /master/users ของระบบ Nuxt แล้ว
        // 'admin' => ['class' => 'mdm\admin\Module', 'mainLayout' => '@app/themes/adminlte/layouts/main.php'],
        'redactor' => [
            'class' => 'yii\redactor\RedactorModule',
            'uploadDir' => '@webroot/news_upload',
            'uploadUrl' => '@web/news_upload',
            'imageAllowExtensions' => ['jpg', 'png', 'gif']
        ],
    ],
    'params' => $params,
];

if (YII_ENV_DEV) {
    // configuration adjustments for 'dev' environment
    $config['bootstrap'][] = 'debug';
    $config['modules']['debug'] = [
        'class' => 'yii\debug\Module',
        // uncomment the following to add your IP if you are not connecting from localhost.
       'allowedIPs' => ['127.0.0.1', '::1','172.20.46.91'],
    ];

    $config['bootstrap'][] = 'gii';
    $config['modules']['gii'] = [
        'class' => 'yii\gii\Module',
        // uncomment the following to add your IP if you are not connecting from localhost.
        'allowedIPs' => ['127.0.0.1', '::1','172.20.46.91'],
    ];
}

return $config;
