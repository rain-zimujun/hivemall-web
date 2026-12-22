<script setup lang="ts">
import { Minus, Plus } from '@lucide/vue'
defineProps<{ count: number; busy?: boolean }>()
const emit = defineEmits<{ change: [n: number] }>()
</script>
<template>
  <div class="quantity">
    <button
      type="button"
      aria-label="减少数量"
      :disabled="busy || count <= 1"
      @click="emit('change', count - 1)"
    >
      <Minus :size="15" />
    </button>
    <output>{{ count }}</output>
    <button
      type="button"
      aria-label="增加数量"
      :disabled="busy || count >= 5"
      @click="emit('change', count + 1)"
    >
      <Plus :size="15" />
    </button>
  </div>
</template>
