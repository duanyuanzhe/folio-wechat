<script setup lang="ts">
import { ref, watch, nextTick, onBeforeUnmount, computed } from 'vue'
import {
  Smartphone,
  Monitor,
  Link2,
  Link2Off,
  Maximize2,
  Minimize2,
  Signal,
  Wifi,
  BatteryFull,
} from '@lucide/vue'
defineProps<{ html: string; paper: string }>()
const emit = defineEmits<{ scrollRatio: [ratio: number] }>()
const screen = ref<HTMLElement>()
const device = ref<'mobile' | 'desktop'>('mobile')
const expanded = ref(false)
const sync = ref(true)
const topRatio = ref(0)
let ignore = 0
function track() {
  const node = screen.value
  if (!node || performance.now() < ignore) return
  topRatio.value = node.scrollTop / Math.max(1, node.scrollHeight - node.clientHeight)
  if (sync.value) emit('scrollRatio', topRatio.value)
}
function scrollToRatio(n: number) {
  const node = screen.value
  if (!node) return
  ignore = performance.now() + 80
  node.scrollTop = n * (node.scrollHeight - node.clientHeight)
}
function setScrollRatio(n: number) {
  if (!sync.value) return
  topRatio.value = n
  scrollToRatio(n)
}
function escape(e: KeyboardEvent) {
  if (e.key === 'Escape' && expanded.value) expanded.value = false
}
watch(expanded, (on) => {
  if (on) window.addEventListener('keydown', escape)
  else window.removeEventListener('keydown', escape)
})
onBeforeUnmount(() => window.removeEventListener('keydown', escape))
watch([device, expanded], () => {
  nextTick(() => scrollToRatio(topRatio.value))
})
const description = computed(() => (device.value === 'mobile' ? '手机预览' : '电脑预览'))
defineExpose({ setScrollRatio })
</script>
<template>
  <div class="reader pane" :class="{ expanded }">
    <div class="reader-head">
      <div class="device-switch">
        <button
          :class="{ selected: device === 'mobile' }"
          aria-label="手机预览"
          title="手机预览"
          @click="device = 'mobile'"
        >
          <Smartphone :size="15" />手机
        </button>
        <button
          :class="{ selected: device === 'desktop' }"
          aria-label="电脑预览"
          title="电脑预览"
          @click="device = 'desktop'"
        >
          <Monitor :size="16" />电脑
        </button>
      </div>
      <div class="reader-tools">
        <button
          class="icon"
          :class="{ linked: sync }"
          :title="sync ? '关闭同步滚动' : '开启同步滚动'"
          aria-label="同步滚动"
          :aria-pressed="sync"
          @click="sync = !sync"
        >
          <Link2 v-if="sync" :size="17" /><Link2Off v-else :size="17" />
        </button>
        <button
          class="icon"
          :title="expanded ? '退出大屏' : '大屏预览'"
          :aria-label="expanded ? '退出大屏' : '大屏预览'"
          @click="expanded = !expanded"
        >
          <Minimize2 v-if="expanded" :size="16" /><Maximize2 v-else :size="16" />
        </button>
      </div>
    </div>
    <div class="preview-space" :class="device" :style="{ '--page': paper }">
      <div class="frame">
        <div v-if="device === 'mobile'" class="system-bar" aria-hidden="true">
          <b>9:41</b><span class="notch"></span>
          <div>
            <Signal :size="15" :stroke-width="3" /><Wifi :size="14" :stroke-width="2.6" /><BatteryFull
              :size="19"
              :stroke-width="2.1"
            />
          </div>
        </div>
        <div v-else class="window-bar" aria-hidden="true"><i /><i /><i /></div>
        <div
          ref="screen"
          class="scroll-page"
          tabindex="0"
          :aria-label="description"
          @scroll.passive="track"
          @click="
            (e) => {
              if ((e.target as Element)?.closest('a')) e.preventDefault()
            }
          "
          v-html="html"
        ></div>
        <div v-if="device === 'mobile'" class="chin" aria-hidden="true"><i /></div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.reader {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: #edf1ef;
  background-image: radial-gradient(#ced9d480 0.78px, transparent 0.9px);
  background-size: 15px 15px;
  position: relative;
}
.reader.expanded {
  position: fixed;
  inset: 0;
  z-index: 30;
  border-radius: 0;
}
.reader-head {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  flex: 0 0 64px;
}
.device-switch {
  display: flex;
  align-items: center;
  border-radius: 9px;
  background: #dfe6e380;
  padding: 3px;
  border: 1px solid #dce3e080;
}
.device-switch button {
  gap: 5px;
  border-radius: 7px;
  width: 74px;
  height: 29px;
  color: #6a7871;
  font-size: 12.5px;
}
.device-switch .selected {
  background: #fff;
  color: var(--ink);
  box-shadow: 0 1px 4px #27373016;
  font-weight: 600;
}
.reader-tools {
  position: absolute;
  display: flex;
  right: 17px;
  align-items: center;
  gap: 2px;
}
.reader-tools button {
  height: 29px;
  width: 29px;
  color: #66716d;
}
.reader-tools .linked {
  color: var(--brand);
}
.reader-tools button:hover {
  background: #fff;
}
.preview-space {
  padding: 3px 19px 24px;
  display: flex;
  min-height: 0;
  flex: 1;
  align-items: center;
  justify-content: center;
}
.frame {
  background: var(--page);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow:
    0 18px 32px -14px #1d312d36,
    0 2px 5px #131b1926;
  height: 100%;
  width: 100%;
  isolation: isolate;
}
.mobile .frame {
  width: min(100%, 389px);
  border: 6px solid #202623;
  outline: 1.5px solid #79817e;
  outline-offset: -2px;
  border-radius: 44px;
  max-height: 846px;
}
.system-bar {
  color: #171d1a;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 23px 0 28px;
  height: 43px;
  flex-shrink: 0;
}
.system-bar b {
  font-size: 14px;
  letter-spacing: 0.15px;
}
.system-bar > div {
  display: flex;
  align-items: center;
  gap: 5px;
}
.notch {
  position: absolute;
  top: 9px;
  left: 50%;
  transform: translateX(-50%);
  height: 24px;
  width: 92px;
  border-radius: 25px;
  background: #171c1a;
}
.chin {
  height: 20px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.chin i {
  width: 115px;
  height: 4px;
  border-radius: 10px;
  background: #141a17;
}
.scroll-page {
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  overscroll-behavior: contain;
  flex: 1;
  outline: none;
}
.scroll-page::-webkit-scrollbar {
  display: none;
}
.desktop .frame {
  width: min(100%, 716px);
  border: 1px solid #d7dfdc;
  border-radius: 14px;
  box-shadow: 0 8px 24px #3149300e;
}
.window-bar {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 0 15px;
  height: 36px;
  border-bottom: 1px solid var(--line);
  background: #fbfcfb;
}
.window-bar i {
  background: #d2dcd7;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
@media (max-height: 750px) {
  .reader-head {
    flex-basis: 55px;
  }
  .preview-space {
    padding-bottom: 16px;
  }
}
@media (max-width: 1180px) {
  .reader-tools {
    right: 9px;
  }
  .preview-space {
    padding-left: 14px;
    padding-right: 14px;
  }
}
@media (max-width: 400px) {
  .device-switch button {
    width: 60px;
  }
  .reader-tools {
    right: 3px;
  }
  .preview-space {
    padding-bottom: 14px;
  }
}
</style>
