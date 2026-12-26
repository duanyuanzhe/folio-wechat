<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { X } from '@lucide/vue'
defineProps<{ title: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const root = ref<HTMLDialogElement>()
onMounted(() => root.value?.showModal())
function outside(e: MouseEvent) {
  if (e.target !== root.value) return
  const r = root.value!.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    emit('close')
}
</script>
<template>
  <dialog
    ref="root"
    class="dialog"
    :class="{ wide }"
    :aria-label="title"
    @cancel.prevent="emit('close')"
    @click="outside"
  >
    <header>
      <h2>{{ title }}</h2>
      <button class="icon" aria-label="关闭" @click="emit('close')"><X :size="19" /></button>
    </header>
    <div class="dialog-body"><slot /></div>
  </dialog>
</template>
