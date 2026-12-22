<script setup lang="ts">
import { ref } from 'vue'
import Modal from './Modal.vue'
import { errorText, loadUser, mall, notify, state } from '../store'
import { demo } from '../mode'
const register = ref(false),
  phone = ref(''),
  password = ref(''),
  error = ref(''),
  busy = ref(false)
async function send() {
  if (busy.value) return
  error.value = ''
  if (!demo && !/^1\d{10}$/.test(phone.value)) {
    error.value = '请填写 11 位手机号'
    return
  }
  busy.value = true
  try {
    if (register.value) {
      await mall.register(phone.value, password.value)
      register.value = false
      notify('注册成功，请登录')
      return
    }
    await mall.login(phone.value, password.value)
    await loadUser()
    state.loginOpen = false
    notify('欢迎回来，' + state.user?.nickName)
  } catch (e) {
    error.value = errorText(e)
  } finally {
    password.value = ''
    busy.value = false
  }
}
function toggleRegistration() {
  register.value = !register.value
  error.value = ''
  password.value = ''
}
</script>
<template>
  <Modal
    :title="demo ? '本地体验' : register ? '注册 HiveMall' : '登录 HiveMall'"
    :busy="busy"
    @close="state.loginOpen = false"
  >
    <form class="stack" @submit.prevent="send">
      <p v-if="demo">体验账号只使用本地示例数据，无需手机号和密码。</p>
      <template v-else>
        <label>
          手机号码
          <input
            v-model.trim="phone"
            inputmode="tel"
            maxlength="11"
            autocomplete="username"
            placeholder="请输入手机号码"
            required
          />
        </label>
        <label>
          密码
          <input
            v-model="password"
            type="password"
            :autocomplete="register ? 'new-password' : 'current-password'"
            :minlength="register ? 6 : 1"
            maxlength="64"
            required
            placeholder="请输入密码"
          />
        </label>
      </template>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <button type="submit" class="btn primary full" :disabled="busy">
        {{ busy ? '请稍候…' : demo ? '进入体验账号' : register ? '注册' : '登录' }}
      </button>
      <button v-if="!demo" type="button" :disabled="busy" class="link center" @click="toggleRegistration">
        {{ register ? '已有账号，返回登录' : '没有账号？立即注册' }}
      </button>
    </form>
  </Modal>
</template>
