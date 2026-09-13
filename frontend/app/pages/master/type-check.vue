<script setup lang="ts">
/**
 * M-1 — แทน `views/type-check/index.php` + TypeCheckController
 * หัวเรื่องคงข้อความเดิมจาก views/type-check/index.php:13
 */
useHead({ title: 'ประเภทรถที่รับตรวจสภาพ' })
</script>

<template>
  <MasterCodePage
    panel-id="type-check"
    endpoint="/api/type-checks"
    label="ประเภทรถที่รับตรวจสภาพ"
    heading="ประเภท การอนุญาตให้ตรวจสภาพรถตามประเภทและขนาดน้ำหนัก"
    icon="i-lucide-car-front"
  />
</template>
