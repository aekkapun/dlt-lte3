<script setup lang="ts">
/**
 * พื้นหลังหน้าเข้าสู่ระบบและหน้ายืนยันตัวตนสองขั้นตอน — ตามอัตลักษณ์องค์กร DLT
 *
 * - ม่วง #6D28D9 เป็นพื้นหลัก ไล่เฉดเข้มขึ้นด้านล่าง
 * - ลาย grid (Digital Innovation) จางลงตรงกลางเพื่อไม่รบกวนกล่องฟอร์ม
 * - เส้นทางและหมุดแผนที่สื่อถึงการค้นหาสถานตรวจสภาพรถ
 * - แถบโค้งม่วง แดง เหลือง ด้านล่าง (curve banner ของกรม)
 * - Animation: เส้นทางเคลื่อนไหว, หมุดเด้ง, glow หายใจ, particles ลอย
 *
 * วาดด้วย CSS และ SVG ทั้งหมด ไม่โหลดรูปจากภายนอก · ตกแต่งอย่างเดียว ซ่อนจาก screen reader
 */
</script>

<template>
  <div class="auth-bg" aria-hidden="true">
    <div class="auth-bg__glow auth-bg__glow--red" />
    <div class="auth-bg__glow auth-bg__glow--yellow" />
    <div class="auth-bg__glow auth-bg__glow--purple" />
    <div class="auth-bg__grid" />

    <!-- อนุภาคลอย -->
    <div class="auth-bg__particles">
      <span v-for="i in 12" :key="i" class="particle" :class="`particle--${i}`" />
    </div>

    <svg class="auth-bg__routes" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <!-- เส้นทาง — มี animation dash เคลื่อนไหว -->
      <path
        d="M-40 640 C 180 560, 260 380, 470 360 S 760 470, 930 300 S 1250 120, 1480 170"
        class="route route--main"
      />
      <path
        d="M-40 640 C 180 560, 260 380, 470 360 S 760 470, 930 300 S 1250 120, 1480 170"
        class="route route--glow"
      />
      <path d="M-40 250 C 160 300, 300 160, 520 190 S 840 90, 1000 -20" class="route route--secondary" />
      <path d="M760 940 C 820 760, 1020 700, 1140 560 S 1340 420, 1480 470" class="route route--secondary" />
      <path d="M-20 820 C 200 740, 400 780, 600 700 S 900 640, 1100 680 S 1360 600, 1460 540" class="route route--faint" />

      <!-- หมุดแผนที่ — มี animation เด้งและ pulse -->
      <g class="pin pin--hero" transform="translate(470 360)">
        <circle r="32" class="pin__pulse" />
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot pin__dot--red" />
      </g>
      <g class="pin pin--md" transform="translate(930 300) scale(0.75)">
        <circle r="30" class="pin__pulse" />
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>
      <g class="pin pin--sm" transform="translate(1140 560) scale(0.65)">
        <circle r="28" class="pin__pulse" />
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot" />
      </g>
      <g class="pin pin--sm" transform="translate(180 262) scale(0.6)">
        <circle r="28" class="pin__pulse" />
        <circle r="26" class="pin__halo" />
        <path d="M0 0 C -16 -22, -18 -30, -18 -38 A 18 18 0 1 1 18 -38 C 18 -30, 16 -22, 0 0 Z" class="pin__body" />
        <circle cy="-38" r="7" class="pin__dot pin__dot--yellow" />
      </g>

      <!-- บล็อกสี่เหลี่ยมหลากสีแบบ pixel ของกรม — มี animation fade -->
      <g class="blocks">
        <rect x="1236" y="96" width="22" height="22" fill="#ffde17" class="block block--1" />
        <rect x="1262" y="96" width="22" height="22" fill="#ffffff" opacity="0.35" class="block block--2" />
        <rect x="1262" y="122" width="22" height="22" fill="#ed1c24" class="block block--3" />
        <rect x="1288" y="122" width="22" height="22" fill="#ffffff" opacity="0.2" class="block block--4" />
        <rect x="1236" y="122" width="22" height="22" fill="#6d28d9" opacity="0.5" class="block block--5" />
        <rect x="120" y="700" width="18" height="18" fill="#ffffff" opacity="0.3" class="block block--6" />
        <rect x="142" y="700" width="18" height="18" fill="#ffde17" class="block block--7" />
        <rect x="142" y="722" width="18" height="18" fill="#ed1c24" opacity="0.9" class="block block--8" />
        <rect x="120" y="722" width="18" height="18" fill="#6d28d9" opacity="0.4" class="block block--9" />
      </g>
    </svg>

    <!-- แถบโค้งด้านล่าง ม่วง แดง เหลือง — มี parallax เบา ๆ -->
    <svg class="auth-bg__curve" viewBox="0 0 1440 180" preserveAspectRatio="none">
      <path d="M0 80 C 360 10, 900 140, 1440 40 L1440 180 L0 180 Z" fill="#ffde17" opacity="0.9" />
      <path d="M0 100 C 380 40, 920 160, 1440 65 L1440 180 L0 180 Z" fill="#ed1c24" />
      <path d="M0 125 C 400 70, 940 180, 1440 95 L1440 180 L0 180 Z" fill="#3b0f86" />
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

