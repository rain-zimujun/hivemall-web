<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, ChevronLeft, Headset, ArrowRight, RotateCw, Package, Copy } from '@lucide/vue'
import { statusText, formatPrice, type Order } from '../domain'
import { state, mall, showSupport, report, notify, errorText, loadCart } from '../store'
import { demo, simulatedPayment } from '../mode'
import { LoginRequired } from '../services/java'
import Art from '../components/Art.vue'
import Modal from '../components/Modal.vue'
import StatusBox from '../components/StatusBox.vue'

const route = useRoute(),
  router = useRouter()
const no = String(route.params.no || '')
const page = Math.max(1, Math.floor(Number(route.query.page) || 1))
const status = route.query.status !== undefined ? Number(route.query.status) : undefined
const filters = [
  { code: undefined, name: '全部订单' },
  ...[0, 1, 2, 3, 4, -1, -2, -3].map((code) => ({ code, name: statusText(code) })),
]
const rows = ref<Order[]>([]),
  pages = ref(0),
  loading = ref(true),
  busy = ref(false),
  problem = ref('')
const pending = computed(() => state.pendingOrders.includes(no))
const actions = {
  cancel: {
    title: '确定取消这笔订单？',
    note: '取消后订单将关闭。若已付款，请单独核实退款事宜。',
    label: '确认取消订单',
  },
  finish: {
    title: '确认已经收到商品？',
    note: '请先核对包裹与商品。确认后，本笔交易将完成。',
    label: '确认收货',
  },
  pay: {
    title: '模拟支付',
    note: '仅用于测试。确认后订单将变为已支付，不会真实扣款。',
    label: '确认模拟支付',
  },
}
const ask = ref<keyof typeof actions>(),
  requestError = ref('')
