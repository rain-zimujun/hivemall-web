<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  Plus,
  PencilLine,
  Trash2,
  Package,
  Heart,
  Headset,
  ChevronRight,
  UserRound,
  MapPin,
  LogOut,
} from '@lucide/vue'
import { addressText, masked, type Address } from '../domain'
import {
  state,
  mall,
  loadAddresses,
  resetSession,
  notify,
  readFavs,
  report,
  errorText,
  showSupport,
} from '../store'
import { demo } from '../mode'
import { demoKey } from '../services/demo'
import AddressForm from '../components/AddressForm.vue'
import Modal from '../components/Modal.vue'
const router = useRouter()
const editing = ref(false),
  edit = ref<Address>(),
  remove = ref<Address>(),
  busy = ref(false),
  reset = ref(false),
  problem = ref('')
function editAddress(a?: Address) {
  edit.value = a
  editing.value = true
}
async function load() {
  problem.value = ''
  try {
    await loadAddresses()
  } catch (e) {
    problem.value = errorText(e)
    report(e)
  }
}
async function del() {
  if (!remove.value || busy.value) return
  busy.value = true
  try {
    await mall.removeAddress(remove.value.addressId)
    remove.value = undefined
    await load()
    notify('地址已删除')
  } catch (e) {
    report(e)
  } finally {
    busy.value = false
  }
}
async function logout() {
  if (busy.value) return
  busy.value = true
  try {
    await mall.logout()
  } catch (e) {
    report(e)
  } finally {
    await router.replace('/')
    resetSession()
    readFavs()
    state.authVersion++
    busy.value = false
  }
}
function restore() {
  sessionStorage.removeItem(demoKey)
  localStorage.removeItem('hivemall.favs.demo')
  location.reload()
}
onMounted(load)
</script>
<template>
  <div class="wrap page">
    <div class="bread">
      <RouterLink to="/">首页</RouterLink>
      <ChevronRight />
      个人中心
    </div>
    <div class="title-row">
      <h1 class="page-title">个人中心</h1>
      <button class="link" :disabled="busy" @click="logout">
        <LogOut :size="17" />
        退出登录
      </button>
    </div>
    <div class="account">
      <div class="box profile">
        <div class="avatar"><UserRound /></div>
        <h2>{{ state.user?.nickName }}</h2>
        <p>{{ masked(state.user?.loginName) }}</p>
        <small v-if="demo" class="tag">本地体验账号</small>
        <RouterLink to="/orders">
          <Package />
          我的订单
          <ChevronRight />
        </RouterLink>
        <RouterLink to="/favorites">
          <Heart />
          我的收藏
          <ChevronRight />
        </RouterLink>
        <button @click="showSupport()">
          <Headset />
          智能客服
          <ChevronRight />
        </button>
        <button v-if="demo" class="link reset" @click="reset = true">重置体验数据</button>
      </div>
      <section class="box addresses">
        <div class="title-row">
          <h2>
            <MapPin :size="19" />
            收货地址
          </h2>
          <button class="btn small primary" @click="editAddress()">
            <Plus :size="16" />
            新增地址
          </button>
        </div>
        <p v-if="problem" class="error">
          {{ problem }}
          <button class="link" @click="load">重试</button>
        </p>
        <p class="muted no-address" v-else-if="!state.addresses.length">还没有收货地址。</p>
        <article class="address-line" v-for="a in state.addresses" :key="a.addressId">
          <div>
            <b>{{ a.userName }}</b>
            　{{ masked(a.userPhone) }}
            <small class="tag" v-if="a.defaultFlag">默认</small>
            <em>{{ addressText(a) }}</em>
          </div>
          <div class="tools">
            <button class="icon" aria-label="编辑地址" @click="editAddress(a)">
              <PencilLine :size="18" />
            </button>
            <button class="icon" aria-label="删除地址" @click="remove = a"><Trash2 :size="18" /></button>
          </div>
        </article>
      </section>
    </div>
    <AddressForm v-if="editing" :address="edit" @close="editing = false" @saved="editing = false" />
    <Modal v-if="remove" title="删除收货地址？" :busy="busy" @close="remove = undefined">
      <p>{{ addressText(remove) }}</p>
      <div class="actions">
        <button class="btn outline" @click="remove = undefined">取消</button>
        <button class="btn" :disabled="busy" @click="del">确认删除</button>
      </div>
    </Modal>
    <Modal v-if="reset" title="重置体验数据？" @close="reset = false">
      <p>将恢复演示购物车、地址与订单，并清空本地体验收藏。</p>
      <div class="actions">
        <button class="btn outline" @click="reset = false">取消</button>
        <button class="btn" @click="restore">确认重置</button>
      </div>
    </Modal>
  </div>
</template>
