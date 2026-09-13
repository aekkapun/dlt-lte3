<script setup lang="ts">
/**
 * ดูรูปเต็มจอ เลื่อนดูรูปถัดไปได้ด้วยปุ่ม ลูกศรคีย์บอร์ด หรือปัดนิ้วบนมือถือ
 * ใช้ร่วมกันระหว่างหน้าจัดการ ตรอ. และหน้าต่างรายละเอียดบนแผนที่
 */
const props = defineProps<{
  photos: readonly LightboxPhoto[]
  title?: string
}>()

const open = defineModel<boolean>('open', { default: false })
const index = defineModel<number>('index', { default: 0 })

const carousel = useTemplateRef<{ emblaApi: { scrollTo: (i: number, jump?: boolean) => void; scrollPrev: () => void; scrollNext: () => void } | undefined }>('carousel')

const current = computed(() => props.photos[index.value])

watch(open, async (value) => {
  if (!value) return
  await nextTick()
  carousel.value?.emblaApi?.scrollTo(index.value, true)
})

defineShortcuts({
  arrowleft: () => open.value && carousel.value?.emblaApi?.scrollPrev(),
  arrowright: () => open.value && carousel.value?.emblaApi?.scrollNext(),
})

function goTo(i: number) {
  index.value = i
  carousel.value?.emblaApi?.scrollTo(i)
}
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    :title="title || current?.caption || 'รูปภาพ'"
    :description="photos.length > 1 ? `${index + 1} / ${photos.length}` : undefined"
    :ui="{
      content: 'bg-neutral-950 text-white',
      header: 'border-white/10',
      title: 'text-white',
      description: 'text-white/60',
      body: 'flex flex-col gap-3 p-2 sm:p-4 overflow-hidden',
    }"
  >
    <template #body>
      <UCarousel
        ref="carousel"
        v-slot="{ item }"
        :items="[...photos]"
        :arrows="photos.length > 1"
        :start-index="index"
        class="min-h-0 flex-1"
        :ui="{
          viewport: 'h-full',
          container: 'h-full',
          item: 'h-full flex items-center justify-center',
          prev: 'start-2 sm:start-4',
          next: 'end-2 sm:end-4',
        }"
        @select="(i: number) => (index = i)"
      >
        <img
          :src="item.url"
          :alt="item.caption || 'รูปภาพ'"
          class="max-h-[calc(100dvh-11rem)] max-w-full select-none rounded object-contain"
          draggable="false"
        />
      </UCarousel>

      <div v-if="photos.length > 1" class="flex justify-center gap-2 overflow-x-auto pb-1">
        <button
          v-for="(photo, i) in photos"
          :key="photo.url"
          type="button"
          class="shrink-0 overflow-hidden rounded ring-2 transition"
          :class="i === index ? 'ring-white' : 'opacity-60 ring-transparent hover:opacity-100'"
          :aria-label="`ดูรูปที่ ${i + 1}`"
          @click="goTo(i)"
        >
          <img :src="photo.thumbnailUrl" alt="" class="size-14 object-cover" loading="lazy" />
        </button>
      </div>
    </template>
  </UModal>
</template>
