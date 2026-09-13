<script setup lang="ts">
/**
 * พื้นหลังหน้าเข้าสู่ระบบและหน้ายืนยันตัวตนสองขั้นตอน — ตามอัตลักษณ์องค์กร DLT
 *
 * - ม่วง #6D28D9 เป็นพื้นหลัก ไล่เฉดเข้มขึ้นด้านล่าง
 * - ลาย grid (Digital Innovation) จางลงตรงกลางเพื่อไม่รบกวนกล่องฟอร์ม
 * - เส้นทางและหมุดแผนที่สื่อถึงการค้นหาสถานตรวจสภาพรถ
 * - แถบโค้งม่วง แดง เหลือง ด้านล่าง (curve banner ของกรม)
 *
 * วาดด้วย CSS และ SVG ทั้งหมด ไม่โหลดรูปจากภายนอก · ตกแต่งอย่างเดียว ซ่อนจาก screen reader
 */
</script>

<template>
  <div class="auth-bg" aria-hidden="true">
    <div class="auth-bg__glow auth-bg__glow--red" />
    <div class="auth-bg__glow auth-bg__glow--yellow" />
    <div class="auth-bg__grid" />

    <svg class="auth-bg__routes" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <!-- เส้นทาง -->
      <path
        d="M-40 640 C 180 560, 260 380, 470 360 S 760 470, 930 300 S 1250 120, 1480 170"
        class="route route--main"
      />
      <path d="M-40 250 C 160 300, 300 160, 520 190 S 840 90, 1000 -20" class="route" />
      <path d="M760 940 C 820 760, 1020 700, 1140 560 S 1340 420, 1480 470" class="route" />

      <!-- หมุดแผนที่ -->
      <g class="pin" transform="translate(470 360)">
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>
      <g class="pin pin--sm" transform="translate(930 300) scale(0.75)">
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>
      <g class="pin pin--sm" transform="translate(1140 560) scale(0.65)">
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>
      <g class="pin pin--sm" transform="translate(180 262) scale(0.6)">
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>

      <!-- บล็อกสี่เหลี่ยมหลากสีแบบ pixel ของกรม -->
      <g class="blocks">
        <rect x="1236" y="96" width="22" height="22" fill="#ffde17" />
        <rect x="1262" y="96" width="22" height="22" fill="#ffffff" opacity="0.35" />
        <rect x="1262" y="122" width="22" height="22" fill="#ed1c24" />
        <rect x="1288" y="122" width="22" height="22" fill="#ffffff" opacity="0.2" />
        <rect x="120" y="700" width="18" height="18" fill="#ffffff" opacity="0.3" />
        <rect x="142" y="700" width="18" height="18" fill="#ffde17" />
        <rect x="142" y="722" width="18" height="18" fill="#ed1c24" opacity="0.9" />
      </g>
    </svg>

    <!-- แถบโค้งด้านล่าง ม่วง แดง เหลือง -->
    <svg class="auth-bg__curve" viewBox="0 0 1440 160" preserveAspectRatio="none">
      <path d="M0 96 C 360 30, 900 150, 1440 60 L1440 160 L0 160 Z" fill="#ffde17" />
      <path d="M0 112 C 380 52, 920 168, 1440 82 L1440 160 L0 160 Z" fill="#ed1c24" />
      <path d="M0 128 C 400 76, 940 184, 1440 104 L1440 160 L0 160 Z" fill="#3b0f86" />
    </svg>
  </div>
</template>

<style scoped>
.auth-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(120% 90% at 50% 0%, #7c3aed 0%, transparent 60%),
    linear-gradient(160deg, #6d28d9 0%, #5b21b6 45%, #3b0f86 100%);
}

.auth-bg__grid {
  position: absolute;
  inset: 0;
  background-image: repeating-conic-gradient(rgb(255 255 255 / 0.07) 0% 25%, transparent 0% 50%);
  background-size: 32px 32px;
  /* จางตรงกลางที่กล่องฟอร์มวางอยู่ ชัดขึ้นที่ขอบจอ */
  mask-image: radial-gradient(ellipse 55% 60% at 50% 45%, transparent 0%, #000 100%);
}

.auth-bg__glow {
  position: absolute;
  border-radius: 9999px;
  filter: blur(90px);
}

.auth-bg__glow--red {
  width: 36rem;
  height: 36rem;
  left: -12rem;
  bottom: -10rem;
  background: #ed1c24;
  opacity: 0.35;
}

.auth-bg__glow--yellow {
  width: 26rem;
  height: 26rem;
  right: -8rem;
  top: -8rem;
  background: #ffde17;
  opacity: 0.18;
}

.auth-bg__routes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.route {
  fill: none;
  stroke: rgb(255 255 255 / 0.18);
  stroke-width: 2;
  stroke-dasharray: 2 12;
  stroke-linecap: round;
}

.route--main {
  stroke: rgb(255 255 255 / 0.32);
  stroke-width: 4;
  stroke-dasharray: 3 14;
}

.pin__halo {
  fill: rgb(255 255 255 / 0.12);
}

.pin__body {
  fill: #ffffff;
  filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.25));
}

.pin__dot {
  fill: #6d28d9;
}

.pin--sm .pin__body {
  fill: rgb(255 255 255 / 0.85);
}

.pin:first-of-type .pin__dot {
  fill: #ed1c24;
}

.auth-bg__curve {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: clamp(56px, 11vh, 120px);
}

/* จอเล็ก: ลดของตกแต่งให้ฟอร์มอ่านง่าย */
@media (max-width: 640px) {
  .pin--sm,
  .blocks {
    display: none;
  }

  .auth-bg__glow--red {
    width: 22rem;
    height: 22rem;
  }
}
</style>
