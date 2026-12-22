<script setup lang="ts">
import { watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import Header from './components/Header.vue'
import StatusBox from './components/StatusBox.vue'
import Login from './components/Login.vue'
import Support from './components/Support.vue'
import { state, boot, toast, showSupport } from './store'
import { demo } from './mode'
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
onMounted(() => {
  if (!location.hash.startsWith('#/desk') || !demo) void boot()
})
</script>
<template>
  <template v-if="route.path === '/desk'"><RouterView /></template>
  <template v-else>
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
      </div>
    </footer>
    <Support :key="state.supportVersion" />
    <Login v-if="state.loginOpen" />
  </template>
  <Transition name="toast">
    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </Transition>
</template>
