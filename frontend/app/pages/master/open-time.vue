<script setup lang="ts">
/**
 * M-2 — แทน `views/open-time/index.php` + OpenTimeController
 * ระบบเดิมใช้หัวเรื่องภาษาอังกฤษ 'Open Times' (views/open-time/index.php:13)
 * เปลี่ยนเป็นภาษาไทยให้สอดคล้องกับ label ที่ใช้จริงใน views/location/_form.php:70
 */
useHead({ title: 'วัน-เวลาทำการ' })
</script>

<template>
  <MasterCodePage
    panel-id="open-time"
    endpoint="/api/open-times"
    label="วัน-เวลาทำการ"
    heading="วัน-เวลาทำการ ของสถานตรวจสภาพรถ"
    icon="i-lucide-clock"
  />
</template>
