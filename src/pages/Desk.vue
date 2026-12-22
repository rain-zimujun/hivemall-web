<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { SendHorizontal } from '@lucide/vue'
import { link, type ChatLine, type DeskLink } from '../services/desk'
const room = String(useRoute().query.room || '')
const lines = ref<ChatLine[]>([]),
  status = ref('等待连接'),
  text = ref(''),
  feed = ref<HTMLDivElement>()
let bus: DeskLink | undefined
const seat = crypto.randomUUID()
function scroll() {
  nextTick(() => {
    if (feed.value) feed.value.scrollTop = feed.value.scrollHeight
  })
}
function send() {
  if (!text.value.trim() || status.value !== '接待中') return
  const value = text.value.trim()
  lines.value.push({ from: 'staff', text: value })
  bus?.send({ type: 'message', from: 'staff', seat, text: value })
  text.value = ''
  scroll()
}
function close() {
  if (status.value === '接待中') bus?.send({ type: 'leave', seat })
  bus?.close()
  bus = undefined
  status.value = '接待结束'
}
let timer: ReturnType<typeof setTimeout>
onMounted(() => {
  if (!/^[a-f\d-]{36}$/.test(room) || !window.BroadcastChannel) {
    status.value = '请从客服面板打开演示坐席页'
    return
  }
  bus = link(room, (e) => {
    if (e.type === 'end') {
      bus?.close()
      status.value = '会话已关闭'
      return
    }
    if (e.seat !== seat) return
    if (e.type === 'history') {
      lines.value = e.lines
      status.value = '待接单'
      scroll()
    }
    if (e.type === 'joined') status.value = '接待中'
    if (e.type === 'busy') status.value = '已有其他坐席接待'
    if (e.type === 'message' && e.from === 'user') {
      lines.value.push({ from: 'user', text: e.text })
      scroll()
    }
  })
  bus.send({ type: 'hello', seat })
  timer = setTimeout(() => {
    if (status.value === '等待连接') status.value = '连接超时，请从客服面板重新打开'
  }, 3500)
  window.addEventListener('pagehide', close)
})
onUnmounted(() => {
  clearTimeout(timer)
  window.removeEventListener('pagehide', close)
  close()
})
</script>
<template>
  <main class="desk wrap">
    <div class="title-row">
      <span class="brand">
        <img src="/hive.svg" alt="" />
        HiveMall
      </span>
      <small>本地演示 · 坐席工作台</small>
    </div>
    <section class="box">
      <div class="title-row">
        <h1>商城咨询</h1>
        <b class="tag">{{ status }}</b>
        <button
          v-if="status === '待接单'"
          class="btn primary small"
          @click="bus?.send({ type: 'claim', seat })"
        >
          接单
        </button>
        <button v-if="status === '接待中'" class="btn outline small" @click="close">结束接待</button>
      </div>
      <p class="hint">与同一浏览器中的商城标签页对话。请保留原标签页，不要输入真实个人信息。</p>
      <div class="chat-feed" ref="feed" aria-live="polite">
        <div
          class="line"
          :class="l.from === 'staff' ? 'user' : l.from === 'system' ? 'system' : 'bot'"
          v-for="(l, i) in lines"
          :key="i"
        >
          <small v-if="l.from !== 'system'">
            {{ l.from === 'staff' ? '我' : l.from === 'user' ? '顾客' : '小蜂客服' }}
          </small>
          <p>{{ l.text }}</p>
        </div>
      </div>
      <form class="compose" @submit.prevent="send">
        <input
          v-model="text"
          aria-label="坐席回复"
          maxlength="300"
          :disabled="status !== '接待中'"
          :placeholder="status === '接待中' ? '输入回复内容' : '接单后可回复'"
        />
        <button class="btn primary" :disabled="!text.trim() || status !== '接待中'">
          发送
          <SendHorizontal :size="16" />
        </button>
      </form>
    </section>
  </main>
</template>