/* ─── Grid ─── */
.auth-bg__grid {
  position: absolute;
  inset: 0;
  background-image: repeating-conic-gradient(rgb(255 255 255 / 0.06) 0% 25%, transparent 0% 50%);
  background-size: 32px 32px;
  mask-image: radial-gradient(ellipse 55% 60% at 50% 45%, transparent 0%, #000 100%);
  animation: grid-fade-in 2s ease-out both;
}

@keyframes grid-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ─── Glow (หายใจ) ─── */
.auth-bg__glow {
  position: absolute;
  border-radius: 9999px;
  filter: blur(90px);
}

.auth-bg__glow--red {
  width: 38rem;
  height: 38rem;
  left: -12rem;
  bottom: -10rem;
  background: #ed1c24;
  opacity: 0.3;
  animation: glow-breathe 6s ease-in-out infinite alternate;
}

.auth-bg__glow--yellow {
  width: 28rem;
  height: 28rem;
  right: -8rem;
  top: -8rem;
  background: #ffde17;
  opacity: 0.15;
  animation: glow-breathe 8s ease-in-out 1s infinite alternate;
}

.auth-bg__glow--purple {
  width: 24rem;
  height: 24rem;
  left: 50%;
  top: 15%;
  transform: translateX(-50%);
  background: #a78bfa;
  opacity: 0.12;
  animation: glow-breathe 7s ease-in-out 2s infinite alternate;
}

@keyframes glow-breathe {
  from { opacity: var(--glow-min, 0.1); transform: translateX(var(--tx, 0)) scale(1); }
  to { opacity: var(--glow-max, 0.3); transform: translateX(var(--tx, 0)) scale(1.15); }
}

.auth-bg__glow--red { --glow-min: 0.2; --glow-max: 0.38; }
.auth-bg__glow--yellow { --glow-min: 0.1; --glow-max: 0.22; }
.auth-bg__glow--purple { --glow-min: 0.08; --glow-max: 0.18; --tx: -50%; }

/* ─── Particles ─── */
.auth-bg__particles {
  position: absolute;
  inset: 0;
}

.particle {
  position: absolute;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.4);
  animation: particle-float 20s linear infinite;
}

.particle--1 { left: 10%; top: 20%; animation-duration: 18s; animation-delay: 0s; }
.particle--2 { left: 25%; top: 70%; animation-duration: 22s; animation-delay: -3s; width: 2px; height: 2px; }
.particle--3 { left: 75%; top: 15%; animation-duration: 25s; animation-delay: -7s; }
.particle--4 { left: 85%; top: 60%; animation-duration: 19s; animation-delay: -2s; width: 4px; height: 4px; background: rgb(255 222 23 / 0.3); }
.particle--5 { left: 50%; top: 80%; animation-duration: 24s; animation-delay: -10s; width: 2px; height: 2px; }
.particle--6 { left: 15%; top: 50%; animation-duration: 21s; animation-delay: -5s; }
.particle--7 { left: 60%; top: 30%; animation-duration: 17s; animation-delay: -8s; background: rgb(237 28 36 / 0.25); width: 4px; height: 4px; }
.particle--8 { left: 90%; top: 40%; animation-duration: 23s; animation-delay: -12s; width: 2px; height: 2px; }
.particle--9 { left: 35%; top: 10%; animation-duration: 20s; animation-delay: -4s; }
.particle--10 { left: 45%; top: 55%; animation-duration: 26s; animation-delay: -15s; width: 2px; height: 2px; }
.particle--11 { left: 70%; top: 75%; animation-duration: 18s; animation-delay: -6s; background: rgb(255 222 23 / 0.2); }
.particle--12 { left: 5%; top: 85%; animation-duration: 22s; animation-delay: -9s; }

@keyframes particle-float {
  0% { transform: translateY(0) translateX(0); opacity: 0; }
  10% { opacity: 0.6; }
  90% { opacity: 0.6; }
  100% { transform: translateY(-100vh) translateX(40px); opacity: 0; }
}

/* ─── Routes (เส้นทาง) ─── */
.auth-bg__routes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.route {
  fill: none;
  stroke: rgb(255 255 255 / 0.15);
  stroke-width: 2;
  stroke-dasharray: 2 12;
  stroke-linecap: round;
}

.route--main {
  stroke: rgb(255 255 255 / 0.3);
  stroke-width: 4;
  stroke-dasharray: 8 20;
  animation: route-flow 12s linear infinite;
}

.route--glow {
  stroke: rgb(255 255 255 / 0.08);
  stroke-width: 12;
  stroke-dasharray: 8 20;
  filter: blur(4px);
  animation: route-flow 12s linear infinite;
}

.route--secondary {
  stroke: rgb(255 255 255 / 0.12);
  stroke-width: 2;
  stroke-dasharray: 4 16;
  animation: route-flow 18s linear infinite reverse;
}

