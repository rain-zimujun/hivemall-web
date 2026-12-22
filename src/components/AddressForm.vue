<script setup lang="ts">
import { ref } from 'vue'
import { demo } from '../mode'
import type { Address } from '../domain'
import { state, mall, errorText, loadAddresses, notify } from '../store'
import Modal from './Modal.vue'
const props = defineProps<{ address?: Address }>()
const emit = defineEmits<{ close: []; saved: [id: number] }>()
const form = ref<Address>(
  props.address
    ? { ...props.address }
    : {
        addressId: 0,
        userName: '',
        userPhone: '',
        provinceName: '',
        cityName: '',
        regionName: '',
        detailAddress: '',
        defaultFlag: state.addresses.length ? 0 : 1,
      },
)
const busy = ref(false),
  error = ref('')
async function submit() {
  if (busy.value) return
  if (!/^1\d{10}$/.test(form.value.userPhone)) {
    error.value = '请输入正确的手机号'
    return
  }
  if (Object.values(form.value).some((v) => typeof v === 'string' && !v.trim())) {
    error.value = '请填写完整收货信息'
    return
  }
  const existing = state.addresses.map((a) => a.addressId)
  busy.value = true
  try {
    await mall.saveAddress(form.value)
    await loadAddresses()
    notify('收货地址已保存')
    emit(
      'saved',
      form.value.addressId || state.addresses.find((a) => !existing.includes(a.addressId))?.addressId || 0,
    )
  } catch (e) {
    error.value = errorText(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <Modal :title="address ? '编辑地址' : '新增地址'" :busy="busy" @close="emit('close')">
    <form class="stack" @submit.prevent="submit">
      <p v-if="demo" class="hint">仅保存在当前标签页。请使用示例信息。</p>
      <label>
        收货人
        <input
          required
          v-model.trim="form.userName"
          autocomplete="name"
          maxlength="20"
          placeholder="姓名"
        />
      </label>
      <label>
        手机号码
        <input
          required
          v-model.trim="form.userPhone"
          autocomplete="tel"
          type="tel"
          maxlength="11"
          placeholder="11 位手机号"
        />
      </label>
      <div class="regions">
        <label>
          省份
          <input required v-model.trim="form.provinceName" maxlength="24" placeholder="省 / 市" />
        </label>
        <label>
          城市
          <input required v-model.trim="form.cityName" maxlength="24" placeholder="城市" />
        </label>
        <label>
          区县
          <input required v-model.trim="form.regionName" maxlength="24" placeholder="区 / 县" />
        </label>
      </div>
      <label>
        详细地址
        <textarea
          v-model.trim="form.detailAddress"
          maxlength="150"
          rows="2"
          required
          placeholder="街道、楼栋及门牌号"
        ></textarea>
      </label>
      <label class="tick">
        <input type="checkbox" :true-value="1" :false-value="0" v-model="form.defaultFlag" />
        设为默认地址
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn primary" type="submit" :disabled="busy">
        {{ busy ? '保存中…' : '保存地址' }}
      </button>
    </form>
  </Modal>
</template>
