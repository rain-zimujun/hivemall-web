<script setup lang="ts">
import { Inbox, LoaderCircle, AlertCircle } from '@lucide/vue'
defineProps<{ busy?: boolean; error?: string; title?: string; note?: string; retry?: () => void }>()
</script>
<template>
  <section class="status-box" :role="error ? 'alert' : 'status'">
    <LoaderCircle v-if="busy" class="spin" :size="32" />
    <AlertCircle v-else-if="error" :size="34" />
    <Inbox v-else :size="38" />
    <h2>{{ busy ? '正在加载…' : error || title }}</h2>
    <p v-if="note && !busy">{{ note }}</p>
    <button v-if="error && retry" class="btn outline" @click="retry">重新加载</button>
    <slot v-if="!busy" />
  </section>
</template>