.route--faint {
  stroke: rgb(255 255 255 / 0.07);
  stroke-width: 1.5;
  stroke-dasharray: 3 18;
  animation: route-flow 24s linear infinite;
}

@keyframes route-flow {
  to { stroke-dashoffset: -200; }
}

/* ─── Pins (หมุด) ─── */
.pin {
  animation: pin-drop 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.pin--hero { animation-delay: 0.3s; }
.pin--md { animation-delay: 0.6s; }
.pin--sm { animation-delay: 0.9s; }

@keyframes pin-drop {
  from { transform: translate(var(--tw-translate-x, 0), var(--tw-translate-y, 0)) scale(var(--tw-scale, 1)) translateY(-60px); opacity: 0; }
  to { transform: translate(var(--tw-translate-x, 0), var(--tw-translate-y, 0)) scale(var(--tw-scale, 1)); opacity: 1; }
}

/* SVG transform ไม่ใช้ CSS variables ของ Tailwind — override ด้วย attribute */
.pin--hero { animation-name: pin-drop-hero; }
.pin--md { animation-name: pin-drop-md; }
.pin--sm:nth-of-type(3) { animation-name: pin-drop-sm1; animation-delay: 0.9s; }
.pin--sm:nth-of-type(4) { animation-name: pin-drop-sm2; animation-delay: 1.1s; }

@keyframes pin-drop-hero {
  from { transform: translate(470px, 300px) scale(1); opacity: 0; }
  to { transform: translate(470px, 360px) scale(1); opacity: 1; }
}

@keyframes pin-drop-md {
  from { transform: translate(930px, 240px) scale(0.75); opacity: 0; }
  to { transform: translate(930px, 300px) scale(0.75); opacity: 1; }
}

@keyframes pin-drop-sm1 {
  from { transform: translate(1140px, 500px) scale(0.65); opacity: 0; }
  to { transform: translate(1140px, 560px) scale(0.65); opacity: 1; }
}

@keyframes pin-drop-sm2 {
  from { transform: translate(180px, 202px) scale(0.6); opacity: 0; }
  to { transform: translate(180px, 262px) scale(0.6); opacity: 1; }
}

.pin__pulse {
  fill: rgb(255 255 255 / 0);
  stroke: rgb(255 255 255 / 0.25);
  stroke-width: 2;
  animation: pulse-ring 3s ease-out infinite;
}

.pin--hero .pin__pulse { animation-delay: 1.1s; }
.pin--md .pin__pulse { animation-delay: 1.6s; }
.pin--sm .pin__pulse { animation-delay: 2.1s; }

@keyframes pulse-ring {
  0% { r: 26; stroke-opacity: 0.3; stroke-width: 2; }
  100% { r: 50; stroke-opacity: 0; stroke-width: 0; }
}

.pin__halo {
  fill: rgb(255 255 255 / 0.1);
}

.pin__body {
  fill: #ffffff;
  filter: drop-shadow(0 6px 12px rgb(0 0 0 / 0.3));
}

.pin--sm .pin__body,
.pin--md .pin__body {
  fill: rgb(255 255 255 / 0.9);
}

.pin__dot {
  fill: #6d28d9;
}

.pin__dot--red {
  fill: #ed1c24;
}

.pin__dot--yellow {
  fill: #ffde17;
}

/* ─── Blocks (pixel) ─── */
.block {
  animation: block-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.block--1 { animation-delay: 1.2s; }
.block--2 { animation-delay: 1.35s; }
.block--3 { animation-delay: 1.5s; }
.block--4 { animation-delay: 1.65s; }
.block--5 { animation-delay: 1.8s; }
.block--6 { animation-delay: 1.4s; }
.block--7 { animation-delay: 1.55s; }
.block--8 { animation-delay: 1.7s; }
.block--9 { animation-delay: 1.85s; }

@keyframes block-pop {
  from { transform: scale(0); opacity: 0; }
  to { transform: scale(1); }
}

/* ─── Curve (แถบด้านล่าง) ─── */
.auth-bg__curve {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: clamp(60px, 12vh, 140px);
  animation: curve-rise 1.2s ease-out 0.5s both;
}

@keyframes curve-rise {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

/* ─── Responsive ─── */
@media (max-width: 640px) {
  .pin--sm,
  .pin--md,
  .blocks {
    display: none;
  }

  .auth-bg__glow--red {
    width: 22rem;
    height: 22rem;
  }

  .auth-bg__glow--purple {
    display: none;
  }

  .particle:nth-child(n+7) {
    display: none;
  }
}

/* ลดการเคลื่อนไหวสำหรับผู้ใช้ที่ต้องการ */
@media (prefers-reduced-motion: reduce) {
  .auth-bg__glow,
  .route,
  .route--main,
  .route--glow,
  .route--secondary,
  .route--faint,
  .pin__pulse,
  .particle {
    animation: none !important;
  }

  .pin,
  .block,
  .auth-bg__curve,
  .auth-bg__grid {
    animation-duration: 0.01ms !important;
  }
}
</style>
