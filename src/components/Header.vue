<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  Heart,
  Search,
  ShoppingBag,
  UserRound,
  ChevronDown,
  X,
  Home,
  LayoutGrid,
  ClipboardList,
  Headset,
  ArrowUpRight,
} from '@lucide/vue'
import { cartCount, state, showSupport } from '../store'
import { demo } from '../mode'
const router = useRouter(),
  route = useRoute()
const query = ref(''),
  popup = ref<'search' | 'categories' | null>(null)
const search = ref<HTMLInputElement>()
const topBar = ref<HTMLElement>()
const account = computed(() => state.user?.nickName || '登录')
const active = computed(() =>
  route.path === '/'
    ? 'home'
    : route.path === '/browse'
      ? route.query.section || 'all'
      : route.path.split('/')[1],
)
watch(
  () => route.fullPath,
  () => {
    popup.value = null
    query.value = String(route.query.q || '')
    search.value?.blur()
  },
  { immediate: true },
)
function submit(text = query.value) {
  popup.value = null
  search.value?.blur()
  const value = text.trim()
  router.push({ path: '/browse', query: value ? { q: value } : {} })
}
function dismiss(e: Event) {
  if (!topBar.value?.contains(e.target as Node)) popup.value = null
}
function key(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    popup.value = null
    search.value?.blur()
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
    e.preventDefault()
    search.value?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('keydown', key)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('keydown', key)
})
function resetQuery() {
  query.value = ''
  search.value?.focus()
}
</script>
<template>
  <header class="site-head" ref="topBar" @click="popup = null">
    <div class="wrap top">
      <RouterLink to="/" aria-label="HiveMall 商城首页" class="brand">
        <img width="38" height="38" src="/hive.svg" alt="" />
        HiveMall
      </RouterLink>
      <nav class="main-nav" aria-label="主导航">
        <RouterLink to="/" :class="{ active: active === 'home' }">首页</RouterLink>
        <div class="nav-cats">
          <RouterLink to="/browse" :class="{ active: active === 'all' }">全部商品</RouterLink>
          <button
            class="icon cat-toggle"
            title="展开商品分类"
            aria-label="展开商品分类"
            :aria-expanded="popup === 'categories'"
            @click.stop="popup = popup === 'categories' ? null : 'categories'"
          >
            <ChevronDown :size="14" />
          </button>
          <div v-if="popup === 'categories'" class="popover categories-pop">
            <RouterLink
              v-for="c in state.categories"
              :key="c.categoryId"
              :to="{ path: '/browse', query: { cat: c.categoryId } }"
            >
              {{ c.categoryName }}
              <ArrowUpRight :size="14" />
            </RouterLink>
            <RouterLink to="/browse">
              全部商品
              <ArrowUpRight :size="14" />
            </RouterLink>
          </div>
        </div>
        <RouterLink to="/browse?section=new" :class="{ active: active === 'new' }">新品上架</RouterLink>
        <RouterLink to="/browse?section=hot" :class="{ active: active === 'hot' }">人气热卖</RouterLink>
        <RouterLink to="/orders" :class="{ active: active === 'orders' }">我的订单</RouterLink>
      </nav>
      <form class="site-search" role="search" @submit.prevent="submit()" @click.stop="popup = 'search'">
        <button class="icon" type="submit" aria-label="搜索"><Search :size="19" /></button>
        <input
          ref="search"
          v-model="query"
          type="search"
          placeholder="搜索商品"
          aria-label="搜索商品"
          maxlength="64"
          autocomplete="off"
          @focus="popup = 'search'"
        />
        <button v-if="query" type="button" class="icon" aria-label="清空搜索" @click="resetQuery">
          <X :size="16" />
        </button>
        <div v-if="popup === 'search'" class="popover search-pop" @click.stop>
          <strong>{{ query.trim() ? '搜索商品' : '热门搜索' }}</strong>
          <button v-if="query.trim()" type="submit">
            <Search :size="16" />
            {{ query.trim() }}
          </button>
          <template v-else>
            <button
              v-for="p in state.home.hotGoodses.slice(0, 5)"
              :key="p.goodsId"
              type="button"
              @click="submit(p.goodsName)"
            >
              <Search :size="15" />
              {{ p.goodsName }}
            </button>
            <button type="button" @click="submit('')">
              浏览全部商品
              <ArrowUpRight :size="15" />
            </button>
          </template>
        </div>
      </form>
      <div class="head-actions">
        <RouterLink to="/favorites" aria-label="我的收藏" title="我的收藏" class="icon">
          <Heart :size="23" />
        </RouterLink>
        <RouterLink to="/cart" aria-label="购物车" title="购物车" class="icon bag-icon">
          <ShoppingBag :size="23" />
          <span v-if="cartCount">{{ cartCount }}</span>
        </RouterLink>
        <button
          class="login-link icon"
          :aria-label="state.user ? '个人中心' : '登录'"
          :title="demo ? '本地体验账号' : account"
          @click="state.user ? router.push('/account') : (state.loginOpen = true)"
        >
          <UserRound :size="23" />
          <span v-if="!state.user && state.userReady">登录</span>
        </button>
      </div>
    </div>
  </header>
  <nav class="mobile-nav" aria-label="移动导航">
    <RouterLink to="/">
      <Home />
      首页
    </RouterLink>
    <RouterLink to="/browse">
      <LayoutGrid />
      分类
    </RouterLink>
    <button @click="showSupport()">
      <Headset />
      客服
    </button>
    <RouterLink to="/orders">
      <ClipboardList />
      订单
    </RouterLink>
    <RouterLink to="/account">
      <UserRound />
      我的
    </RouterLink>
  </nav>
</template>
