<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import {
  X,
  SendHorizontal,
  ChevronRight,
  Headset,
  Mic,
  Phone,
  Volume2,
  VolumeX,
  Square,
  ExternalLink,
  Minus,
  RotateCcw,
} from '@lucide/vue'
import { useRouter } from 'vue-router'
import { state, mall, showSupport, notify } from '../store'
import { demo } from '../mode'
import { type Order, formatPrice, statusText } from '../domain'
import {
  orderChoice,
  remoteSupport,
  requestSupport,
  SupportUnavailable,
  type ReplyAction,
} from '../services/support'
import { type ChatLine, type DeskLink, link, redact } from '../services/desk'
import Art from './Art.vue'
const voiceEnabled = import.meta.env.VITE_VOICE_ENABLED === 'true'
const provider = ref<'openai' | 'siliconflow'>()
let statusCheck = 0
async function checkVoice() {
  const id = ++statusCheck
  if (!voiceEnabled || !state.supportOpen || VoiceCall.value || loadingCall.value) return
  try {
    const response = await fetch('/support/voice/status', {
      headers: { 'X-Voice-Client': '1' },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    })
    const data = response.ok && (await response.json())
    if (id === statusCheck)
      provider.value =
        data?.enabled === true && ['openai', 'siliconflow'].includes(data.provider)
          ? data.provider
          : undefined
  } catch {
    if (id === statusCheck) provider.value = undefined
  }
}
const VoiceCall = shallowRef<typeof import('./VoiceCall.vue').default>()
const loadingCall = ref(false)
async function openCall() {
  if (!voiceEnabled || !provider.value || loadingCall.value || busy.value || deskId.value) return
  ++statusCheck
  loadingCall.value = true
  const turn = serial
  try {
    const module = await import('./VoiceCall.vue')
    if (!loadingCall.value || !state.supportOpen || turn !== serial || busy.value || deskId.value) return
    silence()
    speaking.value = false
    stopMic()
    micHint.value = false
    VoiceCall.value = module.default
  } catch {
    if (turn === serial && state.supportOpen) notify('通话组件加载失败，请稍后重试或继续文字咨询。')
  } finally {
    loadingCall.value = false
  }
}
function backToChat() {
  VoiceCall.value = undefined
  provider.value = undefined
  void checkVoice()
  focusWhenOpen()
}
type Line = ChatLine & { actions?: ReplyAction[] }
const router = useRouter()
const input = ref(''),
  feed = ref<HTMLDivElement>(),
  composer = ref<HTMLInputElement>()
const order = ref<Order | null>(state.supportOrder),
  product = ref(state.supportProduct)
const options = ref<Order[]>([])
const dialog = ref<HTMLElement>()
const speaking = ref(false),
  hearing = ref(false),
  micHint = ref(false),
  busy = ref('')
const deskId = ref(''),
  seat = ref('')
const connected = computed(() => !!seat.value)
const actions: Record<ReplyAction, string> = {
  order: '查看这笔订单',
  orders: '我的订单',
  cart: '购物车',
  account: '收货地址',
  handoff: '转人工',
  shop: '浏览商品',
  status: '查订单状态',
  product: '商品详情',
  refundGuide: '怎么办理退款',
  refundPolicy: '退款条件',
  refundProgress: '查退款进度',
  notReceived: '没收到',
  received: '已经收到了',
  cartQuery: '查购物车',
  skipLookup: '先不查',
  tracking: '查物流',
  invoice: '怎么开发票',
  cancelGuide: '怎么取消订单',
  withdrawGuide: '怎么取消退款',
  addressGuide: '修改收货地址',
}
const askAgain = new Set<ReplyAction>([
  'status',
  'handoff',
  'refundGuide',
  'refundPolicy',
  'refundProgress',
  'notReceived',
  'received',
  'cartQuery',
  'skipLookup',
  'tracking',
  'invoice',
  'cancelGuide',
  'withdrawGuide',
  'addressGuide',
])
const shortcuts = computed<[string, ReplyAction][]>(() =>
  product.value
    ? [
        [remoteSupport ? '介绍这件商品' : '商品详情', 'product'],
        [remoteSupport ? '怎么加购' : '浏览商品', 'shop'],
        [remoteSupport ? '如何下单' : '查看购物车', 'cart'],
        ['转人工', 'handoff'],
      ]
    : [
        ['发货了吗', 'status'],
        [
          remoteSupport ? '怎么取消订单' : order.value ? '订单详情' : '订单列表',
          order.value ? 'order' : 'orders',
        ],
        ['修改收货地址', 'account'],
        ['转人工', 'handoff'],
      ],
)
const welcome = () =>
  !remoteSupport
    ? '当前为自助模式。请用下方快捷按钮查单或打开相关页面。'
    : order.value
      ? '我已选中这笔订单。想了解发货状态，还是需要办理指引？'
      : product.value
        ? '你好，想了解这件商品的价格、规格，还是购买步骤？'
        : '你好，我是小蜂。可以帮你查订单、找商品，或了解购物流程。'
