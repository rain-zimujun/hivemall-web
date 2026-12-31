import { reactive, computed, ref } from 'vue'
import type { Address, CartItem, Category, Home, Order, Product, User } from './domain'
import { validCount } from './domain'
import { demo } from './mode'
import { authenticated, java, LoginRequired } from './services/java'
import { createDemo } from './services/demo'

export const mall = demo ? createDemo() : java
export const state = reactive({
  user: null as User | null,
  cart: [] as CartItem[],
  addresses: [] as Address[],
  favorites: [] as Product[],
  home: { newGoodses: [], hotGoodses: [], recommendGoodses: [] } as Home,
  categories: [] as Category[],
  homeBusy: true,
  homeError: '',
  userReady: false,
  loginOpen: false,
  authVersion: 0,
  pendingOrders: [] as string[],
  supportOpen: false,
  voiceActive: false,
  supportOrder: null as Order | null,
  supportProduct: null as Product | null,
  supportVersion: 0,
})
export const toast = ref('')
let toastId: ReturnType<typeof setTimeout>
export function notify(message: string) {
  toast.value = message
  clearTimeout(toastId)
  toastId = setTimeout(() => {
    toast.value = ''
  }, 2800)
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请重试')
export const cartCount = computed(() => state.cart.reduce((n, p) => n + p.goodsCount, 0))
export function loginNeeded() {
  if (state.user) return false
  state.loginOpen = true
  return true
}
export function resetSession() {
  state.user = null
  state.cart = []
  state.addresses = []
  state.pendingOrders = []
  state.favorites = []
  state.supportOpen = false
  state.voiceActive = false
  state.supportOrder = null
  state.supportProduct = null
  state.supportVersion++
}
export function report(e: unknown) {
  if (e instanceof LoginRequired) {
    resetSession()
    state.loginOpen = true
  }
  notify(errorText(e))
}
export function showSupport(options: { order?: Order; product?: Product } = {}) {
  if (!state.voiceActive && (options.order || options.product)) {
    state.supportOrder = options.order || null
    state.supportProduct = options.product || null
    state.supportVersion++
  }
  state.supportOpen = true
}
export async function loadHome() {
  state.homeBusy = true
  state.homeError = ''
  try {
    const [home, categories] = await Promise.all([mall.home(), mall.categories()])
    state.home = {
      ...home,
      hotGoodses: home.hotGoodses || [],
      newGoodses: home.newGoodses || [],
      recommendGoodses: home.recommendGoodses || [],
    }
    state.categories = categories || []
  } catch (e) {
    state.homeError = errorText(e)
  } finally {
    state.homeBusy = false
  }
}
const demoFavorites = 'hivemall.favs.demo'
export function readFavs() {
  try {
    if (!demo) return
    const data = JSON.parse(localStorage.getItem(demoFavorites) || '[]')
    state.favorites = Array.isArray(data) ? data : []
  } catch {
    state.favorites = []
  }
}
export const liked = (id: number) => state.favorites.some((p) => p.goodsId === id)
export function toggleFav(p: Product) {
  if (liked(p.goodsId)) {
    state.favorites = state.favorites.filter((x) => x.goodsId !== p.goodsId)
    notify('已取消收藏')
  } else {
    state.favorites.unshift({ ...p, goodsDetailContent: undefined, goodsCarouselList: undefined })
    notify('已加入收藏')
  }
  if (!demo) return
  try {
    localStorage.setItem(demoFavorites, JSON.stringify(state.favorites))
  } catch {
    notify('仅在当前页面保存收藏')
  }
}
export async function loadCart() {
  const version = state.authVersion
  if (!state.user) return
  const rows = await mall.cart()
  if (state.user && version === state.authVersion) state.cart = rows || []
}
export async function loadAddresses() {
  const user = state.user
  const rows = await mall.addresses()
  if (user === state.user) state.addresses = rows || []
}
export async function loadUser() {
  state.user = await mall.profile()
  state.authVersion++
  readFavs()
  await loadCart().catch(report)
}
export async function boot() {
  try {
    if (demo || authenticated()) await loadUser()
    else readFavs()
  } catch (e) {
    if (!(e instanceof LoginRequired)) report(e)
  } finally {
    state.userReady = true
  }
  await loadHome()
}
export const cartBusy = ref(false)
export async function addProduct(p: Product, count = 1) {
  if (loginNeeded() || cartBusy.value) return
  cartBusy.value = true
  try {
    const existing = state.cart.find((i) => i.goodsId === p.goodsId)
    const next = (existing?.goodsCount || 0) + count
    validCount(next)
    if (existing) await mall.change(existing.cartItemId, next)
    else await mall.add(p.goodsId, count)
    await loadCart()
    notify('已加入购物车')
    return state.cart.find((i) => i.goodsId === p.goodsId)
  } catch (e) {
    report(e)
  } finally {
    cartBusy.value = false
  }
}
export async function setCount(item: CartItem, count: number) {
  if (cartBusy.value) return
  cartBusy.value = true
  try {
    if (count === 0) await mall.remove(item.cartItemId)
    else {
      validCount(count)
      await mall.change(item.cartItemId, count)
    }
    await loadCart()
  } catch (e) {
    report(e)
  } finally {
    cartBusy.value = false
  }
}
