<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Palette,
  Blocks,
  ChevronRight,
  Check,
  RotateCcw,
  SlidersHorizontal,
  Minus,
  Plus,
  Pipette,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Lightbulb,
  PencilLine,
  Info,
  TriangleAlert,
  TextQuote,
  AlignCenter,
  Table2,
  SquareDashed,
  ChevronsRight,
  Images,
  Image,
  GalleryHorizontal,
  Flag,
  ChevronDown,
} from '@lucide/vue'
import type { StyleSettings } from '../core/types'
import { themes, defaultSettings, sliders } from '../core/themes'
import DialogBox from './DialogBox.vue'

const settings = defineModel<StyleSettings>({ required: true })
const emit = defineEmits<{ insert: [html: string]; photos: [cols: number]; notify: [message: string] }>()
const mode = ref<'style' | 'blocks'>('style')
const all = ref(false)
const current = computed(() => themes.find((t) => t.id === settings.value.themeId) ?? themes[0])
const accent = computed(() => settings.value.accent || current.value.accent)
const visible = computed(() =>
  themes.slice(0, 6).includes(current.value)
    ? themes.slice(0, 6)
    : [...themes.slice(0, 5), current.value],
)
const swatches = computed(() => [
  current.value.accent,
  '#377ac2',
  '#7c64b8',
  '#ca6066',
  '#d58b35',
  '#303a41',
])
const inColor = computed(() => !swatches.value.includes(accent.value))
function choose(id: string) {
  settings.value = { ...settings.value, themeId: id, accent: '', font: 'theme' }
  all.value = false
}
function reset() {
  settings.value = { ...defaultSettings, themeId: current.value.id }
  emit('notify', '已恢复「' + current.value.name + '」的默认设置')
}
function bump(row: (typeof sliders)[number], sign: number) {
  settings.value[row.key] = Number(
    Math.min(row.max, Math.max(row.min, settings.value[row.key] + row.step * sign)).toFixed(2),
  )
}
const groups = [
  {
    title: '图片布局',
    items: [
      { icon: Image, label: '单图', body: 1 },
      { icon: Images, label: '双图并排', body: 2 },
      { icon: GalleryHorizontal, label: '三图并排', body: 3 },
      {
        icon: AlignCenter,
        label: '图片说明',
        body: '<aside data-callout="caption">在这里填写图片说明</aside>',
      },
    ],
  },
  {
    title: '文章结构',
    items: [
      { icon: Heading2, label: '小标题', body: '<h2>章节标题</h2>' },
      { icon: Heading3, label: '三级标题', body: '<h3>小节标题</h3>' },
      {
        icon: List,
        label: '项目列表',
        body: '<ul><li><p>清单第 1 项</p></li><li><p>清单第 2 项</p></li></ul>',
      },
      {
        icon: ListOrdered,
        label: '编号列表',
        body: '<ol><li><p>第一步</p></li><li><p>第二步</p></li></ol>',
      },
      { icon: Minus, label: '分割线', body: '<hr>' },
      {
        icon: Table2,
        label: '表格',
        body: '<table><tbody><tr><th>名称</th><th>内容</th></tr><tr><td>项目一</td><td>说明</td></tr><tr><td>项目二</td><td>说明</td></tr></tbody></table>',
      },
    ],
  },
  {
    title: '重点与注释',
    items: [
      { icon: Quote, label: '引用', body: '<blockquote><p>在这里写下你喜欢的句子。</p></blockquote>' },
      { icon: TextQuote, label: '金句', body: '<aside data-callout="quote">一句话，留给读者。</aside>' },
      {
        icon: PencilLine,
        label: '内容摘要',
        body: '<aside data-callout="summary">为这篇文章写一段简短的导读。</aside>',
      },
      {
        icon: SquareDashed,
        label: '内容卡片',
        body: '<aside data-callout="card"><strong>卡片标题</strong><br>在这里填写详细内容。</aside>',
      },
      { icon: Info, label: '注释', body: '<aside data-callout="note">在这里添加补充说明。</aside>' },
      { icon: Lightbulb, label: '小贴士', body: '<aside data-callout="tip">写一条实用小贴士。</aside>' },
      {
        icon: TriangleAlert,
        label: '提醒',
        body: '<aside data-callout="warning">在这里填写注意事项。</aside>',
      },
      {
        icon: ChevronsRight,
        label: '操作步骤',
        body: '<aside data-callout="step">步骤一 · 填写操作说明</aside>',
      },
      { icon: Flag, label: '文末落款', body: '<aside data-callout="end">感谢阅读 · 下期见</aside>' },
    ],
  },
]
</script>
<template>
  <div class="inspector pane">
    <div class="tabs">
      <button :class="{ active: mode === 'style' }" @click="mode = 'style'">
        <Palette :size="17" />排版样式
      </button>
      <button :class="{ active: mode === 'blocks' }" @click="mode = 'blocks'">
        <Blocks :size="17" />插入组件
      </button>
    </div>
    <div v-if="mode === 'style'" class="options" key="style">
      <section class="group">
        <div class="group-head">
          <h3>文章主题</h3>
          <button class="plain" @click="all = true">
            全部 {{ themes.length }} 款 <ChevronRight :size="14" />
          </button>
        </div>
        <div class="theme-grid">
          <button
            v-for="t of visible"
            :key="t.id"
            :class="['theme', { chosen: current.id === t.id }]"
            :aria-pressed="t.id === current.id"
            :aria-label="'主题 · ' + t.name"
            :style="{ '--sw': t.accent, '--paper': t.bg }"
            @click="choose(t.id)"
          >
            <span aria-hidden="true" :class="['ex', t.font]">Aa</span><span>{{ t.name }}</span
            ><span class="tick" v-if="current.id === t.id"
              ><Check :size="10" :stroke-width="3.3"
            /></span>
          </button>
        </div>
      </section>
      <section class="group">
        <div class="group-head">
          <h3>主题色</h3>
          <button class="color-value" title="恢复主题默认颜色" @click="settings.accent = ''">
            {{ accent.toUpperCase() }}
          </button>
        </div>
        <div class="colors">
          <button
            v-for="(c, i) of swatches"
            :key="i"
            :style="{ '--c': c }"
            :class="['swatch', { picked: accent === c }]"
            :aria-label="i ? '使用颜色 ' + c : '默认主题色'"
            @click="settings.accent = i ? c : ''"
          >
            <Check v-if="accent === c" :size="14" :stroke-width="3" />
          </button>
          <label
            class="swatch palette"
            :class="{ picked: inColor }"
            title="自定义主题色"
            :style="{ '--c': inColor ? accent : '#fff' }"
            ><Pipette :size="14" /><input
              :value="accent"
              @input="settings.accent = ($event.target as HTMLInputElement).value"
              type="color"
              aria-label="自定义主题色"
          /></label>
        </div>
      </section>
      <section class="group">
        <div class="group-head">
          <h3>正文设置</h3>
          <button class="plain" @click="reset"><RotateCcw :size="13" />重置</button>
        </div>
        <label class="tune"
          ><span>字体</span
          ><span class="font"
            ><select v-model="settings.font">
              <option value="theme">跟随主题</option>
              <option value="sans">无衬线 · 黑体</option>
              <option value="serif">衬线 · 宋体</option></select
            ><ChevronDown :size="14" /></span
        ></label>
        <label class="tune" v-for="row in sliders" :key="row.key">
          <span>{{ row.label }}</span>
          <input
            :aria-label="row.label"
            type="range"
            :min="row.min"
            :max="row.max"
            :step="row.step"
            v-model.number="settings[row.key]"
            :style="{ '--pct': ((settings[row.key] - row.min) / (row.max - row.min)) * 100 + '%' }"
          />
          <span class="stepper"
            ><button :aria-label="'减小' + row.label" @click.prevent="bump(row, -1)">
              <Minus :size="12" /></button
            ><output>{{ settings[row.key] }}{{ row.unit }}</output
            ><button :aria-label="'增大' + row.label" @click.prevent="bump(row, 1)">
              <Plus :size="12" /></button
          ></span>
        </label>
      </section>
    </div>
    <div v-else class="options" key="blocks">
      <section class="group" v-for="g in groups" :key="g.title">
        <div class="group-head">
          <h3>{{ g.title }}</h3>
        </div>
        <div class="theme-grid">
          <button
            class="snippet"
            v-for="c in g.items"
            :key="c.label"
            @mousedown.prevent
            @click="typeof c.body === 'number' ? emit('photos', c.body) : emit('insert', c.body)"
          >
            <component :is="c.icon" :size="17" />{{ c.label }}
          </button>
        </div>
      </section>
      <p class="subtle"><SlidersHorizontal :size="13" /> 组件会跟随当前文章主题，插入后可直接编辑。</p>
    </div>
    <DialogBox v-if="all" title="选择文章主题" wide @close="all = false">
      <div class="all-themes">
        <button
          v-for="t of themes"
          :key="t.id"
          :aria-pressed="current.id === t.id"
          :class="['specimen', { chosen: current.id === t.id }, t.font]"
          :style="{ '--sw': t.accent, '--paper': t.bg, color: t.ink }"
          @click="choose(t.id)"
        >
          <strong :class="t.heading">{{ t.name }}</strong><span>山风带来湖水的气息。</span>
          <span class="tick" v-if="current.id === t.id"><Check :size="12" /></span>
        </button>
      </div>
    </DialogBox>
  </div>