const lines = ref<Line[]>([{ from: 'bot', text: welcome() }])
let previous: string | undefined
let pending: AbortController | undefined
let serial = 0,
  desk: DeskLink | undefined,
  recognition: Recognition | undefined
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  abort(): void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: () => void
}
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
const canDemoDesk = demo && typeof BroadcastChannel !== 'undefined' && location.protocol !== 'file:'
const media = window as VoiceWindow
function silence() {
  if (speaking.value) window.speechSynthesis?.cancel()
}
function stopMic() {
  const r = recognition
  recognition = undefined
  hearing.value = false
  r?.abort()
}
function leaveDesk() {
  desk?.send({ type: 'end' })
  desk?.close()
  desk = undefined
  deskId.value = ''
  seat.value = ''
}
function clear() {
  serial++
  pending?.abort()
  previous = undefined
  silence()
  stopMic()
  leaveDesk()
  order.value = null
  product.value = null
  options.value = []
  busy.value = ''
  input.value = ''
  state.supportOrder = null
  state.supportProduct = null
  lines.value = [{ from: 'bot', text: welcome() }]
}
function minimize() {
  loadingCall.value = false
  silence()
  stopMic()
  state.supportOpen = false
}
function scroll() {
  nextTick(() => {
    if (feed.value) feed.value.scrollTop = feed.value.scrollHeight
  })
}
function say(text: string, list: ReplyAction[] = [], from: Line['from'] = 'bot') {
  lines.value.push({ from, text, actions: list })
  scroll()
  if (!speaking.value || from !== 'bot' || !state.supportOpen) return
  const engine = window.speechSynthesis
  const voice = engine?.getVoices().find((v) => v.lang.toLowerCase().startsWith('zh') && v.localService)
  if (!voice) {
    speaking.value = false
    notify('没有可用的本地中文语音，已保留文字回复')
    return
  }
  engine.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  u.voice = voice
  engine.speak(u)
}
function voice() {
  if (speaking.value) {
    silence()
    speaking.value = false
    return
  }
  if (!window.speechSynthesis) {
    notify('当前浏览器没有语音播报功能')
    return
  }
  window.speechSynthesis.getVoices()
  speaking.value = true
  notify('将尝试使用本地中文语音播报新回复')
}
function listen() {
  if (hearing.value) {
    stopMic()
    return
  }
  const Rec = media.SpeechRecognition || media.webkitSpeechRecognition
  if (!Rec) {
    say('当前浏览器不支持语音输入，请使用键盘输入。', [], 'system')
    return
  }
  if (!micHint.value) {
    micHint.value = true
    scroll()
    return
  }
  silence()
  try {
    const r = new Rec()
    recognition = r
    r.lang = 'zh-CN'
    r.continuous = false
    r.interimResults = false
    r.onresult = (event) => {
      if (recognition === r) {
        input.value = event.results[0][0].transcript.slice(0, 300)
        composer.value?.focus()
      }
    }
    r.onerror = () => {
      if (recognition === r) {
        say('暂时无法识别语音，请检查麦克风权限或改用文字。', [], 'system')
        stopMic()
      }
    }
    r.onend = () => {
      if (recognition === r) {
        hearing.value = false
        recognition = undefined
      }
    }
    r.start()
    hearing.value = true
  } catch {
    stopMic()
    say('无法打开麦克风，请改用文字。', [], 'system')
  }
}
function handoff() {
  if (!demo) {
    say('当前还没有接入人工坐席。你可以先打开订单详情核对信息。', ['orders'])
    return
  }
  if (!canDemoDesk) {
    say('请在本地开发服务器打开商城，才能在第二个标签页体验人工接管。')
    return
  }
  serial++
  busy.value = ''
  silence()
  stopMic()
  deskId.value = crypto.randomUUID()
  desk = link(deskId.value, (e) => {
    if (e.type === 'hello')
      desk?.send({
        type: 'history',
        seat: e.seat,
        lines: lines.value.slice(-12).map((l) => ({ from: l.from, text: redact(l.text) })),
      })
    if (e.type === 'claim') {
      if (seat.value && seat.value !== e.seat) {
        desk?.send({ type: 'busy', seat: e.seat })
        return
      }
      if (!seat.value) say('演示坐席已接入。', [], 'system')
      seat.value = e.seat
      desk?.send({ type: 'joined', seat: e.seat })
    }
    if (e.type === 'message' && e.seat === seat.value && e.from === 'staff') say(e.text, [], 'staff')
    if (e.type === 'leave' && e.seat === seat.value) {
      leaveDesk()
      say(
        remoteSupport ? '本次演示接待已结束，可继续向小蜂提问。' : '本次演示接待已结束，已回到自助服务。',
        [],
        'system',
      )
    }
  })
  say('打开下方演示坐席页并点击接单，即可在两个标签页间对话。', [], 'system')
}
async function checkStatus(turn: number) {
  busy.value = '正在核对订单…'
  if (!state.user) {
    say('需要登录后才能查询你的订单。', ['orders'])
    return
  }
  if (!order.value) {
    const result = await mall.orders(1)
    if (turn !== serial) return
    options.value = (result.list || []).slice(0, 4)
    say(options.value.length ? '你想查哪一笔？请选择下面的订单。' : '暂时没有可查的订单。', ['orders'])
    return
  }
  const fresh = await mall.order(order.value.orderNo)
  if (turn !== serial) return
  order.value = fresh
  const s = fresh.orderStatus
  const reply =
    s === 3
      ? '这笔订单已出库。我这里还看不到快递运到哪里了。'
      : statusText(s) === '暂时无法确认'
        ? '暂时无法确认这笔订单的状态。'
        : '这笔订单当前的状态是「' + statusText(s) + '」。'
  say(reply, ['order'])
}
async function searchGoods(keyword: string, turn: number) {
  if (!state.user) return say('请先登录商城再搜索商品。', ['shop'])
  const version = state.authVersion
  try {
    const { list } = await mall.search({ keyword, pageNumber: 1 })
    if (turn !== serial || version !== state.authVersion) return
    const matches = list.slice(0, 3).map((item) => item.goodsName + ' ¥' + formatPrice(item.sellingPrice))
    say(matches.length ? matches.join('；') : '没有找到相关商品，换个关键词试试吧。', ['shop'])
  } catch {
    if (turn === serial && version === state.authVersion) say('暂时无法搜索，请在商城页面查看。', ['shop'])
  }
}
async function checkCart(turn: number) {
  if (!state.user) return say('请先登录商城再查询购物车。', ['cart'])
  const version = state.authVersion
  try {
    const items = await mall.cart()
    if (turn !== serial || version !== state.authVersion) return
    const count = items.reduce((n, item) => n + item.goodsCount, 0)
    const names = items
      .slice(0, 3)
      .map((i) => i.goodsName + ' × ' + i.goodsCount)
      .join('、')
    const amount = items.reduce((n, item) => n + Math.round(item.sellingPrice * 100) * item.goodsCount, 0)
    say(
      count
        ? `购物车共 ${count} 件，商品合计 ¥${formatPrice(amount / 100)}。${names}${items.length > 3 ? '等' : ''}。`
        : '你的购物车是空的。',
      ['cart'],
    )
  } catch {
    if (turn === serial && version === state.authVersion) say('暂时无法核对，请到购物车查看。', ['cart'])
  }
}
async function send(value = input.value, shortcut?: ReplyAction) {
  const text = value.trim().slice(0, 300)
  if (!text || (deskId.value && !connected.value)) return
  silence()
  stopMic()
  const turn = ++serial
  pending?.abort()
  input.value = ''
  const lastIntent = previous
  previous = undefined
  const shown = options.value
  options.value = []
  lines.value.push({ from: 'user', text })
  scroll()
  if (connected.value) {
    desk?.send({ type: 'message', seat: seat.value, from: 'user', text: redact(text) })
    return
  }
  busy.value = '正在查询…'
  const controller = new AbortController()
  pending = controller
  const timer = setTimeout(() => controller.abort(), 1800)
  try {
    const index = orderChoice(text)
    if (index !== undefined && shown.length) {
      if (!shown[index]) {
        options.value = shown
        previous = lastIntent
        say('没有这个选项，请从下面的订单中选择。')
        return
      }
      product.value = null
      order.value = shown[index]
      await checkStatus(turn)
      if (turn === serial) previous = lastIntent
      return
    }
    // 离线时只响应显式按钮，不对用户输入分类，也不内置客服知识库。
    if (!remoteSupport) {
      if (shortcut === 'handoff') handoff()
      else if (shortcut === 'status') await checkStatus(turn)
      else if (shortcut) go(shortcut)
      else
        say('自助模式下请用快捷按钮或进入对应页面查看。我没有替你操作。', [
          order.value ? 'order' : 'orders',
        ])
      return
    }
    const p = product.value
    const result = await requestSupport(
      text,
      {
        previous: lastIntent,
        selected: !!order.value,
        productName: p?.goodsName,
        productIntro: p?.goodsIntro,
        productPrice: p ? '售价 ¥' + formatPrice(p.sellingPrice) : undefined,
      },
      controller.signal,
    )
    if (turn !== serial) return
    if (result.operation === 'handoff') {
      handoff()
      return
    }
    if (canDemoDesk && result.intent === 'HANDOFF_GUIDE') {
      say('当前是本地演示。点「转人工」后，可以在另一个标签页体验坐席接管。', ['handoff'])
    } else if (result.operation === 'status') await checkStatus(turn)
    else if (result.operation === 'cart') await checkCart(turn)
    else if (result.keyword) await searchGoods(result.keyword, turn)
    else say(result.text, result.actions)
    if (turn === serial) previous = result.context
  } catch (err) {
    if (turn !== serial) return
    if (err instanceof SupportUnavailable)
      say('暂时连不上智能客服。请稍后再试，或打开订单页自行查看。', ['orders'])
    else say('现在无法核对订单，请到订单页刷新后再试。', ['orders'])
  } finally {
    clearTimeout(timer)
    if (pending === controller) pending = undefined
    if (turn === serial) busy.value = ''
  }
}
function go(action: ReplyAction) {
  if (askAgain.has(action)) {
    void send(actions[action], action === 'handoff' || action === 'status' ? action : undefined)
    return
  }
  const target =
    action === 'order' && order.value
      ? '/orders/' + encodeURIComponent(order.value.orderNo)
      : action === 'product' && product.value
        ? '/goods/' + product.value.goodsId
        : action === 'shop'
          ? '/browse'
          : action === 'order'
            ? '/orders'
            : '/' + action
  minimize()
  void router.push(target)
}
function esc(e: KeyboardEvent) {
  if (VoiceCall.value) return
  if (e.key === 'Escape' && state.supportOpen && !document.querySelector('dialog[open]')) minimize()
}
function focusWhenOpen() {
  if (state.supportOpen) {
    scroll()
    nextTick(() => dialog.value?.focus({ preventScroll: true }))
  }
}
watch(() => state.supportOpen, focusWhenOpen)
watch(() => state.supportOpen, checkVoice, { immediate: true })
onMounted(() => {
  if (voiceEnabled) window.addEventListener('focus', checkVoice)
  window.addEventListener('keydown', esc)
  window.addEventListener('pagehide', leaveDesk)
  focusWhenOpen()
})
onUnmounted(() => {
  window.removeEventListener('focus', checkVoice)
  serial++
  pending?.abort()
  silence()
  stopMic()
  leaveDesk()
  window.removeEventListener('keydown', esc)
  window.removeEventListener('pagehide', leaveDesk)
})
function stopHandoff() {
  leaveDesk()
  say(remoteSupport ? '已回到自动问答。' : '已回到自助服务。', [], 'system')
}
</script>
<template>
  <VoiceCall
    v-if="voiceEnabled && VoiceCall && provider"
    :provider="provider"
    :order-no="order?.orderNo"
    :product-id="product?.goodsId"
    @exit="backToChat"
  />
  <button v-else-if="!state.supportOpen" class="support-fab" @click="showSupport()" aria-label="智能客服">
    <span class="bot-mark"><Headset :size="25" /></span>
    <span>智能客服</span>
  </button>
  <aside v-else aria-label="小蜂智能客服" ref="dialog" tabindex="-1" class="support-panel">
    <header>
      <span class="bot-mark"><Headset :size="23" /></span>
      <div>
        <h2>{{ connected ? '演示坐席' : '小蜂客服' }}</h2>
        <small v-if="loadingCall" role="status">正在加载通话…</small>
        <small v-else>
          {{
            deskId
              ? connected
                ? '人工接待中'
                : '等待演示坐席接单'
              : remoteSupport
                ? demo
                  ? '示例商城 · 智能问答'
                  : '智能问答 · 在线'
                : demo
                  ? '本地体验 · 快捷自助'
                  : '自助服务 · 快捷入口'
          }}
        </small>
      </div>
      <button
        v-if="voiceEnabled && provider && !deskId"
        class="icon"
        title="语音通话"
        aria-label="语音通话"
        :disabled="!!busy || loadingCall"
        :aria-busy="loadingCall"
        @click="openCall"
      >
        <Phone :size="18" />
      </button>
      <button
        class="icon"
        :title="speaking ? '关闭播报' : '开启播报'"
        :aria-label="speaking ? '关闭播报' : '开启播报'"
        @click="voice"
      >
        <Volume2 v-if="speaking" :size="18" />
        <VolumeX v-else :size="18" />
      </button>
      <button v-if="!deskId" class="icon" title="新对话" aria-label="新对话" @click="clear">
        <RotateCcw :size="17" />
      </button>
      <button class="icon" title="收起客服" aria-label="收起客服" @click="minimize">
        <Minus v-if="connected" :size="19" />
        <X v-else :size="19" />
      </button>
    </header>
    <button
      v-if="(order?.newBeeMallOrderItemVOS?.length || product) && !deskId"
      class="context"
      @click="go(order ? 'order' : 'product')"
    >
      <Art :src="order?.newBeeMallOrderItemVOS[0]?.goodsCoverImg || product?.goodsCoverImg" alt="" />
      <span>
        {{ order ? '当前订单 · 尾号 ' + order.orderNo.slice(-4) : '正在咨询' }}
        <b>{{ order?.newBeeMallOrderItemVOS[0]?.goodsName || product?.goodsName }}</b>
      </span>
      <ChevronRight :size="17" />
    </button>
    <div class="chat-feed" ref="feed" aria-live="polite" role="log">
      <div v-for="(l, i) in lines" :key="i" class="line" :class="l.from">
        <p>{{ l.text }}</p>
        <div v-if="i === lines.length - 1 && l.actions?.length && !deskId" class="chat-options">
          <button v-for="a in l.actions" :key="a" @click="go(a)">
            {{ actions[a] }}
            <ChevronRight :size="14" />
          </button>
        </div>
      </div>
      <div v-if="options.length && !deskId" class="chat-options choices">
        <button v-for="(o, i) in options" :key="o.orderNo" @click="send('第' + (i + 1) + '个')">
          {{ i + 1 }}. 尾号 {{ o.orderNo.slice(-4) }} · {{ o.newBeeMallOrderItemVOS[0]?.goodsName }}
          <ChevronRight :size="14" />
        </button>
      </div>
      <div class="line system" v-if="busy">
        <p>{{ busy }}</p>
      </div>
    </div>
    <div v-if="deskId" class="desk-options">
      <a v-if="!connected" :href="'#/desk?room=' + deskId" target="_blank" rel="noopener" class="link">
        打开演示坐席页
        <ExternalLink :size="14" />
      </a>
      <button class="link" @click="stopHandoff">结束接管</button>
    </div>
    <div v-else class="quick">
      <button v-for="[label, action] in shortcuts" :key="label" @click="send(label, action)">
        {{ label }}
      </button>
    </div>
    <p v-if="micHint" class="voice-tip">
      语音由浏览器识别，可能使用其在线服务。再次点麦克风开始，核对转写后手动发送。
    </p>
    <form @submit.prevent="send()" class="compose">
      <button
        type="button"
        class="icon"
        :class="{ recording: hearing }"
        @click="listen"
        :disabled="!!deskId"
        :title="hearing ? '停止录音' : '语音输入'"
        :aria-label="hearing ? '停止录音' : '语音输入'"
      >
        <Square v-if="hearing" :size="17" />
        <Mic v-else :size="20" />
      </button>
      <input
        v-model="input"
        ref="composer"
        :disabled="!!deskId && !connected"
        aria-label="客服消息"
        :placeholder="
          hearing
            ? '正在听…'
            : deskId && !connected
              ? '等待坐席接入…'
              : !remoteSupport && !connected
                ? '请选择快捷入口或输入选单序号'
                : '输入想咨询的问题'
        "
        maxlength="300"
        autocomplete="off"
      />
      <button class="icon send" aria-label="发送" :disabled="!input.trim() || (!!deskId && !connected)">
        <SendHorizontal :size="18" />
      </button>
    </form>
  </aside>
</template>
