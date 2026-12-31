<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  AudioLines,
  Captions,
  Headset,
  Mic,
  MicOff,
  Minus,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Volume2,
} from '@lucide/vue'
import { state, mall, notify } from '../store'
import { VoiceLink, type Phase } from '../services/voice'
import { mallReader } from '../services/voiceLookup'
import '../styles/call.css'

const props = defineProps<{ orderNo?: string; productId?: number; provider: 'openai' | 'siliconflow' }>()
const emit = defineEmits<{ exit: [] }>()
const panel = ref<HTMLElement>()
const phase = ref<Phase | 'idle' | 'failed'>('idle')
const paused = ref(false),
  muted = ref(false),
  blocked = ref(false),
  changingMic = ref(false),
  changingWait = ref(false)
const issue = ref(''),
  captions = ref(true),
  elapsed = ref(0)
const latest = ref<{ role: 'user' | 'assistant'; text: string }[]>([])
const active = computed(() => !['idle', 'failed'].includes(phase.value))
const controls = computed(() => active.value && !['connecting', 'reconnecting'].includes(phase.value))
const time = computed(() =>
  [Math.floor(elapsed.value / 60), elapsed.value % 60].map((n) => String(n).padStart(2, '0')).join(':'),
)
const label = computed(() => {
  if (phase.value === 'failed') return elapsed.value ? '通话已中断' : '通话未接通'
  if (phase.value === 'idle') return '和小蜂通话'
  if (phase.value === 'connecting') return '正在接通…'
  if (phase.value === 'reconnecting') return '网络恢复中…'
  if (paused.value) return '正在等你'
  if (phase.value === 'thinking') return '正在核对'
  if (phase.value === 'speaking') return '小蜂在说话'
  if (muted.value) return '麦克风已关闭'
  return '小蜂在听'
})
let call: VoiceLink | undefined
let timer: ReturnType<typeof setInterval> | undefined
function dispose() {
  clearInterval(timer)
  timer = undefined
  state.voiceActive = false
  call?.close()
  call = undefined
}
function exit() {
  dispose()
  emit('exit')
}
function shrink() {
  if (active.value) state.supportOpen = false
  else exit()
}
function esc(event: KeyboardEvent) {
  if (event.key === 'Escape' && state.supportOpen && !document.querySelector('dialog[open]')) shrink()
}
function begin() {
  if (active.value) return
  state.voiceActive = true
  phase.value = 'connecting'
  muted.value = paused.value = changingMic.value = changingWait.value = blocked.value = false
  issue.value = ''
  latest.value = []
  elapsed.value = 0
  const id = state.authVersion
  const lookup = mallReader(mall, props.productId)
  const session: VoiceLink = new VoiceLink({
    state(status, holding) {
      if (session !== call) return
      phase.value = status
      paused.value = holding
      if (holding) latest.value = []
      if (!timer && controls.value) {
        const start = performance.now()
        timer = setInterval(() => {
          elapsed.value = Math.floor((performance.now() - start) / 1000)
        }, 500)
      }
    },
    caption(role, text) {
      if (session !== call || !captions.value) return
      latest.value = [...latest.value.slice(-1), { role, text }]
      void nextTick(() => {
        const log = panel.value?.querySelector('.call-log')
        if (log) log.scrollTop = log.scrollHeight
      })
    },
    blocked(value) {
      blocked.value = value
    },
    error(message) {
      if (session !== call) return
      dispose()
      phase.value = 'failed'
      issue.value = message
      if (!state.supportOpen) {
        notify(message)
        emit('exit')
      }
    },
    async order(): Promise<string> {
      if (!state.user || state.authVersion !== id) return 'login'
      if (!props.orderNo) return 'select'
      const selected = await mall.order(props.orderNo)
      return session === call && state.authVersion === id ? String(selected.orderStatus) : 'unavailable'
    },
    async lookup(payload) {
      if (!state.user || state.authVersion !== id) return 'login'
      const data = await lookup(payload)
      return session === call && state.authVersion === id ? data : 'unavailable'
    },
  })
  call = session
  void session.start(props.provider)
}
async function toggle(kind: 'mic' | 'wait') {
  const link = call
  const busy = kind === 'mic' ? changingMic : changingWait
  if (!link || busy.value || (kind === 'wait' && !controls.value)) return
  busy.value = true
  try {
    if (kind === 'mic') {
      await link.mute(!muted.value)
      if (link === call) muted.value = !muted.value
    } else {
      await link.sync(paused.value ? 'resume' : 'hold')
    }
  } catch {
    if (link !== call) return
    if (kind === 'wait') {
      paused.value = true
      notify('等待状态尚未同步，已暂停播放。请点继续重试。')
    } else notify('无法切换麦克风，请检查设备权限。')
  } finally {
    if (link === call) busy.value = false
  }
}
function hideCaptions() {
  captions.value = !captions.value
  latest.value = []
}
watch(() => state.authVersion, exit)
watch(
  () => state.supportOpen,
  (open) => {
    if (open) nextTick(() => panel.value?.focus())
  },
)
onMounted(() => {
  panel.value?.focus()
  window.addEventListener('pagehide', exit)
  window.addEventListener('keydown', esc)
})
onUnmounted(() => {
  dispose()
  window.removeEventListener('pagehide', exit)
  window.removeEventListener('keydown', esc)
})
</script>
<template>
  <div v-if="active && !state.supportOpen" class="call-mini">
    <button type="button" aria-label="展开语音通话" @click="state.supportOpen = true">
      <MicOff v-if="muted" :size="18" />
      <AudioLines v-else :size="19" />
      <span>
        {{ paused ? '正在等你' : muted ? '已静音' : '通话中' }}
        <b>{{ time }}</b>
      </span>
    </button>
    <button aria-label="挂断" type="button" @click="exit"><PhoneOff :size="18" /></button>
  </div>
  <aside v-else ref="panel" tabindex="-1" class="support-panel call-panel" aria-label="小蜂语音通话">
    <div class="call-bar">
      <button v-if="!active" class="icon" aria-label="返回文字客服" @click="exit">
        <ArrowLeft :size="20" />
      </button>
      <div class="call-symbol">
        <Headset :size="19" />
        小蜂 · AI 语音客服
      </div>
      <button v-if="active" class="icon" aria-label="收起通话" @click="shrink"><Minus :size="20" /></button>
    </div>
    <section class="call-center">
      <div
        class="call-emblem"
        :class="{ talking: phase === 'speaking' && !paused, still: paused || muted }"
      >
        <svg aria-hidden="true" viewBox="0 0 116 116" fill="none">
          <circle cx="58" cy="58" r="57" fill="currentColor" />
          <g stroke="#282419" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M47 40Q46 29 37 26M69 40Q70 29 79 26" />
            <path fill="#282419" d="M34 26a3 3 0 1 0 6 0a3 3 0 1 0-6 0M76 26a3 3 0 1 0 6 0a3 3 0 1 0-6 0" />
            <rect x="24" y="39" width="68" height="44" rx="22" fill="#fffbee" />
            <path v-if="paused" d="M38 61h10M68 61h10" />
            <path v-else d="M43 56v7M73 56v7" stroke-width="5" />
            <path d="M52 67q6 6 12 0" />
            <rect x="15" y="52" width="10" height="19" rx="5" fill="#282419" />
            <rect x="91" y="52" width="10" height="19" rx="5" fill="#282419" />
            <path d="M96 72q0 19-26 19M64 91h9" stroke-width="4" />
          </g>
        </svg>
      </div>
      <h2 role="status">{{ label }}</h2>
      <div class="call-clock" v-if="active">{{ time }}</div>
      <p v-if="!active && !issue" class="call-desc">
        直接说话，随时可以打断我。
        <br />
        需要离开一会儿，说声「等我一下」就好。
      </p>
      <p v-if="active && controls" class="call-desc">
        {{
          muted
            ? '已静音，先打开麦克风才能听见你'
            : paused
              ? '麦克风开着，说「我回来了」即可继续'
              : '麦克风已开启'
        }}
      </p>
      <p v-if="issue" role="alert" class="call-desc">{{ issue }}</p>
      <button v-if="blocked" class="call-play" @click="call?.enableSound()">
        <Volume2 :size="16" />
        点此播放客服声音
      </button>
    </section>
    <div v-if="active && captions && latest.length && !paused" role="log" class="call-log">
      <p v-for="(line, i) in latest" :key="i">
        <b>{{ line.role === 'user' ? '你' : '小蜂' }}</b>
        {{ line.text }}
      </p>
    </div>
    <div v-if="!active" class="call-join">
      <p>
        通话音频将通过 LiveKit 发送给{{
          provider === 'openai' ? ' OpenAI' : '硅基流动'
        }}。按需查询商品、购物车和所选订单状态，办理请回商城。等待时仍收音，可静音。请勿透露密码或验证码。
      </p>
      <button class="btn primary" @click="begin">
        <Phone :size="19" />
        {{ issue ? '重新拨打' : '开始通话' }}
      </button>
      <button class="call-back" @click="exit">使用文字客服</button>
    </div>
    <div v-else class="call-buttons">
      <button
        :disabled="phase === 'connecting' || changingMic"
        :aria-pressed="muted"
        @click="toggle('mic')"
      >
        <span>
          <MicOff v-if="muted" />
          <Mic v-else />
        </span>
        {{ muted ? '取消静音' : '静音' }}
      </button>
      <button :disabled="!controls || changingWait" :aria-pressed="paused" @click="toggle('wait')">
        <span>
          <Play v-if="paused" />
          <Pause v-else />
        </span>
        {{ paused ? '继续' : '等我一下' }}
      </button>
      <button :aria-pressed="captions" aria-label="字幕" @click="hideCaptions">
        <span><Captions /></span>
        字幕
      </button>
      <button class="call-end" @click="exit">
        <span><PhoneOff /></span>
        挂断
      </button>
    </div>
  </aside>
</template>
