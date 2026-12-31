<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import {
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Headset,
  KeyRound,
  LoaderCircle,
  LogOut,
  Network,
  RotateCcw,
  ShieldCheck,
  UserRound,
} from '@lucide/vue'
import ModelField from '../components/ModelField.vue'
import {
  adminAPI,
  AdminError,
  configured,
  pendingKeys,
  type Mode,
  type Settings,
  type VoiceConfig,
} from '../services/voiceAdmin'
import '../styles/voice-admin.css'

const modes = [
  {
    id: 'duplex',
    title: '实时全双工',
    detail: '语音模型边听边说，适合自然对话和随时插话。',
    icon: AudioLines,
    provider: 'OpenAI',
  },
  {
    id: 'pipeline',
    title: '分段语音',
    detail: '先识别意图，命中话术直接播报，未命中再问大模型。',
    icon: Network,
    provider: '硅基流动',
  },
] as const
const voices = {
  duplex: ['marin', 'cedar', 'beacon', 'cinder', 'stone', 'vesper'],
  pipeline: ['claire', 'anna', 'bella', 'diana', 'alex', 'benjamin', 'charles', 'david'],
}
const label = (mode: Mode) => modes.find((item) => item.id === mode)!
const account = ref('')
const password = ref('')
const busy = ref(true)
const error = ref('')
const notice = ref('')
const conflict = ref(false)
const unavailable = ref(false)
const saved = ref<Settings>()
const draft = ref<VoiceConfig>()
const drafts = reactive({ duplex: '', pipeline: '' })
const remove = reactive({ duplex: false, pipeline: false })
const changes = computed(() => pendingKeys(drafts, remove))
const dirty = computed(
  () =>
    !!saved.value &&
    (JSON.stringify(saved.value.config) !== JSON.stringify(draft.value) ||
      Object.keys(changes.value).length > 0),
)
const mode = computed(() => draft.value?.mode ?? 'duplex')
const provider = computed(() => label(mode.value).provider)
const source = computed(() => saved.value?.sources[mode.value] ?? 'empty')
const keyReady = computed(() => !!saved.value && configured(saved.value, mode.value, changes.value))
const keyLabel = computed(() => {
  if (remove[mode.value]) return saved.value?.environment[mode.value] ? '将使用服务端密钥' : '待移除'
  if (drafts[mode.value].trim()) return '待保存'
  return { saved: '已加密保存', environment: '服务端已配置', empty: '未配置', locked: '无法解密' }[
    source.value
  ]
})
const blocked = computed(() => !!draft.value?.enabled && !keyReady.value)
const tip = computed(() => {
  if (blocked.value) return '开启前请配置' + provider.value + '密钥。'
  if (dirty.value) return '保存后对新通话生效，已接通的通话不受影响。'
  return notice.value || '修改仅对新通话生效。'
})
function toggleRemoval() {
  drafts[mode.value] = ''
  remove[mode.value] = !remove[mode.value]
}
function clearSecrets() {
  password.value = drafts.duplex = drafts.pipeline = ''
  remove.duplex = remove.pipeline = false
}
function restore(value?: Settings) {
  clearSecrets()
  saved.value = value
  draft.value = value ? JSON.parse(JSON.stringify(value.config)) : undefined
  conflict.value = unavailable.value = false
  error.value = notice.value = ''
}
function problem(e: unknown, signingIn = false) {
  const expired = e instanceof AdminError && [401, 403].includes(e.status)
  if (expired) restore()
  if (e instanceof AdminError && e.status === 409) conflict.value = true
  if (!saved.value && !expired) unavailable.value = true
  if (!expired || signingIn) error.value = e instanceof AdminError ? e.message : '连接失败，请稍后重试。'
}
async function load(signIn = false) {
  busy.value = true
  error.value = notice.value = ''
  try {
    if (signIn) await adminAPI.login(account.value, password.value)
    restore(await adminAPI.read())
  } catch (e) {
    problem(e, signIn)
  } finally {
    password.value = ''
    busy.value = false
  }
}
async function save() {
  if (!saved.value || !draft.value || blocked.value || busy.value || !dirty.value || conflict.value) return
  error.value = notice.value = ''
  busy.value = true
  try {
    const result = await adminAPI.save(saved.value.version, draft.value, changes.value)
    restore(result)
    notice.value = '设置已保存，仅对新通话生效。'
  } catch (e) {
    problem(e, true)
  } finally {
    busy.value = false
  }
}
function discardable() {
  return !dirty.value || window.confirm('放弃尚未保存的设置？')
}
async function logout() {
  if (busy.value || !discardable()) return
  busy.value = true
  try {
    const result = await adminAPI.logout()
    restore()
    account.value = ''
    notice.value = result.revoked ? '已退出管理后台。' : '已移除本机登录信息。'
  } catch (e) {
    clearSecrets()
    error.value = '退出失败，请检查网络后重试。'
  } finally {
    busy.value = false
  }
}
function guard(event: BeforeUnloadEvent) {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = true
}
onBeforeRouteLeave(discardable)
onMounted(() => {
  window.addEventListener('beforeunload', guard)
  void load()
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', guard)
  clearSecrets()
})
</script>

