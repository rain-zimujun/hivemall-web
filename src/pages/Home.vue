<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ChevronRight, ChevronLeft } from '@lucide/vue'
import { demo } from '../mode'
import { state, loadHome } from '../store'
import { sections, sectionNames, distinct, type Section } from '../domain'
import Art from '../components/Art.vue'
import ProductCard from '../components/ProductCard.vue'
import StatusBox from '../components/StatusBox.vue'

const current = ref(0)
const tab = ref<Section>('recommended')
const slides = [
  { id: 6, label: 'HIVE AUDIO', title: '静享好声音', sub: 'Studio Pro 无线头戴式降噪耳机', theme: 'audio' },
  { id: 2, label: 'FOCAL CAMERA', title: '定格好时光', sub: 'Focal X100 复古定焦相机', theme: 'camera' },
  { id: 5, label: 'STRIDE DAILY', title: '轻盈每一步', sub: 'Stride 复古休闲跑鞋', theme: 'stride' },
]
const all = computed(() =>
  distinct([...state.home.recommendGoodses, ...state.home.newGoodses, ...state.home.hotGoodses]),
)
const campaigns = computed(() => {
  if (!demo)
    return all.value.slice(0, 3).map((p, i) => ({
      id: p.goodsId,
      title: p.goodsName,
      sub: p.goodsIntro || p.tag,
      src: p.goodsCoverImg,
      label: ['HIVEMALL PICKS', 'NEW ARRIVALS', 'BEST SELLERS'][i],
      theme: ['live', 'camera', 'stride'][i],
    }))
  return slides.map((s) => ({ ...s, src: 'sample:' + (s.id - 1) }))
})
const slide = computed(() => campaigns.value[current.value] || campaigns.value[0])
function flip(by: number) {
  current.value = (current.value + by + campaigns.value.length) % campaigns.value.length
}
let startTouch: Touch | undefined
let tapTarget: HTMLAnchorElement | null = null
let lastSwipe = -Infinity
function startSwipe(event: TouchEvent) {
  startTouch = event.touches.length === 1 ? event.touches[0] : undefined
  tapTarget = startTouch && event.target instanceof Element ? event.target.closest('a.hero-slide') : null
}
function trackSwipe(event: TouchEvent) {
  const point = event.touches[0]
  if (
    !startTouch ||
    !point ||
    Math.hypot(point.clientX - startTouch.clientX, point.clientY - startTouch.clientY) > 8
  )
    tapTarget = null
}
function cancelSwipe() {
  startTouch = undefined
  tapTarget = null
}
function swipe(event: TouchEvent) {
  const end = event.changedTouches[0]
  if (!startTouch || !end || campaigns.value.length < 2) return
  const dx = end.clientX - startTouch.clientX
  const dy = end.clientY - startTouch.clientY
  const anchor = tapTarget
  cancelSwipe()
  // 快速滑动后，部分移动浏览器会吞掉紧接着的合成 click。仅补发没有移动的短时单指点击。
  if (anchor && event.timeStamp - lastSwipe < 400 && Math.hypot(dx, dy) < 8 && event.cancelable) {
    event.preventDefault()
    lastSwipe = -Infinity
    anchor.click()
    return
  }
  if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.6) return
  if (event.cancelable) event.preventDefault()
  lastSwipe = event.timeStamp
  flip(dx < 0 ? 1 : -1)
}
const tileByCategory = [0, 6, 5, 3, 7, 2, 4, 8]
const categoryArt = (index: number) => (demo ? 'sample:' + tileByCategory[index] : '')
const tabs = Object.keys(sections) as Section[]
const goods = computed(() => state.home[sections[tab.value]].slice(0, 10))
</script>
<template>
  <div class="wrap home">
    <StatusBox
      v-if="state.homeBusy || state.homeError"
      :busy="state.homeBusy"
      :error="state.homeError"
      :retry="loadHome"
    />
    <template v-else>
      <section
        v-if="slide"
        class="hero"
        :class="slide.theme"
        aria-label="本期推荐"
        aria-roledescription="轮播图"
        @touchstart.passive="startSwipe"
        @touchmove.passive="trackSwipe"
        @touchend="swipe"
        @touchcancel="cancelSwipe"
      >
        <RouterLink :key="slide.id" class="hero-slide" :to="'/goods/' + slide.id">
          <img
            v-if="slide.theme === 'audio'"
            class="hero-photo"
            src="/images/studio.png"
            alt=""
            fetchpriority="high"
          />
          <Art v-else class="hero-art" :src="slide.src" :alt="slide.title" />
          <div class="hero-copy">
            <div class="eyebrow">
              <span></span>
              {{ slide.label }}
            </div>
            <h1 :class="{ long: !demo }">{{ slide.title }}</h1>
            <p>{{ slide.sub }}</p>
            <span class="hero-cta">
              立即选购
              <ArrowRight :size="18" />
            </span>
          </div>
        </RouterLink>
        <template v-if="campaigns.length > 1">
          <div class="dots">
            <button
              v-for="(s, i) in campaigns"
              :key="s.id"
              :class="{ on: current === i }"
              :aria-label="'第 ' + (i + 1) + ' 张推荐'"
              :aria-pressed="current === i"
              @click="current = i"
            ></button>
          </div>
          <div class="arrows">
            <button class="icon" aria-label="上一个推荐" @click="flip(-1)"><ChevronLeft /></button>
            <button class="icon" aria-label="下一个推荐" @click="flip(1)"><ChevronRight /></button>
          </div>
        </template>
      </section>
      <nav v-if="state.categories.length" class="quick-cats" aria-label="热门分类">
        <RouterLink
          v-for="(c, i) in state.categories.slice(0, 8)"
          :key="c.categoryId"
          :to="{ path: '/browse', query: { cat: c.categoryId } }"
        >
          <span v-if="demo" class="cat-picture"><Art :src="categoryArt(i)" :alt="c.categoryName" /></span>
          <span v-else class="cat-letter">{{ c.categoryName[0] }}</span>
          <span>{{ c.categoryName }}</span>
        </RouterLink>
      </nav>
      <section class="picks">
        <div class="picks-head">
          <h2 class="headline">精选好物</h2>
          <div class="picks-tabs" aria-label="商品推荐分组">
            <button
              v-for="key in tabs"
              :key="key"
              :class="{ selected: key === tab }"
              :aria-pressed="key === tab"
              @click="tab = key"
            >
              {{ sectionNames[key] }}
            </button>
          </div>
          <RouterLink class="see-all" :to="'/browse?section=' + tab">
            查看全部
            <ChevronRight :size="16" />
          </RouterLink>
        </div>
        <div class="product-grid" v-if="goods.length">
          <ProductCard v-for="p in goods" :key="p.goodsId" :product="p" />
        </div>
        <StatusBox v-else title="本期暂无推荐">
          <RouterLink class="btn" to="/browse">查看其他商品</RouterLink>
        </StatusBox>
      </section>
    </template>
  </div>
</template>
