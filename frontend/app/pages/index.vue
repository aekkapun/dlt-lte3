<script setup lang="ts">
import { PERMISSIONS } from '#shared/rbac'

/**
 * M-8 — หน้าหลัก / แดชบอร์ด
 *
 * แทน `SiteController::actionIndex()` + `actionAdmin()` และ `views/site/index-admin.php`
 * ตรรกะ redirect ตาม role ย้ายไปอยู่ที่ `app/middleware/auth.global.ts` แล้ว
 *
 * กฎข้อ 4: ใช้ `useFetch()` ในหน้า
 */

const auth = useAuthStore()
const { sections } = useAppNavigation()

useHead({ title: 'หน้าหลัก' })

interface Summary {
  byTypeCheck: Array<{ type_check: string | null; count: number; rowCount: number }>
  stats: { total: number; withCoordinates: number; provinces: number; withoutProvince: number }
}

const canViewDashboard = computed(() => auth.can(PERMISSIONS.DASHBOARD_VIEW))

// เรียกเฉพาะผู้ที่มีสิทธิ์ — endpoint ตรวจสิทธิ์ซ้ำฝั่ง server อยู่แล้ว
const { data, pending, error } = await useFetch<Summary>('/api/dashboard/summary', {
  immediate: canViewDashboard.value,
})

const stats = computed(() => data.value?.stats)

const barItems = computed<RankedBarItem[]>(() =>
  (data.value?.byTypeCheck ?? []).map((row: Summary['byTypeCheck'][number]) => ({
    label: row.type_check || '(ไม่ระบุประเภท)',
    // ใช้ COUNT(*) ซึ่งเป็นจำนวนแถวจริง
    value: row.rowCount,
    title: row.type_check || '(ไม่ระบุประเภท)',
  })),
)

/**
 * ระบบเดิมใช้ `COUNT(type_check)` ซึ่งไม่นับแถวที่คอลัมน์นี้เป็น NULL
 * ทำให้กลุ่ม "ไม่ระบุประเภท" แสดงเป็น 0 ทั้งที่มีข้อมูลอยู่จริง
 */
const nullTypeCheckRows = computed(
  () =>
    data.value?.byTypeCheck.find(
      (row: Summary['byTypeCheck'][number]) => row.type_check === null,
    )?.rowCount ?? 0,
)

const withoutCoordinates = computed(() =>
  stats.value ? stats.value.total - stats.value.withCoordinates : 0,
)

/** การ์ดเมนูลัด — ไม่รวมหน้าหลักเอง */
const shortcuts = computed(() =>
  sections.value.flatMap((section) => section.links).filter((link) => link.to !== '/'),
)

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'สวัสดีตอนเช้า'
  if (hour < 17) return 'สวัสดีตอนบ่าย'
  return 'สวัสดีตอนเย็น'
})
</script>

<template>
  <AppPage id="home" title="หน้าหลัก" icon="i-lucide-layout-dashboard">
    <template #right>
      <UButton to="/map" icon="i-lucide-map" label="เปิดแผนที่" color="neutral" variant="outline" />
      <UButton
        v-if="auth.can(PERMISSIONS.LOCATION_CREATE)"
        to="/locations/new"
        icon="i-lucide-plus"
        label="บันทึก ตรอ."
      />
    </template>

    <div class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold text-highlighted">
        {{ greeting }} {{ auth.user?.fullName }}
      </h1>
      <p class="text-sm text-muted">
        {{ auth.roleLabel }} · {{ auth.user?.offLocDesc ?? auth.user?.offLocCode ?? 'ไม่ระบุสังกัด' }}
      </p>
    </div>

    <template v-if="canViewDashboard">
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-x"
        title="ไม่สามารถโหลดข้อมูลสรุปได้"
      />

      <UPageGrid v-else class="gap-4 sm:gap-6 lg:grid-cols-3 lg:gap-px">
        <template v-if="pending || !stats">
          <USkeleton v-for="n in 3" :key="n" class="h-28 rounded-lg lg:rounded-none" />
        </template>
        <template v-else>
          <StatTile
            label="สถานตรวจสภาพรถทั้งหมด"
            :value="stats.total"
            unit="แห่ง"
            icon="i-lucide-building-2"
            to="/inspections"
          />
          <StatTile
            label="มีพิกัดแสดงบนแผนที่"
            :value="stats.withCoordinates"
            unit="แห่ง"
            icon="i-lucide-map-pin"
            :hint="`ยังไม่มีพิกัด ${withoutCoordinates.toLocaleString('th-TH')} แห่ง`"
            to="/map"
          />
          <StatTile
            label="จังหวัดที่มีข้อมูล"
            :value="stats.provinces"
            unit="จังหวัด"
            icon="i-lucide-map"
            :hint="
              stats.withoutProvince > 0
                ? `ไม่ระบุจังหวัด ${stats.withoutProvince.toLocaleString('th-TH')} แห่ง · กรุงเทพฯ นับรวมทุกเขตพื้นที่`
                : 'กรุงเทพฯ นับรวมทุกเขตพื้นที่'
            "
          />
        </template>
      </UPageGrid>

      <UPageCard
        v-if="!error"
        title="จำนวนสถานตรวจสภาพรถ แยกตามประเภทที่รับตรวจ"
        description="นับจากจำนวนแถวทั้งหมดในตาราง vehicle_inspection"
        variant="subtle"
      >
        <div v-if="pending" class="space-y-3">
          <USkeleton v-for="n in 4" :key="n" class="h-8" />
        </div>
        <RankedBarList v-else :items="barItems" unit="แห่ง" />

        <p v-if="nullTypeCheckRows > 0" class="text-xs text-muted">
          หมายเหตุ: มี {{ nullTypeCheckRows.toLocaleString('th-TH') }} แถวที่ไม่ได้ระบุประเภท
          ระบบเดิมใช้ COUNT(type_check) จึงแสดงกลุ่มนี้เป็น 0
        </p>
      </UPageCard>
    </template>

    <section aria-labelledby="menu-heading" class="flex flex-col gap-3">
      <h2 id="menu-heading" class="text-sm font-semibold text-highlighted">เมนูลัด</h2>

      <UPageGrid class="gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <UPageCard
          v-for="link in shortcuts"
          :key="link.to"
          :to="link.to"
          :icon="link.icon"
          :title="link.label"
          :description="link.description"
          variant="subtle"
          spotlight
          spotlight-color="primary"
          :ui="{ leading: 'p-2 rounded-md bg-primary/10 text-primary' }"
        />
      </UPageGrid>
    </section>
  </AppPage>
</template>
