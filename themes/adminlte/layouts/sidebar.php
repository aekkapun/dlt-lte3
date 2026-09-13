
<?php
/**
 * เมนูหลัก
 *
 * ปรับตาม M-12 — ตัดเมนูของโมดูล Helpdesk (แจ้งปัญหา / คู่มือ / รายงาน / ระบบต่างๆ / Line Token)
 * ออกทั้งหมด เพราะตารางของโมดูลนั้นไม่มีอยู่ในฐานข้อมูล ทุกเมนูจึงเปิดแล้ว error
 *
 * และตัดเมนู RBAC ที่ชี้ไปโมดูล mdm/admin (`/admin/assignment`, `/admin/role`, ...)
 * เพราะตาราง `auth_item`, `auth_item_child`, `auth_assignment`, `auth_rule` ไม่เคยถูกสร้าง
 * การกำหนดสิทธิ์ย้ายไปที่หน้า "ผู้ใช้และสิทธิ์" ของระบบ Nuxt แล้ว (M-11)
 */
?>
<aside class="main-sidebar elevation-4 sidebar-light-indigo">
    <!-- Brand Logo -->
    <a href="<?=\yii\helpers\Url::home()?>" class="brand-link">
        <img alt="" src="<?=Yii::getAlias('@web')?>/statics/img/logo.png" class="brand-image img-circle elevation-3">
        <span class="brand-text font-weight-light">กรมการขนส่งทางบก</span>
    </a>

    <!-- Sidebar -->
    <div class="sidebar">
        <!-- Sidebar user panel (optional) -->
        <div class="user-panel mt-3 pb-3 mb-3 d-flex">
            <div class="info">
                <a href="#" class="d-block text-center">ระบบแผนที่สถานตรวจสภาพรถ (ตรอ.) <br/>Inspection Locator</a>
            </div>
        </div>

        <!-- Sidebar Menu -->
        <nav class="mt-2">

            <?php
            echo \hail812\adminlte3\widgets\Menu::widget([
                'items' => [
                    ['label' => 'หน้าแรก', 'url' => ['site/admin'],'icon' => 'tachometer-alt','visible' => @Yii::$app->user->identity->role==99],
                    ['label' => 'หน้าแรก', 'url' => ['site/index'],'icon' => 'tachometer-alt','visible' => @Yii::$app->user->identity->role==10],
                    ['label' => 'สถานตรวจสภาพรถ', 'url' => ['inspection/index'],'icon' => 'fa fa-list-alt','visible' => @Yii::$app->user->identity->role==99],
					['label' => ' สำรวจ สถานตรวจสภาพรถ ', 'url' => ['location/index'],'icon' => 'fa fa-list-alt','visible' => @Yii::$app->user->identity->role==99],
                    ['label' => 'MAP สถานตรวจสภาพรถ', 'url' => ['inspection/all-map'],'icon' => 'fa fa-landmark','visible' => @Yii::$app->user->identity->role==99],
                    [
                        'label' => 'ข้อมูลตั้งต้น',
                        'iconClass' => 'nav-icon fa fa-cogs text-primary',
                        'items' => [
                            ['label' => 'ประเภทรถที่รับตรวจสภาพ', 'url' => ['/type-check/index'], 'iconStyle' => 'far',],
                            ['label' => 'วัน-เวลาทำการ', 'url' => ['/open-time/index'], 'iconStyle' => 'far',],
                            ['label' => 'ตั้งค่าระบบ', 'url' => ['/config/index'], 'iconStyle' => 'far',],
                        ],
                        'visible' => @Yii::$app->user->identity->role==99,
                    ],
                    [
                        'label' => 'ผู้ใช้งาน',
                        'iconClass' => 'nav-icon fa fa-users text-primary',
                        'items' => [
                            ['label' => 'รายชื่อผู้ใช้งาน', 'url' => ['/user-manager/index'], 'iconStyle' => 'far',],
                        ],
                        'visible' => @Yii::$app->user->identity->role==99,
                    ],
                ],
            ]);
            ?>
        </nav>
        <!-- /.sidebar-menu -->
    </div>
    <!-- /.sidebar -->
</aside>