<template>
  <div class="va">
    <header class="va-header">
      <div class="va-wrap">
        <div class="va-brand">
          <RouterLink class="brand" to="/admin/voice">
            <img src="/hive.svg" alt="" />
            HiveMall
          </RouterLink>
          <span>管理后台</span>
        </div>
        <div class="va-user">
          <RouterLink to="/" target="_blank" rel="noopener" class="link">
            前往商城
            <ArrowUpRight :size="16" />
          </RouterLink>
          <span v-if="saved" class="va-name">
            <UserRound :size="16" />
            {{ saved.admin }}
          </span>
          <button
            v-if="saved"
            class="icon"
            aria-label="退出登录"
            title="退出登录"
            :disabled="busy"
            @click="logout"
          >
            <LogOut :size="18" />
          </button>
        </div>
      </div>
    </header>

    <main v-if="!saved || !draft" class="va-entry">
      <p v-if="busy && !account" class="va-note" role="status">
        <LoaderCircle :size="18" class="va-spin" />
        正在读取设置
      </p>
      <form v-else class="va-login" @submit.prevent="load(true)">
        <span class="va-mark"><Headset :size="26" /></span>
        <h1>管理员登录</h1>
        <p>使用商城管理员账号管理语音客服</p>
        <template v-if="!unavailable">
          <label class="va-field">
            <span>管理员账号</span>
            <input
              required
              maxlength="64"
              v-model.trim="account"
              placeholder="请输入管理员账号"
              autocomplete="username"
            />
          </label>
          <label class="va-field">
            <span>密码</span>
            <input
              type="password"
              required
              v-model="password"
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </label>
        </template>
        <div v-if="error" class="va-message error" role="alert">
          <CircleAlert :size="16" />
          {{ error }}
        </div>
        <div v-else-if="notice" class="va-message" role="status">{{ notice }}</div>
        <button v-if="unavailable" type="button" class="btn full" @click="load()">重新连接</button>
        <button v-else type="submit" class="btn primary full" :disabled="busy || !account || !password">
          {{ busy ? '正在登录' : '登录管理后台' }}
        </button>
      </form>
    </main>

    <main v-else class="va-main va-wrap">
      <form @submit.prevent="save" autocomplete="off">
        <div class="va-title">
          <div>
            <h1>语音客服</h1>
            <p>管理商城网页端的语音通话与模型配置</p>
          </div>
          <button
            class="va-switch"
            type="button"
            role="switch"
            aria-label="开启语音客服"
            :aria-checked="draft.enabled"
            :disabled="busy"
            @click="draft.enabled = !draft.enabled"
          >
            <small v-if="dirty">待保存</small>
            <span>{{ draft.enabled ? '已开启' : '已关闭' }}</span>
            <i></i>
          </button>
        </div>
        <fieldset class="va-body" :disabled="busy">
          <section aria-labelledby="va-plan">
            <h2 id="va-plan">通话方案</h2>
            <div class="va-choices" role="radiogroup" aria-labelledby="va-plan">
              <label
                v-for="item in modes"
                :key="item.id"
                :class="['va-option', { selected: mode === item.id }]"
              >
                <input
                  type="radio"
                  name="mode"
                  :value="item.id"
                  v-model="draft.mode"
                  :aria-label="item.title"
                />
                <span class="va-mark"><component :is="item.icon" :size="24" /></span>
                <span>
                  <strong>{{ item.title }}</strong>
                  <small>{{ item.detail }}</small>
                </span>
                <i><Check v-if="mode === item.id" :size="14" :stroke-width="3" /></i>
              </label>
            </div>
          </section>
          <div class="va-settings">
            <section class="va-models" aria-labelledby="va-model">
              <h2 id="va-model">模型配置</h2>
              <div class="va-grid">
                <template v-if="mode === 'duplex'">
                  <ModelField
                    id="live"
                    label="实时语音模型"
                    v-model="draft.duplex.model"
                    :options="['gpt-live-1.1', 'gpt-live-1']"
                    live
                  />
                  <label class="va-field">
                    <span>任务委派</span>
                    <input
                      readonly
                      :value="saved.delegation === 'agent' ? '商城购物智能体 · 只读' : '基础意图路由'"
                    />
                  </label>
                </template>
                <template v-else>
                  <ModelField
                    id="asr"
                    label="语音识别 · ASR"
                    v-model="draft.pipeline.asr"
                    :options="['FunAudioLLM/SenseVoiceSmall', 'TeleAI/TeleSpeechASR']"
                  />
                  <ModelField
                    id="llm"
                    label="兜底模型 · LLM"
                    v-model="draft.pipeline.llm"
                    :options="['Qwen/Qwen3-8B', 'Qwen/Qwen3-14B', 'Qwen/Qwen3-32B']"
                  />
                  <ModelField
                    id="tts"
                    label="语音合成 · TTS"
                    v-model="draft.pipeline.tts"
                    :options="['FunAudioLLM/CosyVoice2-0.5B']"
                  />
                </template>
                <label class="va-field">
                  <span>客服音色</span>
                  <span class="va-select">
                    <select v-model="draft[mode].voice" aria-label="客服音色">
                      <option v-for="voice in voices[mode]" :key="voice" :value="voice">
                        {{ voice[0].toUpperCase() + voice.slice(1) }}
                      </option>
                    </select>
                    <ChevronDown :size="16" />
                  </span>
                </label>
              </div>
              <p v-if="mode === 'duplex'" class="va-note">
                {{
                  saved.delegation === 'agent'
                    ? '复用购物智能体的模型和知识库。通话只支持查询，办理请回商城。'
                    : '未配置购物智能体，当前使用本地规则和页面查询。'
                }}
              </p>
              <p v-else class="va-note">可选择预设或填写对应服务商的模型 ID。</p>
            </section>
            <section class="va-credentials" aria-labelledby="va-key-heading">
              <h2 id="va-key-heading">服务凭证</h2>
              <label class="va-field">
                <span class="va-key-head">
                  {{ provider }} API 密钥
                  <span :class="['va-source', { ready: keyReady }]">{{ keyLabel }}</span>
                </span>
                <span v-if="saved.can_store_keys" class="va-key-input">
                  <KeyRound :size="17" />
                  <input
                    type="password"
                    autocomplete="new-password"
                    spellcheck="false"
                    :key="mode"
                    :aria-label="provider + ' API 密钥'"
                    v-model="drafts[mode]"
                    :disabled="remove[mode]"
                    :placeholder="
                      remove[mode] ? '保存后移除' : keyReady ? '留空保留原密钥' : '请输入 API 密钥'
                    "
                    minlength="12"
                    maxlength="512"
                  />
                </span>
              </label>
              <p class="va-note" v-if="!saved.can_store_keys">
                请先在语音服务设置 VOICE_CONFIG_KEY，随后可在此管理密钥。
              </p>
              <p class="va-note" v-else>
                <ShieldCheck :size="16" />
                密钥仅在服务端加密保存，无法回显。
              </p>
              <button
                type="button"
                v-if="source === 'saved' || source === 'locked'"
                class="link va-remove"
                @click="toggleRemoval"
              >
                {{ remove[mode] ? '撤销移除' : saved.environment[mode] ? '恢复服务端密钥' : '移除密钥' }}
              </button>
            </section>
          </div>
          <footer class="va-actions" :class="{ pending: dirty }">
            <div aria-live="polite">
              <p v-if="error" class="va-message error" role="alert">
                <CircleAlert :size="16" />
                {{ error }}
              </p>
              <p v-else class="va-message" :class="{ warning: blocked, success: notice && !dirty }">
                <CircleAlert v-if="blocked" :size="16" />
                <CircleCheck v-else-if="notice && !dirty" :size="16" />
                <span v-else class="va-dot" :class="{ active: saved.config.enabled }"></span>
                <span>
                  <b v-if="!blocked && (dirty || !notice)">
                    当前{{ saved.config.enabled ? '使用' + label(saved.config.mode).title : '未开启' }}
                  </b>
                  {{ tip }}
                </span>
              </p>
            </div>
            <div>
              <button v-if="conflict" class="btn outline" type="button" @click="discardable() && load()">
                <RotateCcw :size="15" />
                重新加载
              </button>
              <button v-else class="btn outline" type="button" :disabled="!dirty" @click="restore(saved)">
                撤销更改
              </button>
              <button class="btn primary" type="submit" :disabled="blocked || !dirty || conflict || busy">
                {{ busy ? '正在保存' : '保存设置' }}
              </button>
            </div>
          </footer>
        </fieldset>
      </form>
    </main>
  </div>
</template>
