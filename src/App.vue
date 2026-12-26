<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import {
  ArrowUpFromLine,
  ArrowDownToLine,
  Check,
  FileArchive,
  ChevronDown,
  CloudOff,
  Copy,
  Files,
  FileText,
  FileCode2,
  FilePlus2,
  FolderOpen,
  LayoutTemplate,
  Image as Picture,
  PenLine,
  Palette,
  MonitorSmartphone,
  Trash2,
  FileType2,
  LoaderCircle,
  Ellipsis,
  Plus,
  HardDrive,
  FilePenLine,
  CheckCheck,
  X,
} from '@lucide/vue'
import Writer from './components/Writer.vue'
import Inspector from './components/Inspector.vue'
import Reader from './components/Reader.vue'
import DialogBox from './components/DialogBox.vue'
import { templates, type ArticleTemplate } from './core/library'
import { renderArticle } from './core/render'
import { themes } from './core/themes'
import { copyArticle, exportArticle, importArticle, type ExportFormat } from './core/transfer'
import { useNotebook } from './core/notebook'

const writer = ref<InstanceType<typeof Writer>>()
const reader = ref<InstanceType<typeof Reader>>()
const upload = ref<HTMLInputElement>()
const toast = ref('')
let toastTimer: number
function notify(s: string) {
  toast.value = s
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = ''), 3800)
}
const {
  current,
  loaded,
  saved,
  save,
  init,
  open,
  create,
  remove,
  title,
  drafts,
  listOpen,
  showList,
  apply,
} = useNotebook(() => writer.value?.flush(), notify)
const output = computed(() =>
  loaded.value ? renderArticle(current.value.html, current.value.settings) : '',
)
const paper = computed(() => themes.find((t) => t.id === current.value.settings.themeId)?.bg || '#fff')
const panel = ref<'write' | 'preview' | 'styles'>('write')
const modal = ref<'templates' | 'export' | 'more' | 'rename' | ''>('')
const busy = ref<'copy' | 'export' | 'import' | ''>('')
const renameValue = ref('')
const asking = ref('')
const copied = ref(false)
let copyTimer: number
const saveLabel = computed(
  () => ({ pending: '正在保存', saved: '已保存至本地', failed: '未保存，点此重试' })[saved.value],
)
const types = [
  { id: 'html', icon: FileCode2, label: '网页文件', sub: 'HTML · 保留排版和图片，可离线打开' },
  { id: 'png', icon: Picture, label: '长图', sub: 'PNG · 按手机阅读宽度生成' },
  { id: 'md', icon: FileType2, label: 'Markdown', sub: 'MD · 用于二次编辑，保留图片' },
  { id: 'zip', icon: FileArchive, label: '全部配图', sub: 'ZIP · 按正文顺序编号，方便在公众号后台补图' },
  {
    id: 'folio',
    icon: HardDrive,
    label: '墨页原稿',
    sub: 'FOLIO · 备份正文、主题和本地图片，导入后可继续编辑',
  },
  { id: 'txt', icon: FileText, label: '纯文本', sub: 'TXT · 仅导出文字内容' },
] as const
function errorMsg(err: unknown) {
  notify(err instanceof Error ? err.message : '操作未完成，请稍后再试')
}
function dated(stamp: number) {
  return new Date(stamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
function pickFile() {
  modal.value = ''
  upload.value?.click()
}
async function load(e: Event) {
  const field = e.target as HTMLInputElement,
    file = field.files?.[0]
  if (!file || busy.value) return
  field.value = ''
  busy.value = 'import'
  try {
    const imported = await importArticle(file)
    if (await create(imported.title, imported.html, imported.settings)) notify('已导入为新文稿')
  } catch (e) {
    errorMsg(e)
  } finally {
    busy.value = ''
  }
}
function checkContent() {
  writer.value?.flush()
  if (
    !current.value.html
      .replace(/<img\b[^>]*>/gi, '📷')
      .replace(/<[^>]*>|&nbsp;/g, '')
      .trim()
  ) {
    notify('先写点内容，再复制或导出。')
    return false
  }
  return true
}
async function download(format: ExportFormat) {
  if (busy.value) return
  modal.value = ''
  if (!checkContent()) return
  busy.value = 'export'
  try {
    await exportArticle(current.value, output.value, format)
    notify('已生成 ' + format.toUpperCase() + ' 文件')
  } catch (e) {
    errorMsg(e)
  } finally {
    busy.value = ''
  }
}
async function copy() {
  if (busy.value || !checkContent()) return
  busy.value = 'copy'
  try {
    await copyArticle(output.value)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => (copied.value = false), 2400)
    notify('已复制图文，请在公众号后台预览。如有缺图，可用「导出 → 全部配图」补图。')
  } catch (e) {
    errorMsg(e)
  } finally {
    busy.value = ''
  }
}
function rename() {
  renameValue.value = title.value
  listOpen.value = false
  modal.value = 'rename'
  nextTick(() => document.querySelector<HTMLInputElement>('#rename')?.select())
}
function finishName() {
  if (!renameValue.value.trim()) return
  current.value.title = renameValue.value.trim()
  modal.value = ''
  void save()
}
async function blank() {
  modal.value = ''
  if (await create()) {
    panel.value = 'write'
    await nextTick()
    writer.value?.focus()
  }
}
async function useTemplate(t: ArticleTemplate) {
  if (await apply(t)) {
    modal.value = ''
    notify('已用「' + t.name + '」创建新文稿')
  }
}
function add(html: string) {
  panel.value = 'write'
  nextTick(() => writer.value?.insertHTML(html))
}
function photos(cols: number) {
  panel.value = 'write'
  writer.value?.addPhotos(cols)
}
function confirmDelete() {
  void remove(asking.value)
  asking.value = ''
}

function menuDrafts() {
  modal.value = ''
  asking.value = ''
  void showList()
}
function keyboard(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save(true).then((ok) => {
      if (ok) notify('已保存到本地草稿')
    })
  }
}
function leaving() {
  if (loaded.value) void save()
}
function background() {
  if (document.hidden) leaving()
}
watch(
  () => current.value.id,
  () => {
    panel.value = 'write'
    copied.value = false
  },
)
watch(title, (v) => (document.title = v + ' · 墨页 Folio'), { immediate: true })
onMounted(() => {
  void init()
  window.addEventListener('keydown', keyboard)
  window.addEventListener('pagehide', leaving)
  document.addEventListener('visibilitychange', background)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('pagehide', leaving)
  document.removeEventListener('visibilitychange', background)
  clearTimeout(copyTimer)
  clearTimeout(toastTimer)
})
</script>
<template>
  <header class="appbar">
    <div class="brand">
      <img src="/mark.svg" width="35" height="35" alt="" />
      <strong>墨页</strong><span>Folio</span>
    </div>
    <i class="barline" />
    <button
      class="file-title"
      @click="menuDrafts"
      :title="title + ' · 打开本地草稿'"
      aria-label="我的草稿"
    >
      <FolderOpen :size="17" /><span>{{ title }}</span
      ><ChevronDown :size="14" />
    </button>
    <button class="saved" :class="saved" :title="saveLabel + ' · ⌘/Ctrl S'" @click="save(true)">
      <CloudOff v-if="saved === 'failed'" :size="15" /><LoaderCircle
        v-else-if="saved === 'pending'"
        :size="14"
        class="spin"
      /><CheckCheck v-else :size="15" />
      <span>{{ saveLabel }}</span>
    </button>
    <div class="actions">
      <button class="top-btn new" title="新建空白文稿" @click="blank"><Plus :size="17" />新建</button>
      <button class="top-btn" @click="modal = 'templates'"><LayoutTemplate :size="16" />模板库</button>
      <i class="barline" />
      <button class="top-btn" @click="pickFile" title="导入墨页原稿、Markdown、TXT 或 HTML">
        <ArrowUpFromLine :size="16" />导入
      </button>
      <button class="top-btn" @click="modal = 'export'">
        <ArrowDownToLine :size="16" />导出<ChevronDown :size="13" />
      </button>
    </div>
    <button class="more icon" aria-label="更多操作" @click="modal = 'more'">
      <Ellipsis :size="20" />
    </button>
    <button class="primary copy" @click="copy" :disabled="!!busy || !loaded">
      <LoaderCircle v-if="busy" :size="16" class="spin" /><Check v-else-if="copied" :size="16" /><Copy
        v-else
        :size="16"
      />
      <span>{{
        busy === 'export'
          ? '导出中…'
          : busy === 'import'
            ? '导入中…'
            : busy === 'copy'
              ? '复制中…'
              : copied
                ? '已复制'
                : '复制到公众号'
      }}</span>
    </button>
    <input
      hidden
      ref="upload"
      aria-label="导入文稿"
      type="file"
      accept=".folio,.txt,.md,.markdown,.html,.htm"
      @change="load"
    />
  </header>
  <main v-if="loaded" class="workspace" :class="'view-' + panel">
    <div class="pane edit-pane">
      <Writer
        :key="current.id"
        ref="writer"
        v-model="current.html"
        @scroll-ratio="(n) => reader?.setScrollRatio(n)"
        @notify="notify"
      />
    </div>
    <Reader
      :key="current.id"
      ref="reader"
      :html="output"
      :paper="paper"
      @scroll-ratio="(n) => writer?.setScrollRatio(n)"
    />
    <Inspector v-model="current.settings" @insert="add" @photos="photos" @notify="notify" />
  </main>
  <nav class="smallnav" aria-label="工作区">
    <button :aria-pressed="panel === 'write'" @click="panel = 'write'">
      <PenLine :size="17" />编辑
    </button>
    <button :aria-pressed="panel === 'preview'" @click="panel = 'preview'">
      <MonitorSmartphone :size="18" />预览
    </button>
    <button :aria-pressed="panel === 'styles'" @click="panel = 'styles'">
      <Palette :size="17" />排版
    </button>
  </nav>
  <DialogBox v-if="modal === 'more'" title="文稿操作" @close="modal = ''">
    <div class="menu-list">
      <button @click="blank"><FilePlus2 />新建文稿</button
      ><button @click="menuDrafts"><Files />我的草稿</button>
      <button @click="modal = 'templates'"><LayoutTemplate />模板库</button
      ><button @click="pickFile"><ArrowUpFromLine />导入文稿</button>
      <button @click="modal = 'export'"><ArrowDownToLine />导出文稿</button>
    </div>
  </DialogBox>
  <DialogBox v-else-if="modal === 'templates'" title="整篇模板" wide @close="modal = ''">
    <p class="hint">选择一套模板创建新文稿，原稿会保存在本地。</p>
    <div class="templates">
      <button
        class="template"
        v-for="t of templates"
        :key="t.name"
        @click="useTemplate(t)"
        :style="{ '--accent': themes.find((th) => th.id === t.theme)?.accent }"
      >
        <div class="paper-card">
          <span>{{ t.category }}　/　{{ themes.find((th) => th.id === t.theme)?.name }}</span>
          <strong>{{ t.title }}</strong>
          <img v-if="t.image" :src="'./images/' + t.image + '.jpg'" alt="" />
          <div v-else class="sample">
            {{
              t.body
                .replace(/<[^>]*>/g, ' ')
                .trim()
                .slice(0, 37)
            }}
          </div>
        </div>
        <div class="template-foot">{{ t.name }} <Plus :size="16" /></div>
      </button>
    </div>
  </DialogBox>
  <DialogBox v-else-if="modal === 'export'" title="导出文稿" @close="modal = ''">
    <div class="menu-list">
      <button v-for="item of types" :key="item.id" @click="download(item.id)">
        <component :is="item.icon" /><span
          >{{ item.label }}<small>{{ item.sub }}</small></span
        ><ChevronDown class="go" :size="15" />
      </button>
    </div>
  </DialogBox>
  <DialogBox v-else-if="modal === 'rename'" title="重命名文稿" @close="modal = ''">
    <form @submit.prevent="finishName">
      <input
        id="rename"
        class="rename"
        v-model="renameValue"
        maxlength="120"
        placeholder="请输入文稿名称"
        required
      />
      <p class="hint">只更改草稿和文件名称，正文标题保持不变。</p>
      <div class="end-actions">
        <button class="ghost" type="button" @click="modal = ''">取消</button
        ><button class="primary" :disabled="!renameValue.trim()">保存</button>
      </div>
    </form>
  </DialogBox>
  <DialogBox v-else-if="listOpen" title="我的草稿" @close="listOpen = false">
    <div class="list-tools">
      <span><HardDrive :size="14" />保存在此浏览器</span
      ><button class="ghost" @click="blank"><Plus :size="15" />新建</button>
    </div>
    <div class="draft-list">
      <div class="draft" v-for="d of drafts" :key="d.id" :class="{ current: d.id === current.id }">
        <template v-if="asking !== d.id">
          <button class="open-draft" @click="open(d.id)">
            <FileText :size="16" /><span
              ><strong>{{ d.title }}</strong
              ><small>{{ dated(d.updated) }}{{ d.id === current.id ? ' · 当前文稿' : '' }}</small></span
            >
          </button>
          <button
            v-if="d.id === current.id"
            class="icon"
            aria-label="重命名"
            title="重命名"
            @click="rename"
          >
            <FilePenLine :size="15" />
          </button>
          <button class="icon" aria-label="创建副本" title="创建副本" @click="open(d.id, true)">
            <Copy :size="15" />
          </button>
          <button class="icon" aria-label="删除文稿" title="删除文稿" @click="asking = d.id">
            <Trash2 :size="15" />
          </button>
        </template>
        <template v-else>
          <span class="ask">确定删除此文稿？</span
          ><button class="ghost" @click="asking = ''">取消</button
          ><button class="danger" @click="confirmDelete">删除</button>
        </template>
      </div>
    </div>
    <p class="hint footnote">清除浏览器数据也会删除草稿。重要文章请及时导出备份。</p>
  </DialogBox>
  <Transition name="fade"
    ><div role="status" class="notice" v-if="toast">
      <span>{{ toast }}</span><button @click="toast = ''" aria-label="关闭提示">
        <X :size="15" />
      </button></div
  ></Transition>
</template>
