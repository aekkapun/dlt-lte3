<template>
  <!-- หน้าเข้าสู่ระบบและยืนยันตัวตน — พื้นหลังตามอัตลักษณ์ DLT อยู่ชั้นล่าง เนื้อหาอยู่ชั้นบน -->
  <div class="relative min-h-dvh bg-[#5b21b6]">
    <AuthBackground />
    <div class="relative z-10">
      <slot />
    </div>
  </div>
</template>
