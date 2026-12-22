<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, ArrowUpRight, X } from '@lucide/vue'
import { sectionNames, sections, distinct, type Section, type Product } from '../domain'
import { mall, state, loadHome, report, errorText } from '../store'
import { demo } from '../mode'
import { LoginRequired } from '../services/java'
import ProductCard from '../components/ProductCard.vue'
import StatusBox from '../components/StatusBox.vue'
const route = useRoute(),
  router = useRouter()
const favorites = route.path === '/favorites'
const search = String(route.query.q || '')
  .trim()
  .slice(0, 64)
const section = Object.hasOwn(sections, String(route.query.section))
  ? (route.query.section as Section)
  : undefined
const sort = String(route.query.sort || 'default')
const id = Number(route.query.cat) || undefined
const page = Math.max(1, Math.floor(Number(route.query.page) || 1))
const root = computed(() =>
  state.categories.find(
    (c) =>
      c.categoryId === id ||
      c.children?.some((s) => s.categoryId === id || s.children?.some((t) => t.categoryId === id)),
  ),
)
const subgroups = computed(() => root.value?.children || [])
const selected = computed(() =>
  [...subgroups.value.flatMap((s) => s.children || []), ...subgroups.value, root.value].find(
    (c) => c?.categoryId === id,
  ),
)
const categoryPicker = computed(() => (selected.value?.children?.length || 0) > 0)
const title = computed(() =>
  favorites
    ? '我的收藏'
    : search
      ? '“' + search + '” 的搜索结果'
      : section
        ? sectionNames[section]
        : selected.value?.categoryName || '全部商品',
)
const items = ref<Product[]>([]),
  count = ref(0),
  pages = ref(0),
  loading = ref(false),
  problem = ref('')
const source = computed(() => (favorites ? state.favorites : items.value))
const visible = computed(() => {
  const copy = [...source.value]
  if (sort === 'price') copy.sort((a, b) => a.sellingPrice - b.sellingPrice)
  if (sort === 'new') copy.sort((a, b) => b.goodsId - a.goodsId)
  return copy
})
function update(patch: Record<string, string | number | undefined>) {
  router.push({ path: route.path, query: { ...route.query, page: undefined, ...patch } })
}
async function load() {
  if (favorites || state.homeBusy) return
  problem.value = ''
  loading.value = true
  try {
    if (section) items.value = state.home[sections[section]]
    else if ((search || id) && !categoryPicker.value) {
      if (!demo && !state.user) throw new LoginRequired()
      const data = await mall.search({
        keyword: search,
        goodsCategoryId: id,
        pageNumber: page,
        orderBy: ['price', 'new'].includes(sort) ? sort : undefined,
      })
      items.value = data.list || []
      pages.value = data.totalPage
      count.value = data.totalCount
      return
    } else {
      items.value = distinct([
        ...state.home.recommendGoodses,
        ...state.home.newGoodses,
        ...state.home.hotGoodses,
      ])
      if (categoryPicker.value) items.value = []
    }
    count.value = items.value.length
  } catch (err) {
    problem.value = errorText(err)
    if (err instanceof LoginRequired) report(err)
  } finally {
    loading.value = false
  }
}
watch(
  () => state.homeBusy,
  () => void load(),
  { immediate: true },
)
</script>
<template>
  <div class="wrap page browse">
    <div class="bread">
      <RouterLink to="/">首页</RouterLink>
      <ChevronRight />
      {{ favorites ? '我的收藏' : '商品浏览' }}
    </div>
    <div class="title-row">
      <h1 class="page-title">{{ title }}</h1>
      <RouterLink v-if="!favorites && (search || section || id)" to="/browse" class="link">
        <X :size="16" />
        清空筛选
      </RouterLink>
    </div>
    <div v-if="!favorites" class="cat-bar">
      <button
        :class="{ selected: !id && !section }"
        @click="update({ cat: undefined, section: undefined })"
      >
        全部
      </button>
      <button
        v-for="c in state.categories"
        :key="c.categoryId"
        :class="{ selected: root?.categoryId === c.categoryId }"
        @click="update({ cat: c.categoryId, section: undefined })"
      >
        {{ c.categoryName }}
      </button>
    </div>
    <div v-if="subgroups.length" class="groups box">
      <div v-for="sub in subgroups" :key="sub.categoryId">
        <b>{{ sub.categoryName }}</b>
        <button
          v-for="c in sub.children?.length ? sub.children : [sub]"
          :key="c.categoryId"
          :class="{ selected: id === c.categoryId }"
          @click="update({ cat: c.categoryId })"
        >
          {{ c.categoryName }}
        </button>
      </div>
    </div>
    <StatusBox v-if="!favorites && state.homeError" :error="state.homeError" :retry="loadHome" />
    <StatusBox
      v-else-if="loading || (!favorites && state.homeBusy) || problem"
      :busy="loading || state.homeBusy"
      :error="problem"
      :retry="load"
    />
    <p class="hint" v-else-if="categoryPicker">选择上方子类查看商品。</p>
    <template v-else-if="source.length">
      <div class="sort-row">
        <span>
          {{ !demo && !id && !search && !section && !favorites ? '首页精选 · ' : ''
          }}{{ favorites ? source.length : count }} 件商品
        </span>
        <select
          aria-label="商品排序"
          :value="sort"
          @change="update({ sort: ($event.target as HTMLSelectElement).value })"
        >
          <option value="default">综合排序</option>
          <option value="new">最新上架</option>
          <option value="price">价格从低到高</option>
        </select>
      </div>
      <div class="product-grid"><ProductCard v-for="p in visible" :key="p.goodsId" :product="p" /></div>
      <div class="pager" v-if="pages > 1">
        <button class="icon" aria-label="上一页" :disabled="page <= 1" @click="update({ page: page - 1 })">
          <ChevronLeft />
        </button>
        {{ page }} / {{ pages }}
        <button
          class="icon"
          aria-label="下一页"
          :disabled="page >= pages"
          @click="update({ page: page + 1 })"
        >
          <ChevronRight />
        </button>
      </div>
    </template>
    <StatusBox
      v-else
      :title="favorites ? '暂时没有收藏' : '没有找到相关商品'"
      :note="
        favorites ? '在商品卡片上点爱心，想买的好物就会留在这里。' : '换个关键词，或者去其他分类看看。'
      "
    >
      <RouterLink class="btn primary" to="/browse">
        浏览全部商品
        <ArrowUpRight :size="18" />
      </RouterLink>
    </StatusBox>
  </div>
</template>