</template>
<style scoped>
.inspector {
  background: #fff;
  display: flex;
  flex-direction: column;
}
.tabs {
  height: 56px;
  flex: none;
  display: flex;
  padding: 0 20px;
  border-bottom: 1px solid var(--line);
  gap: 16px;
}
.tabs button {
  position: relative;
  flex: 1;
  font-size: 14px;
  gap: 7px;
  font-weight: 500;
  color: #6c7671;
}
.tabs button.active,
.tabs button:hover {
  color: var(--brand);
  font-weight: 600;
}
.active:after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 6%;
  right: 6%;
  height: 2px;
  background: var(--brand);
}
.options {
  flex: 1;
  overflow: auto;
  min-height: 0;
  padding: 0 22px 18px;
}
.group {
  padding: 21px 0 22px;
}
.group + .group {
  border-top: 1px solid var(--line);
}
.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.group-head h3 {
  font-size: 14px;
  margin: 0;
  font-weight: 600;
}
.plain {
  color: var(--muted);
  font-size: 12px;
  gap: 4px;
}
.plain:hover,
.color-value:hover {
  color: var(--brand);
}
.theme-grid,
.all-themes {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.theme,
.specimen,
.snippet {
  position: relative;
  overflow: hidden;
  gap: 11px;
  border: 1px solid #e2e7e5;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  transition:
    background 0.15s,
    border-color 0.15s;
  height: 54px;
  background: color-mix(in srgb, var(--sw) 5%, var(--paper));
  color: var(--sw);
}
.serif {
  font-family: var(--serif);
}
.ex {
  font-size: 24px;
  letter-spacing: -0.6px;
  line-height: 1.15;
}
.ex.serif {
  font-weight: 600;
}
.theme:hover,
.specimen:hover,
.snippet:hover {
  border-color: var(--brand);
  background-color: #f3f9f7;
}
.chosen {
  border-color: var(--brand);
  box-shadow: inset 0 0 0 0.5px var(--brand);
}
.tick {
  display: grid;
  place-items: center;
  position: absolute;
  right: 0;
  bottom: 0;
  background: var(--brand);
  color: white;
  height: 16px;
  width: 17px;
  border-top-left-radius: 8px;
}
.color-value {
  font-size: 12px;
  color: #859089;
  font-variant-numeric: tabular-nums;
}
.colors {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 3px 1px;
}
.swatch {
  display: grid;
  place-items: center;
  width: 25px;
  height: 25px;
  border-radius: 100%;
  background: var(--c);
  color: white;
  position: relative;
}
.swatch:hover,
.swatch.picked {
  box-shadow:
    0 0 0 2px #fff,
    0 0 0 3.5px var(--c);
}
.palette {
  background: var(--c);
  color: #687770;
  border: 1px solid #d6dfdb;
}
.palette.picked {
  color: white;
}
.palette input {
  position: absolute;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.tune {
  display: grid;
  grid-template-columns: 57px minmax(48px, 1fr) 87px;
  align-items: center;
  gap: 13px;
  font-size: 13px;
  color: #4f5b56;
  min-height: 35px;
}
.tune + .tune {
  margin-top: 10px;
}
.font {
  grid-column: span 2;
  position: relative;
}
.font svg {
  position: absolute;
  top: 10px;
  right: 10px;
  pointer-events: none;
}
.font select {
  width: 100%;
  background: white;
  border: 1px solid #e0e6e4;
  height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  appearance: none;
  color: var(--ink);
  cursor: pointer;
}
input[type='range'] {
  width: 100%;
  appearance: none;
  margin: 0;
  height: 4px;
  border-radius: 12px;
  cursor: pointer;
  background: linear-gradient(to right, var(--brand) var(--pct), #e7ecea var(--pct));
}
input[type='range']::-webkit-slider-thumb {
  appearance: none;
  height: 13px;
  width: 13px;
  border: 2px solid var(--brand);
  box-shadow: 0 1px 3px #214c4220;
  background: white;
  border-radius: 50%;
}
input[type='range']::-moz-range-thumb {
  border: 2px solid var(--brand);
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: white;
}
.stepper {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  border: 1px solid var(--line);
  border-radius: 6px;
  height: 28px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.stepper button {
  width: 22px;
  color: #6d7872;
}
.stepper button:hover {
  background: #edf5f1;
}
.stepper output {
  align-self: center;
}
.all-themes {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  padding: 1px;
}
.specimen {
  height: 92px;
  flex-direction: column;
  background: var(--paper);
  padding: 12px;
  align-items: stretch;
  font-size: 12px;
  text-align: left;
}
.specimen strong {
  font-size: 17px;
  color: var(--sw);
  line-height: 1.3;
}
.specimen .side {
  border-left: 3px solid;
  padding-left: 8px;
}
.specimen .center {
  text-align: center;
}
.specimen .rule,
.specimen .underline {
  border-bottom: 1px solid;
  padding-bottom: 4px;
}
.specimen .fill {
  color: white;
  background: var(--sw);
  padding: 2px 6px;
}
.specimen .number:before {
  content: '01  ';
}
.specimen .dot:before {
  content: '•  ';
}
.specimen > span {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.snippet {
  color: var(--ink);
  background: white;
  height: 48px;
  gap: 8px;
}
.snippet svg {
  color: var(--brand);
}
.subtle {
  font-size: 12px;
  line-height: 1.8;
  color: var(--muted);
}
@media (max-width: 1240px) {
  .options {
    padding: 0 17px 15px;
  }
  .tune {
    gap: 10px;
  }
  .tabs {
    padding: 0 14px;
    gap: 7px;
  }
}
@media (max-width: 740px) {
  .all-themes {
    grid-template-columns: 1fr 1fr;
  }
  .specimen {
    height: 84px;
  }
}
</style>
