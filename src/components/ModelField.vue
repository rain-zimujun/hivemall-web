<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
const model = defineModel<string>({ required: true })
defineProps<{ label: string; id: string; options: string[]; live?: boolean }>()
function pick(event: Event) {
  const select = event.target as HTMLSelectElement
  model.value = select.value
}
</script>
<template>
  <div class="va-field">
    <label :for="id">{{ label }}</label>
    <div class="va-picker">
      <input
        v-model.trim="model"
        :id="id"
        required
        maxlength="100"
        autocomplete="off"
        spellcheck="false"
        autocapitalize="off"
        :placeholder="options[0]"
        :pattern="
          live
            ? 'gpt\\x2dlive\\x2d[0-9][A-Za-z0-9._\\x2d]*'
            : '[a-zA-Z0-9][a-zA-Z0-9._\\x2d]*(\\x2f[a-zA-Z0-9][a-zA-Z0-9._\\x2d]*){0,3}'
        "
        :title="
          live ? '请填写 GPT-Live 系列模型 ID' : '请填写模型 ID，可包含英文、数字、下划线、点、短横线和斜杠'
        "
      />
      <span>
        <ChevronDown :size="16" />
        <select
          :aria-label="'选择预设 · ' + label"
          :title="'选择预设 · ' + label"
          :value="model"
          @change="pick"
        >
          <option v-for="item in options" :key="item" :value="item">{{ item }}</option>
        </select>
      </span>
    </div>
  </div>
</template>
