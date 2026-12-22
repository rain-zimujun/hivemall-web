<script setup lang="ts">
import { Heart, Plus, Check } from '@lucide/vue'
import type { Product } from '../domain'
import { formatPrice } from '../domain'
import { toggleFav, liked, addProduct, cartBusy } from '../store'
import Art from './Art.vue'
import { ref, onUnmounted } from 'vue'
const props = defineProps<{ product: Product }>()
const done = ref(false)
let tid: ReturnType<typeof setTimeout>
async function add() {
  if (await addProduct(props.product)) {
    done.value = true
    clearTimeout(tid)
    tid = setTimeout(() => {
      done.value = false
    }, 1300)
  }
}
onUnmounted(() => clearTimeout(tid))
</script>
<template>
  <article class="product">
    <RouterLink :to="'/goods/' + product.goodsId" class="product-link" :aria-label="product.goodsName">
      <div class="product-visual">
        <Art :src="product.goodsCoverImg" :alt="product.goodsName" />
        <span
          v-if="product.tag && ['热卖', '新品', '热销', '爆款'].includes(product.tag)"
          class="ribbon"
          :class="{ fresh: product.tag === '新品' }"
        >
          {{ product.tag }}
        </span>
      </div>
      <div class="product-copy">
        <h3>{{ product.goodsName }}</h3>
        <p v-if="product.goodsIntro">{{ product.goodsIntro }}</p>
        <div class="money">
          <small>¥</small>
          {{ formatPrice(product.sellingPrice) }}
          <del v-if="product.originalPrice && product.originalPrice > product.sellingPrice">
            ¥{{ formatPrice(product.originalPrice) }}
          </del>
        </div>
      </div>
    </RouterLink>
    <button
      type="button"
      class="save icon"
      :class="{ saved: liked(product.goodsId) }"
      :aria-label="(liked(product.goodsId) ? '取消收藏' : '收藏') + product.goodsName"
      :aria-pressed="liked(product.goodsId)"
      @click="toggleFav(product)"
    >
      <Heart :size="18" :fill="liked(product.goodsId) ? 'currentColor' : 'none'" />
    </button>
    <button
      type="button"
      class="add icon"
      :disabled="cartBusy"
      :aria-label="'加入购物车 ' + product.goodsName"
      @click="add"
    >
      <Check v-if="done" :size="19" />
      <Plus v-else :size="19" />
    </button>
  </article>
</template>
