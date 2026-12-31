<script setup lang="ts">
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import Header from './components/Header.vue'
import StatusBox from './components/StatusBox.vue'
import Login from './components/Login.vue'
import Support from './components/Support.vue'
import { state, boot, toast, showSupport } from './store'
import { demo } from './mode'
const voiceAdmin = import.meta.env.VITE_VOICE_ENABLED === 'true'
const route = useRoute()
function focusMain() {
  document.getElementById('main')?.focus()
}
watch(
  () => [route.fullPath, state.userReady, !!state.user],
  () => {
    if (state.userReady && route.meta.member && !state.user) state.loginOpen = true
  },
)
let booted = false
watch(
  // The initial route and the resolved home page both have '/' as their path.
  () => route.matched,
  () => {
    if (!booted && route.matched.length && !route.meta.admin && route.path !== '/desk') {
      booted = true
      void boot()
    }
  },
  { immediate: true },
)
</script>
<template>
  <template v-if="route.path === '/desk' || route.meta.admin"><RouterView /></template>
  <template v-else-if="route.matched.length">
    <a class="skip" href="#main" @click.prevent="focusMain">跳到主要内容</a>
    <Header />
    <main id="main" tabindex="-1">
      <StatusBox
        v-if="route.meta.member && !state.user"
        :busy="!state.userReady"
        title="登录后查看"
        note="登录后可查看个人订单、购物车及收货地址。"
      >
        <button class="btn" @click="state.loginOpen = true">登录</button>
      </StatusBox>
      <RouterView v-else :key="route.fullPath + '-' + state.authVersion" />
    </main>
    <footer class="wrap foot">
      <div>
        <b>HiveMall</b>
        <span>{{ demo ? '本地体验 · 示例商品与订单' : '蜂巢商城' }}</span>
      </div>
      <div>
        <RouterLink to="/orders">我的订单</RouterLink>
        <RouterLink to="/account">收货地址</RouterLink>
        <button @click="showSupport()">联系客服</button>
        <RouterLink v-if="voiceAdmin" to="/admin/voice" target="_blank" rel="noopener">管理后台</RouterLink>
      </div>
    </footer>
    <Support :key="state.supportVersion" />
    <Login v-if="state.loginOpen" />
  </template>
  <Transition name="toast">
    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </Transition>
</template>