const detail = computed(() => rows.value[0])
let alive = true
async function load() {
  loading.value = true
  problem.value = ''
  try {
    if (no) {
      let order: Order
      try {
        order = await mall.order(no)
      } catch (e) {
        if (!pending.value || e instanceof LoginRequired) throw e
        await new Promise((resolve) => setTimeout(resolve, 900))
        if (!alive) return
        order = await mall.order(no)
      }
      if (!alive) return
      rows.value = [order]
      if (pending.value) {
        state.pendingOrders = state.pendingOrders.filter((id) => id !== no)
        void loadCart().catch(report)
      }
    } else {
      const res = await mall.orders(page, status)
      rows.value = res.list || []
      pages.value = res.totalPage
    }
  } catch (e) {
    problem.value = pending.value
      ? '订单已提交，暂时还查不到详情。请稍后刷新，不要重复下单。'
      : errorText(e)
    if (e instanceof LoginRequired) report(e)
  } finally {
    loading.value = false
  }
}
async function apply() {
  if (!ask.value || busy.value || !no) return
  busy.value = true
  requestError.value = ''
  try {
    if (ask.value === 'pay') await mall.pay(no, 1)
    else await mall[ask.value](no)
    notify(ask.value === 'pay' ? '模拟支付成功' : ask.value === 'finish' ? '已确认收货' : '订单已取消')
    ask.value = undefined
    await load()
  } catch (e) {
    requestError.value = errorText(e)
    if (e instanceof LoginRequired) report(e)
  } finally {
    busy.value = false
  }
}
function changePage(n: number) {
  router.push({ path: '/orders', query: { ...route.query, page: n } })
}
async function copy() {
  try {
    await navigator.clipboard.writeText(no)
    notify('已复制订单号')
  } catch {
    notify('请长按或选中订单号进行复制')
  }
}
onMounted(load)
onBeforeUnmount(() => {
  alive = false
})
function openConfirmation(action: keyof typeof actions) {
  ask.value = action
  requestError.value = ''
}
</script>
<template>
  <div class="wrap page orders">
    <div class="bread">
      <RouterLink to="/">首页</RouterLink>
      <ChevronRight />
      <RouterLink to="/orders">我的订单</RouterLink>
      <template v-if="no">
        <ChevronRight />
        订单详情
      </template>
    </div>
    <div class="title-row">
      <h1 class="page-title">{{ no ? '订单详情' : '我的订单' }}</h1>
      <button class="link" :disabled="loading" @click="load">
        <RotateCw :size="16" />
        刷新
      </button>
    </div>
    <p class="hint demo-note" v-if="demo">本地演示订单，不会产生实际交易。</p>
    <div class="cat-bar" v-if="!no">
      <button
        v-for="f in filters"
        :key="f.name"
        :class="{ selected: status === f.code }"
        @click="router.push({ path: '/orders', query: { status: f.code } })"
      >
        {{ f.name }}
      </button>
    </div>
    <StatusBox v-if="loading || problem" :busy="loading" :error="problem" :retry="load">
      <RouterLink v-if="no" class="link" to="/orders">返回订单列表</RouterLink>
    </StatusBox>
    <template v-else-if="no && detail">
      <div class="purchase">
        <div class="stack">
          <section class="box order-focus">
            <div class="title-row">
              <h2>
                <Package />
                {{ statusText(detail.orderStatus) }}
              </h2>
              <button class="btn small" @click="showSupport({ order: detail })">
                <Headset :size="16" />
                问这笔订单
              </button>
            </div>
            <p v-if="detail.orderStatus === 3">商城显示已出库，暂未提供承运商物流轨迹。</p>
            <p v-if="detail.orderStatus === 0">
              {{
                simulatedPayment ? '当前支持模拟支付，无需实际付款。' : '请通过商城指定的支付渠道完成付款。'
              }}
            </p>
            <p v-if="detail.orderStatus < 0">订单已关闭。此状态不代表退款到账。</p>
          </section>
          <section class="box">
            <h2>商品清单</h2>
            <article v-for="line in detail.newBeeMallOrderItemVOS" :key="line.goodsId" class="item-row">
              <RouterLink class="line-picture" :to="'/goods/' + line.goodsId">
                <Art :alt="line.goodsName" :src="line.goodsCoverImg" />
              </RouterLink>
              <div class="line-info">
                <RouterLink :to="'/goods/' + line.goodsId">{{ line.goodsName }}</RouterLink>
                <small>× {{ line.goodsCount }}</small>
              </div>
              <b>¥{{ formatPrice(line.sellingPrice) }}</b>
            </article>
          </section>
        </div>
        <aside class="box summary">
          <h2>订单信息</h2>
          <div>
            <span>订单号</span>
            <button class="link number-copy" @click="copy">
              {{ no }}
              <Copy :size="13" />
            </button>
          </div>
          <div>
            <span>下单时间</span>
            <b>{{ detail.createTime }}</b>
          </div>
          <div v-if="detail.payTime">
            <span>支付时间</span>
            <b>{{ detail.payTime }}</b>
          </div>
          <div class="amount">
            <strong>合计</strong>
            <span class="money">
              <small>¥</small>
              {{ formatPrice(detail.totalPrice) }}
            </span>
          </div>
          <button
            v-if="detail.orderStatus === 0 && simulatedPayment"
            class="btn full primary"
            @click="openConfirmation('pay')"
          >
            模拟支付
          </button>
          <button
            v-if="detail.orderStatus === 3"
            class="btn full primary"
            @click="openConfirmation('finish')"
          >
            确认收货
          </button>
          <button
            v-if="[0, 1, 2, 3].includes(detail.orderStatus)"
            class="btn full outline"
            @click="openConfirmation('cancel')"
          >
            取消订单
          </button>
          <RouterLink to="/orders" class="link center">
            全部订单
            <ArrowRight :size="16" />
          </RouterLink>
        </aside>
      </div>
    </template>
    <div class="stack" v-else-if="rows.length">
      <article class="box order-row" v-for="o in rows" :key="o.orderNo">
        <div class="title-row">
          <span>
            {{ o.createTime }}
            <span>订单号 {{ o.orderNo }}</span>
          </span>
          <b class="tag">{{ statusText(o.orderStatus) }}</b>
        </div>
        <div class="order-body">
          <RouterLink
            class="order-goods"
            :to="'/orders/' + o.orderNo"
            :aria-label="'打开订单 ' + o.orderNo"
          >
            <span class="line-picture" v-for="p in o.newBeeMallOrderItemVOS.slice(0, 3)" :key="p.goodsId">
              <Art :alt="p.goodsName" :src="p.goodsCoverImg" />
            </span>
            <span class="order-name">
              {{ o.newBeeMallOrderItemVOS[0]?.goodsName }}
              <small>共 {{ o.newBeeMallOrderItemVOS.reduce((n, i) => n + i.goodsCount, 0) }} 件</small>
            </span>
          </RouterLink>
          <strong>¥{{ formatPrice(o.totalPrice) }}</strong>
          <div class="actions">
            <button class="btn outline small" @click="showSupport({ order: o })">
              <Headset :size="16" />
              问这笔订单
            </button>
            <RouterLink class="btn small" :to="'/orders/' + o.orderNo">查看详情</RouterLink>
          </div>
        </div>
      </article>
      <div class="pager" v-if="pages > 1">
        <button class="icon" aria-label="上一页" :disabled="page === 1" @click="changePage(page - 1)">
          <ChevronLeft />
        </button>
        {{ page }} / {{ pages }}
        <button class="icon" aria-label="下一页" :disabled="page >= pages" @click="changePage(page + 1)">
          <ChevronRight />
        </button>
      </div>
    </div>
    <StatusBox v-else title="暂无相关订单">
      <RouterLink class="btn primary" to="/browse">逛逛商城</RouterLink>
    </StatusBox>
    <Modal v-if="ask" :title="actions[ask].title" :busy="busy" @close="ask = undefined">
      <p>{{ actions[ask].note }}</p>
      <p class="error" v-if="requestError">{{ requestError }}</p>
      <div class="actions">
        <button class="btn outline" :disabled="busy" @click="ask = undefined">返回</button>
        <button class="btn" :disabled="busy" @click="apply">
          {{ busy ? '提交中…' : actions[ask].label }}
        </button>
      </div>
    </Modal>
  </div>
</template>
