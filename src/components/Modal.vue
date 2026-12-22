<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X } from '@lucide/vue'
defineProps<{ title: string; busy?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const modal = ref<HTMLDialogElement>()
onMounted(() => modal.value?.showModal())
onBeforeUnmount(() => modal.value?.close())
</script>
<template>
  <Teleport to="body">
    <dialog
      class="modal"
      ref="modal"
      :aria-label="title"
      @cancel.prevent="!busy && emit('close')"
      @click.self="!busy && emit('close')"
    >
      <div class="modal-inner">
        <div class="title-row">
          <h2>{{ title }}</h2>
          <button class="icon" aria-label="关闭" :disabled="busy" @click="emit('close')">
            <X :size="20" />
          </button>
        </div>
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>
