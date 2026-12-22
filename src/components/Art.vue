<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ImageOff } from '@lucide/vue'
import { demo } from '../mode'
const props = defineProps<{ src?: string; alt: string }>()
const failed = ref(false)
watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
const tile = computed(() => (demo && props.src?.startsWith('sample:') ? Number(props.src.slice(7)) : -1))
const picture = computed(() => {
  const source = props.src?.trim()
  if (!source || failed.value) return ''
  if (/^https?:\/\//i.test(source) || /^\/(?!\/)/.test(source)) return source
  if (/^(upload|goods-img)\//.test(source)) return '/' + source
  return ''
})
const sheets = ['./images/collection-a.png', './images/collection-b.png']
const sprite = computed(() => ({
  backgroundImage: 'url("' + sheets[tile.value < 9 ? 0 : 1] + '")',
  backgroundPosition: (tile.value % 3) * 50 + '% ' + (Math.floor(tile.value / 3) % 3) * 50 + '%',
}))
</script>
<template>
  <span class="art">
    <span v-if="tile >= 0" role="img" class="art-tile" :aria-label="alt" :style="sprite"></span>
    <img
      v-else-if="picture"
      :src="picture"
      loading="lazy"
      referrerpolicy="no-referrer"
      :alt="alt"
      @error="failed = true"
    />
    <span v-else class="art-empty">
      <ImageOff :size="24" aria-hidden="true" />
      暂无图片
    </span>
  </span>
</template>
