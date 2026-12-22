<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Heart, Headset, ShoppingBag } from '@lucide/vue'
import { distinct, formatPrice, type Product } from '../domain'
import {
  mall,
  state,
  toggleFav,
  liked,
  addProduct,
  cartBusy,
  errorText,
  showSupport,
  report,
} from '../store'
import { LoginRequired } from '../services/java'
import { demo } from '../mode'
import Art from '../components/Art.vue'
import ProductCard from '../components/ProductCard.vue'
import Quantity from '../components/Quantity.vue'
import StatusBox from '../components/StatusBox.vue'
const id = Number(useRoute().params.id)
const router = useRouter()
const product = ref<Product>(),
  qty = ref(1),
  loading = ref(true),
  problem = ref(''),
  preview = ref(0)
const gallery = computed(() => [
  ...new Set([product.value?.goodsCoverImg, ...(product.value?.goodsCarouselList || [])].filter(Boolean)),
])
const content = computed(() =>
  (product.value?.goodsDetailContent || product.value?.goodsIntro || '')
    .replace(/<\/?(p|br|div)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim(),
)
const related = computed(() =>
  distinct([...state.home.recommendGoodses, ...state.home.newGoodses, ...state.home.hotGoodses])
    .filter((p) => p.goodsId !== id)
    .slice(0, 5),
)
const existing = computed(() => state.cart.find((i) => i.goodsId === id))
async function load() {
  loading.value = true
  problem.value = ''
  try {
    if (!demo && !state.user) throw new LoginRequired()
    product.value = await mall.product(id)
  } catch (e) {
    problem.value = errorText(e)
    if (e instanceof LoginRequired) report(e)
  } finally {
    loading.value = false
  }
}
async function buy() {
  if (!product.value) return
  if (existing.value) {
    router.push({ path: '/cart', query: { focus: existing.value.cartItemId } })
    return
  }
  const line = await addProduct(product.value, qty.value)
  if (line) router.push({ path: '/checkout', query: { ids: String(line.cartItemId) } })
}
onMounted(load)
</script>
<template>
  <div class="wrap page">
    <div class="bread">
      <RouterLink to="/">首页</RouterLink>
      <ChevronRight />
      <RouterLink to="/browse">全部商品</RouterLink>
      <ChevronRight />
      商品详情
    </div>
    <StatusBox v-if="loading || problem" :busy="loading" :error="problem" :retry="load" />
    <template v-else-if="product">
      <div class="detail">
        <div>
          <div class="detail-photo"><Art :src="gallery[preview]" :alt="product.goodsName" /></div>
          <div class="thumbs" v-if="gallery.length > 1">
            <button
              v-for="(url, i) in gallery"
              :key="url"
              :class="{ chosen: i === preview }"
              :aria-label="'查看图片 ' + (i + 1)"
              @click="preview = i"
            >
              <Art :src="url" :alt="product.goodsName" />
            </button>
          </div>
        </div>
        <div class="detail-info">
          <div class="title-row">
            <span v-if="product.tag" class="tag">{{ product.tag }}</span>
            <span v-else class="muted">HiveMall</span>
            <button class="link" :aria-pressed="liked(id)" @click="toggleFav(product)">
              <Heart :size="18" :fill="liked(id) ? '#ffd12e' : 'none'" />
              {{ liked(id) ? '已收藏' : '收藏' }}
            </button>
          </div>
          <h1 class="page-title">{{ product.goodsName }}</h1>
          <p class="detail-intro">{{ product.goodsIntro }}</p>
          <div class="money">
            <small>¥</small>
            {{ formatPrice(product.sellingPrice) }}
            <del v-if="product.originalPrice && product.originalPrice > product.sellingPrice">
              ¥{{ formatPrice(product.originalPrice) }}
            </del>
          </div>
          <div class="qty-row">
            购买数量
            <Quantity :count="qty" @change="qty = $event" />
            <span class="muted">限购 5 件</span>
          </div>
          <div class="actions detail-buy">
            <button class="btn primary" :disabled="cartBusy" @click="addProduct(product, qty)">
              <ShoppingBag :size="18" />
              加入购物车
            </button>
            <button class="btn" :disabled="cartBusy" @click="buy">
              {{ existing ? '去购物车结算' : '立即购买' }}
            </button>
          </div>
          <button class="support-product" @click="showSupport({ product })">
            <Headset :size="19" />
            咨询这件商品
            <ChevronRight :size="16" />
          </button>
          <div class="description" v-if="content">
            <h2>商品介绍</h2>
            <p>{{ content }}</p>
          </div>
        </div>
      </div>
      <section class="more" v-if="related.length">
        <h2 class="headline">你可能喜欢</h2>
        <div class="product-grid"><ProductCard v-for="p in related" :key="p.goodsId" :product="p" /></div>
      </section>
    </template>
  </div>
</template>
