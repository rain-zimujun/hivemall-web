<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus, MapPin, PencilLine, Trash2, ChevronRight, ArrowRight, ShoppingBag } from '@lucide/vue'
import { addressText, formatPrice, masked, total, type Address, type CartItem } from '../domain'
import { mall, state, loadCart, loadAddresses, cartBusy, setCount, report, errorText } from '../store'
import { demo } from '../mode'
import { LoginRequired, UncertainResult } from '../services/java'
import Art from '../components/Art.vue'
import StatusBox from '../components/StatusBox.vue'
import Quantity from '../components/Quantity.vue'
import AddressForm from '../components/AddressForm.vue'
import Modal from '../components/Modal.vue'
const route = useRoute(),
  router = useRouter()
const checkout = route.path === '/checkout'
const selected = ref<number[]>([]),
  settled = ref<CartItem[]>([])
const addr = ref(0),
  edit = ref<Address>(),
  editing = ref(false)
const busy = ref(false),
  loading = ref(true),
  error = ref(''),
  uncertain = ref(false),
  remove = ref<CartItem>()
const items = computed(() => (checkout ? settled.value : state.cart))
const chosen = computed(() => items.value.filter((i) => selected.value.includes(i.cartItemId)))
const all = computed(() => !!chosen.value.length && chosen.value.length === items.value.length)
const sum = computed(() => total(chosen.value))
const count = computed(() => chosen.value.reduce((n, i) => n + i.goodsCount, 0))
async function load() {
  loading.value = true
  error.value = ''
  try {
    if (checkout) {
      const ids = [
        ...new Set(
          String(route.query.ids || '')
            .split(',')
            .map(Number),
        ),
      ].filter((i) => Number.isSafeInteger(i) && i > 0)
      if (!ids.length) throw Error('请先在购物车中选择商品')
      const [lines] = await Promise.all([mall.settle(ids), loadAddresses()])
      if (lines.length !== ids.length || !ids.every((id) => lines.some((i) => i.cartItemId === id)))
        throw Error('商品已变化，请重新确认购物车')
      settled.value = lines
      selected.value = ids
      addr.value = (state.addresses.find((a) => a.defaultFlag) || state.addresses[0])?.addressId || 0
    } else {
      await loadCart()
      const focus = Number(route.query.focus)
      selected.value = state.cart.filter((i) => !focus || i.cartItemId === focus).map((i) => i.cartItemId)
    }
  } catch (e) {
    error.value = errorText(e)
    if (e instanceof LoginRequired) report(e)
  } finally {
    loading.value = false
  }
}
function setAll() {
  selected.value = all.value ? [] : items.value.map((i) => i.cartItemId)
}
function editAddress(address?: Address) {
  edit.value = address
  editing.value = true
}
async function proceed() {
  if (busy.value || cartBusy.value || !chosen.value.length || uncertain.value) return
  const ids = chosen.value.map((i) => i.cartItemId)
  if (!checkout) {
    router.push({ path: '/checkout', query: { ids: ids.join(',') } })
    return
  }
  if (!state.addresses.some((a) => a.addressId === addr.value)) {
    editAddress()
    return
  }
  busy.value = true
  try {
    const no = await mall.submit(ids, addr.value)
    state.pendingOrders.push(no)
    state.cart = state.cart.filter((i) => !ids.includes(i.cartItemId))
    await router.replace('/orders/' + encodeURIComponent(no))
  } catch (e) {
    if (e instanceof UncertainResult) uncertain.value = true
    report(e)
  } finally {
    busy.value = false
  }
}
onMounted(load)
async function removeLine() {
  if (remove.value) await setCount(remove.value, 0)
  remove.value = undefined
}
</script>
<template>
  <div class="wrap page">
    <div class="bread">
      <RouterLink to="/">首页</RouterLink>
      <ChevronRight />
      <RouterLink to="/cart">购物车</RouterLink>
      <template v-if="checkout">
        <ChevronRight />
        确认订单
      </template>
    </div>
    <h1 class="page-title">
      {{ checkout ? '确认订单' : '购物车' }}
      <span v-if="!checkout && !loading" class="number">{{ items.length }}</span>
    </h1>
    <StatusBox v-if="loading || error" :busy="loading" :error="error" :retry="load">
      <RouterLink v-if="checkout" class="link" to="/cart">返回购物车</RouterLink>
    </StatusBox>
    <StatusBox v-else-if="!items.length" title="购物车还是空的" note="去逛一逛，发现喜欢的商品。">
      <RouterLink class="btn primary" to="/browse">
        浏览商品
        <ArrowRight :size="18" />
      </RouterLink>
    </StatusBox>
    <div v-else class="purchase">
      <div class="stack">
        <section class="box" v-if="checkout">
          <div class="title-row">
            <h2>
              <MapPin :size="20" />
              收货地址
            </h2>
            <button class="link" @click="editAddress()">
              <Plus :size="16" />
              新增地址
            </button>
          </div>
          <p v-if="!state.addresses.length" class="muted no-address">先添加一个收货地址，再提交订单。</p>
          <div
            class="address-line"
            v-for="a in state.addresses"
            :key="a.addressId"
            :class="{ chosen: a.addressId === addr }"
          >
            <label>
              <input type="radio" name="addr" v-model="addr" :value="a.addressId" />
              <span>
                <b>{{ a.userName }}</b>
                　{{ masked(a.userPhone) }}
                <small class="tag" v-if="a.defaultFlag">默认</small>
                <em>{{ addressText(a) }}</em>
              </span>
            </label>
            <button class="icon" aria-label="编辑地址" @click="editAddress(a)">
              <PencilLine :size="18" />
            </button>
          </div>
        </section>
        <section class="box bag-items">
          <div class="title-row">
            <h2 v-if="checkout">
              <ShoppingBag :size="19" />
              商品清单
            </h2>
            <label v-else class="tick">
              <input type="checkbox" :checked="all" @change="setAll" />
              全选
            </label>
            <RouterLink class="link" :to="checkout ? '/cart' : '/browse'">
              {{ checkout ? '返回购物车' : '继续购物' }}
              <ChevronRight :size="15" />
            </RouterLink>
          </div>
          <article v-for="item in items" :key="item.cartItemId" class="item-row">
            <input
              v-if="!checkout"
              class="item-check"
              type="checkbox"
              :aria-label="'选择' + item.goodsName"
              :value="item.cartItemId"
              v-model="selected"
            />
            <RouterLink :to="'/goods/' + item.goodsId" class="line-picture">
              <Art :src="item.goodsCoverImg" :alt="item.goodsName" />
            </RouterLink>
            <div class="line-info">
              <RouterLink :to="'/goods/' + item.goodsId">{{ item.goodsName }}</RouterLink>
              <small>¥{{ formatPrice(item.sellingPrice) }}</small>
              <Quantity
                v-if="!checkout"
                :count="item.goodsCount"
                :busy="cartBusy"
                @change="setCount(item, $event)"
              />
              <small v-else>× {{ item.goodsCount }}</small>
            </div>
            <div class="line-end">
              <b>¥{{ formatPrice(total([item])) }}</b>
              <button
                class="link"
                v-if="!checkout"
                :aria-label="'移除' + item.goodsName"
                @click="remove = item"
              >
                <Trash2 :size="16" />
                移除
              </button>
            </div>
          </article>
        </section>
      </div>
      <aside class="box summary">
        <h2>订单明细</h2>
        <div>
          <span>已选商品</span>
          <b>{{ count }} 件</b>
        </div>
        <div>
          <span>商品总额</span>
          <b>¥{{ formatPrice(sum) }}</b>
        </div>
        <div class="amount">
          <strong>合计</strong>
          <span class="money">
            <small>¥</small>
            {{ formatPrice(sum) }}
          </span>
        </div>
        <p class="hint" v-if="demo">本地体验，不会产生真实订单或扣款。</p>
        <p v-if="uncertain" class="error">暂时无法确认提交结果，请先核对订单列表，避免重复下单。</p>
        <RouterLink class="btn full" to="/orders" v-if="uncertain">查看我的订单</RouterLink>
        <button v-else class="btn primary full" :disabled="!count || cartBusy || busy" @click="proceed">
          {{ busy ? '提交中…' : checkout ? (addr ? '提交订单' : '添加收货地址') : '去结算' }}
          <ArrowRight :size="18" />
        </button>
      </aside>
    </div>
    <AddressForm
      v-if="editing"
      :address="edit"
      @close="editing = false"
      @saved="
        (id) => {
          addr = id
          editing = false
        }
      "
    />
    <Modal v-if="remove" title="移出购物车？" @close="remove = undefined">
      <p>{{ remove.goodsName }}</p>
      <div class="actions">
        <button class="btn outline" @click="remove = undefined">保留</button>
        <button class="btn" :disabled="cartBusy" @click="removeLine">确认移除</button>
      </div>
    </Modal>
  </div>
</template>
