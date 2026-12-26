<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { NodeSelection } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'
import type { Node as ProseNode } from '@tiptap/pm/model'
import { StarterKit } from '@tiptap/starter-kit'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import { TextAlign } from '@tiptap/extension-text-align'
import { Highlight } from '@tiptap/extension-highlight'
import { TableKit } from '@tiptap/extension-table'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code,
  CodeXml,
  Ellipsis,
  Eraser,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Redo2,
  Replace,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
} from '@lucide/vue'
import { clipboardArticle, clipboardPhotos, preparePhoto, photoAccept, type Photo } from '../core/images'
import { Callout, Gallery, Picture } from '../core/writerNodes'
import { SourceDraft } from '../core/writerMarkdown'
import { sanitizeContent, htmlToMarkdown } from '../core/transfer'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{
  'update:modelValue': [html: string]
  'scroll-ratio': [ratio: number]
  notify: [message: string]
}>()

const panel = ref<HTMLElement>()
const scrollArea = ref<HTMLDivElement>()
const photoPicker = ref<HTMLInputElement>()
const sourceArea = ref<HTMLTextAreaElement>()
const linkBox = ref<HTMLInputElement>()
const sourceMode = ref(false)
const source = ref('')
const sourceDraft = new SourceDraft()
const more = ref(false)
const menu = ref<'block' | 'color' | 'align' | 'link' | ''>('')
const link = ref('')
const loading = ref('')
const activeIndex = ref(0)
const dragging = ref(false)
const stats = ref({ count: 0, photos: 0 })
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const blocks = ['正文', '标题 1', '标题 2', '标题 3'] as const
const alignments = [
  { id: 'left', name: '左对齐', icon: AlignLeft },
  { id: 'center', name: '居中对齐', icon: AlignCenter },
  { id: 'right', name: '右对齐', icon: AlignRight },
  { id: 'justify', name: '两端对齐', icon: AlignJustify },
]
const colors = [
  '#212b27',
  '#67736d',
  '#aa8232',
  '#b44b31',
  '#a23f65',
  '#14755d',
  '#317384',
  '#3757a4',
  '#76529b',
  '#948771',
]
let pending = false
let lastValue = props.modelValue
let timer: ReturnType<typeof setTimeout>
let incomingScroll: number | undefined
let photoColumns = 1
let replaceAt: { pos: number; node: ProseNode; index: number } | undefined
let wasUnmounted = false

function countContent(doc: ProseNode) {
  let photos = 0
  doc.descendants((node) => {
    if (node.type.name === 'image') photos++
    else if (node.type.name === 'gallery') photos += node.attrs.photos.length
  })
  stats.value = { count: doc.textContent.replace(/\s/g, '').length, photos }
}

const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, defaultProtocol: 'https' },
    }),
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph', 'callout'] }),
    Picture,
    Callout,
    Gallery,
    TableKit,
  ],
  content: sanitizeContent(props.modelValue),
  editorProps: {
    attributes: { 'aria-label': '文章正文', spellcheck: 'false' },
    transformPastedHTML: (html) => sanitizeContent(html),
    handlePaste(_view, evt) {
      const data = evt.clipboardData
      if (!data) return false
      const files = Array.from(data.files).filter((f) => f.type.startsWith('image/'))
      if (!files.length) return false
      const article = clipboardArticle(data.getData('text/html'), data.getData('text/plain'))
      if (article && loading.value) return false
      evt.preventDefault()
      void addFiles(files, 1, undefined, article)
      return true
    },
    handleDrop(view, evt, _slice, moved) {
      if (moved || !evt.dataTransfer?.files.length) return false
      evt.preventDefault()
      dragging.value = false
      const files = Array.from(evt.dataTransfer.files)
      const pos = view.posAtCoords({ left: evt.clientX, top: evt.clientY })?.pos
      if (pos != null) editor.value?.commands.setTextSelection(pos)
      void addFiles(files, 1)
      return true
    },
    handleClickOn(view, _pos, node, nodePos, event) {
      if (node.type.name !== 'gallery' && node.type.name !== 'image') return false
      const selection = NodeSelection.create(view.state.doc, nodePos)
      view.dispatch(view.state.tr.setSelection(selection))
      const target = event.target
      if (target instanceof HTMLImageElement && target.parentElement && node.type.name === 'gallery') {
        activeIndex.value = Array.from(target.parentElement.children).indexOf(target)
      } else activeIndex.value = 0
      view.focus()
      return true
    },
    handleKeyDown(_view, evt) {
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'k') {
        evt.preventDefault()
        showLink()
        return true
      }
      return false
    },
  },
  onCreate: ({ editor: instance }) => countContent(instance.state.doc),
  onUpdate: () => scheduleUpdate(),
  onBlur: () => flush(),
})

function scheduleUpdate() {
  pending = true
  clearTimeout(timer)
  timer = setTimeout(flush, 130)
}

function flush() {
  clearTimeout(timer)
  const e = editor.value
  if (!pending || !e || e.isDestroyed || wasUnmounted) return
  pending = false
  if (sourceMode.value) {
    try {
      const parsed = sourceDraft.toHTML(source.value)
      e.commands.setContent(parsed, { emitUpdate: false })
    } catch {
      emit('notify', 'Markdown 解析失败，请检查格式后重试')
      return
    }
  }
  const html = e.getHTML()
  countContent(e.state.doc)
  if (html !== lastValue) {
    lastValue = html
    emit('update:modelValue', html)
  }
}

watch(
  () => props.modelValue,
  (value) => {
    if (value === lastValue) return
    pending = false
    lastValue = value
    const e = editor.value
    if (!e || e.isDestroyed) return
    e.commands.setContent(sanitizeContent(value), { emitUpdate: false })
    countContent(e.state.doc)
    if (sourceMode.value) {
      sourceDraft.reset()
      source.value = sourceDraft.toSource(e.getHTML())
    }
  },
)

function setMarkdown(markdown: string) {
  if (!sourceMode.value) {
    sourceDraft.reset()
    sourceMode.value = true
  }
  source.value = sourceDraft.compact(markdown)
  scheduleUpdate()
  flush()
}

function getMarkdown() {
  flush()
  return sourceMode.value
    ? sourceDraft.expand(source.value)
    : htmlToMarkdown(editor.value?.getHTML() ?? lastValue)
}

function toggleSource(enabled: boolean) {
  if (sourceMode.value === enabled || !editor.value) return
  flush()
  menu.value = ''
  more.value = false
  sourceDraft.reset()
  if (enabled) source.value = sourceDraft.toSource(editor.value.getHTML())
  sourceMode.value = enabled
  nextTick(() => setScrollRatio(0))
}

function focus() {
  if (sourceMode.value) sourceArea.value?.focus()
  else editor.value?.commands.focus()
}

function emitScroll() {
  const el = sourceMode.value ? sourceArea.value : scrollArea.value
  if (!el) return
  if (incomingScroll != null && Math.abs(incomingScroll - el.scrollTop) < 1.5) {
    incomingScroll = undefined
    return
  }
  incomingScroll = undefined
  const range = el.scrollHeight - el.clientHeight
  emit('scroll-ratio', range > 0 ? Math.max(0, Math.min(1, el.scrollTop / range)) : 0)
}

function setScrollRatio(ratio: number) {
  const el = sourceMode.value ? sourceArea.value : scrollArea.value
  if (!el || !Number.isFinite(ratio)) return
  el.scrollTop = (el.scrollHeight - el.clientHeight) * Math.max(0, Math.min(1, ratio))
  incomingScroll = el.scrollTop
}

function insertHTML(html: string) {
  const safe = sanitizeContent(html)
  if (!safe) return
  if (sourceMode.value) {
    const el = sourceArea.value
    if (!el) return
    const text = '\n\n' + sourceDraft.toSource(safe) + '\n\n'
    el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end')
    source.value = el.value
    el.focus()
    scheduleUpdate()
  } else {
    editor.value?.chain().focus().insertContent(safe).scrollIntoView().run()
  }
  flush()
}

defineExpose({ insertHTML, addPhotos, setScrollRatio, flush, focus, getMarkdown, setMarkdown })

const activeBlock = computed(() => {
  const e = editor.value
  if (e?.isActive('heading')) return blocks[Number(e.getAttributes('heading').level)] ?? '标题'
  if (e?.isActive('blockquote')) return '引用'
  if (e?.isActive('callout')) return '卡片'
  if (e?.isActive('codeBlock')) return '代码'
  return blocks[0]
})
const activeAlignment = computed(
  () => alignments.find((a) => editor.value?.isActive({ textAlign: a.id })) ?? alignments[0]!,
)
const selectedPicture = computed(() => {
  const selection = editor.value?.state.selection
  if (!(selection instanceof NodeSelection)) return
  const { node, from } = selection
  if (node.type.name !== 'image' && node.type.name !== 'gallery') return
  const photos: Photo[] = node.type.name === 'image' ? [node.attrs as Photo] : node.attrs.photos
  return { node, pos: from, photos, index: Math.min(Math.max(0, photos.length - 1), activeIndex.value) }
})

// A gallery has a single node selection. Highlight the individual photo that
// will actually be replaced, moved, or removed, without changing saved HTML.
watch(selectedPicture, (selected, _previous, cleanup) => {
  if (selected?.node.type.name !== 'gallery') return
  const gallery = editor.value?.view.nodeDOM(selected.pos)
  if (!(gallery instanceof HTMLElement)) return
  const photo = gallery.children.item(selected.index)
  photo?.classList.add('w-photo-selected')
  cleanup(() => photo?.classList.remove('w-photo-selected'))
})

function setBlock(index: number) {
  const chain = editor.value?.chain().focus()
  if (!index) chain?.setParagraph().run()
  else chain?.setHeading({ level: index as 1 | 2 | 3 }).run()
  menu.value = ''
}

function setAlignment(alignment: string) {
  editor.value?.chain().focus().setTextAlign(alignment).run()
  menu.value = ''
}

function pickColor(color?: string) {
  if (color) editor.value?.chain().focus().setColor(color).run()
  else editor.value?.chain().focus().unsetColor().run()
  menu.value = ''
}

function showLink() {
  link.value = editor.value?.getAttributes('link').href ?? ''
  menu.value = 'link'
  nextTick(() => linkBox.value?.focus())
}

function applyLink(remove = false) {
  const e = editor.value
  if (!e) return
  if (remove) {
    e.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    let href = link.value.trim()
    if (!href) return
    if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) href = 'https://' + href
    try {
      const url = new URL(href)
      if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) throw Error()
      href = url.href
    } catch {
      emit('notify', '请输入有效的网址或邮件链接')
      return
    }
    if (e.state.selection.empty && !e.isActive('link')) {
      e.chain()
        .focus()
        .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
        .run()
    } else e.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }
  menu.value = ''
  flush()
}

function closeMenu(event: Event) {
  if (
    event.target instanceof Element &&
    panel.value?.contains(event.target) &&
    event.target.closest('.w-pop, .w-menu-btn')
  )
    return
  menu.value = ''
}

function addPhotos(cols = 1) {
  replaceAt = undefined
  photoColumns = [2, 3].includes(cols) ? cols : 1
  choosePhotos(true)
}

function choosePhotos(multiple: boolean) {
  const el = photoPicker.value
  if (!el || loading.value) return
  el.value = ''
  el.multiple = multiple
  el.click()
}

function startReplace() {
  const selected = selectedPicture.value
  if (!selected) return
  replaceAt = selected
  choosePhotos(false)
}

function acceptFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  const target = replaceAt
  replaceAt = undefined
  if (files.length) void addFiles(files, photoColumns, target)
}

async function addFiles(
  files: File[],
  columns: number,
  target?: typeof replaceAt,
  article?: HTMLTemplateElement,
) {
  if (loading.value) {
    emit('notify', '请等待本次图片处理完成')
    return
  }
  if (!files.length || !editor.value) return
  try {
    const photos: Photo[] = []
    const pasted: (Photo | undefined)[] = []
    for (let i = 0; i < files.length; i++) {
      if (wasUnmounted) return
      loading.value = '处理图片 ' + (i + 1) + ' / ' + files.length
      try {
        const photo = await preparePhoto(files[i]!)
        if (article) pasted[i] = photo
        else photos.push(photo)
      } catch (error) {
        if (!article) throw error
        // Keep the text and other pictures even if a clipboard image is invalid.
        pasted[i] = undefined
      }
    }
    const e = editor.value
    if (wasUnmounted || !e || e.isDestroyed) return
    if (article) {
      insertHTML(clipboardPhotos(article, pasted))
      if (pasted.includes(undefined)) emit('notify', '正文已粘贴，部分剪贴板图片无法读取')
    } else if (target) {
      if (e.state.doc.nodeAt(target.pos) !== target.node || sourceMode.value) {
        emit('notify', '原图片的位置已变化，请重新选中后换图')
        return
      }
      const { node, pos } = target
      const attrs = { ...node.attrs }
      if (node.type.name === 'image') Object.assign(attrs, photos[0])
      else {
        attrs.photos = [...attrs.photos]
        attrs.photos[target.index] = photos[0]
      }
      e.view.dispatch(closeHistory(e.state.tr).setNodeMarkup(pos, undefined, attrs))
      e.commands.setNodeSelection(pos)
    } else if (sourceMode.value) {
      const container = document.createElement('div')
      if (columns > 1 && photos.length > 1) {
        container.dataset.gallery = 'true'
        container.dataset.cols = String(columns)
      }
      for (const p of photos) {
        const img = document.createElement('img')
        img.src = p.src
        img.alt = p.alt
        container.appendChild(img)
      }
      insertHTML(container.outerHTML)
    } else {
      const nodes =
        columns > 1 && photos.length > 1
          ? [{ type: 'gallery', attrs: { cols: columns, photos } }]
          : photos.map((p) => ({ type: 'image', attrs: p }))
      const chain = e.chain().focus()
      if (selectedPicture.value) chain.insertContentAt(e.state.selection.to, nodes)
      else chain.insertContent(nodes)
      chain.scrollIntoView().run()
    }
    flush()
  } catch (err) {
    if (!wasUnmounted)
      emit(
        'notify',
        err instanceof Error && err.name === 'Error' ? err.message : '图片加载失败，请检查文件格式',
      )
  } finally {
    loading.value = ''
  }
}

function removePhoto() {
  const sel = selectedPicture.value
  const e = editor.value
  if (!sel || !e) return
  const { pos, node, index } = sel
  const photos = sel.photos.filter((_, i) => i !== index)
  if (!photos.length) {
    e.view.dispatch(closeHistory(e.state.tr).deleteSelection())
    e.commands.focus()
  } else {
    const state = e.state
    const tr = closeHistory(state.tr)
    if (photos.length === 1) tr.setNodeMarkup(pos, state.schema.nodes.image, photos[0])
    else tr.setNodeMarkup(pos, undefined, { ...node.attrs, photos })
    e.view.dispatch(tr)
    activeIndex.value = Math.min(index, photos.length - 1)
    e.chain().focus().setNodeSelection(pos).run()
  }
  flush()
}

function movePhoto(offset: number) {
  const sel = selectedPicture.value
  const e = editor.value
  if (!sel || !e) return
  const { pos, node, index } = sel
  const photos = sel.photos.slice()
  const next = index + offset
  if (next < 0 || next >= photos.length) return
  photos.splice(next, 0, photos.splice(index, 1)[0]!)
  e.view.dispatch(closeHistory(e.state.tr).setNodeMarkup(pos, undefined, { ...node.attrs, photos }))
  activeIndex.value = next
  e.chain().focus().setNodeSelection(pos).run()
  flush()
}

function visibilityChange() {
  if (document.hidden) flush()
}

onMounted(() => {
  document.addEventListener('pointerdown', closeMenu)
  document.addEventListener('visibilitychange', visibilityChange)
  window.addEventListener('pagehide', flush)
})
onBeforeUnmount(() => {
  wasUnmounted = true
  clearTimeout(timer)
  document.removeEventListener('pointerdown', closeMenu)
  document.removeEventListener('visibilitychange', visibilityChange)
  window.removeEventListener('pagehide', flush)
})
</script>

<template>
  <section ref="panel" class="writer" aria-label="文章编辑器" @keydown.esc="menu = ''">
    <header class="w-head">
      <h2><PenLine :size="17" />正文编辑</h2>
      <div class="w-modes">
        <button type="button" :aria-pressed="!sourceMode" @click="toggleSource(false)">富文本</button>
        <button type="button" :aria-pressed="sourceMode" @click="toggleSource(true)">Markdown</button>
      </div>
    </header>
    <input ref="photoPicker" type="file" hidden :accept="photoAccept" @change="acceptFiles" />

    <div v-if="editor && !sourceMode" class="w-tools">
      <div class="w-row" role="toolbar" aria-label="常用格式" @mousedown.prevent>
        <button
          :title="'撤销 ' + shortcut + 'Z'"
          aria-label="撤销"
          :disabled="!editor.can().undo()"
          @click="editor.chain().focus().undo().run()"
        >
          <Undo2 />
        </button>
        <button
          :title="'重做 ' + shortcut + '⇧Z'"
          aria-label="重做"
          :disabled="!editor.can().redo()"
          @click="editor.chain().focus().redo().run()"
        >
          <Redo2 />
        </button>
        <i />
        <div class="w-holder">
          <button
            title="段落格式"
            aria-label="段落格式"
            class="w-block w-menu-btn"
            :aria-expanded="menu === 'block'"
            @click="menu = menu === 'block' ? '' : 'block'"
          >
            {{ activeBlock }}<ChevronDown class="w-chevron" />
          </button>
          <div v-if="menu === 'block'" class="w-pop w-blocks">
            <button
              v-for="(name, i) in blocks"
              :key="name"
              :class="{ selected: activeBlock === name }"
              @click="setBlock(i)"
            >
              {{ name }}<Check v-if="activeBlock === name" />
            </button>
          </div>
        </div>
        <i />
        <button
          :title="'加粗 ' + shortcut + 'B'"
          aria-label="加粗"
          :aria-pressed="editor.isActive('bold')"
          @click="editor.chain().focus().toggleBold().run()"
        >
          <Bold />
        </button>
        <button
          :title="'斜体 ' + shortcut + 'I'"
          aria-label="斜体"
          :aria-pressed="editor.isActive('italic')"
          @click="editor.chain().focus().toggleItalic().run()"
        >
          <Italic />
        </button>
        <button
          :title="'下划线 ' + shortcut + 'U'"
          aria-label="下划线"
          :aria-pressed="editor.isActive('underline')"
          @click="editor.chain().focus().toggleUnderline().run()"
        >
          <Underline />
        </button>
        <div class="w-holder">
          <button
            title="文字颜色"
            aria-label="文字颜色"
            class="w-menu-btn"
            :aria-expanded="menu === 'color'"
            :style="{ color: editor.getAttributes('textStyle').color }"
            @click="menu = menu === 'color' ? '' : 'color'"
          >
            <Baseline />
          </button>
          <div v-if="menu === 'color'" class="w-pop w-colors">
            <button
              v-for="color in colors"
              :key="color"
              :style="{ backgroundColor: color }"
              :aria-label="'文字颜色 ' + color"
              :title="color"
              @click="pickColor(color)"
            />
            <button class="w-default" @click="pickColor()">跟随主题</button>
          </div>
        </div>
        <i />
        <div class="w-holder">
          <button
            title="对齐方式"
            aria-label="对齐方式"
            class="w-menu-btn"
            :aria-expanded="menu === 'align'"
            @click="menu = menu === 'align' ? '' : 'align'"
          >
            <component :is="activeAlignment.icon" />
          </button>
          <div v-if="menu === 'align'" class="w-pop w-alignments">
            <button
              v-for="a in alignments"
              :key="a.id"
              :title="a.name"
              :aria-label="a.name"
              :aria-pressed="activeAlignment.id === a.id"
              @click="setAlignment(a.id)"
            >
              <component :is="a.icon" />
            </button>
          </div>
        </div>
        <button title="插入本地图片，可多选" aria-label="插入本地图片" @click="addPhotos()">
          <ImagePlus />
        </button>
        <button
          :title="more ? '收起工具栏' : '更多格式'"
          aria-label="更多格式"
          :aria-expanded="more"
          @click="more = !more"
        >
          <Ellipsis />
        </button>
      </div>
      <div v-if="more" class="w-row w-extra" role="toolbar" aria-label="更多工具" @mousedown.prevent>
        <button
          title="删除线"
          aria-label="删除线"
          :aria-pressed="editor.isActive('strike')"
          @click="editor.chain().focus().toggleStrike().run()"
        >
          <Strikethrough />
        </button>
        <button
          title="高亮"
          aria-label="高亮"
          :aria-pressed="editor.isActive('highlight')"
          @click="editor.chain().focus().toggleHighlight({ color: '#fff0b3' }).run()"
        >
          <Highlighter />
        </button>
        <button
          :title="'链接 ' + shortcut + 'K'"
          aria-label="链接"
          :aria-pressed="editor.isActive('link')"
          @click="showLink"
        >
          <Link2 />
        </button>
        <i />
        <button
          title="引用"
          aria-label="引用"
          :aria-pressed="editor.isActive('blockquote')"
          @click="editor.chain().focus().toggleBlockquote().run()"
        >
          <Quote />
        </button>
        <button
          title="无序列表"
          aria-label="无序列表"
          :aria-pressed="editor.isActive('bulletList')"
          @click="editor.chain().focus().toggleBulletList().run()"
        >
          <List />
        </button>
        <button
          title="有序列表"
          aria-label="有序列表"
          :aria-pressed="editor.isActive('orderedList')"
          @click="editor.chain().focus().toggleOrderedList().run()"
        >
          <ListOrdered />
        </button>
        <button
          title="分割线"
          aria-label="分割线"
          @click="editor.chain().focus().setHorizontalRule().run()"
        >
          <Minus />
        </button>
        <button
          title="插入表格"
          aria-label="插入表格"
          @click="editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()"
        >
          <Table2 />
        </button>
        <i />
        <button
          title="行内代码"
          aria-label="行内代码"
          :aria-pressed="editor.isActive('code')"
          @click="editor.chain().focus().toggleCode().run()"
        >
          <Code />
        </button>
        <button
          title="代码块"
          aria-label="代码块"
          :aria-pressed="editor.isActive('codeBlock')"
          @click="editor.chain().focus().toggleCodeBlock().run()"
        >
          <CodeXml />
        </button>
        <button
          title="清除格式"
          aria-label="清除格式"
          @click="editor.chain().focus().unsetAllMarks().clearNodes().run()"
        >
          <Eraser />
        </button>
      </div>
      <form v-if="menu === 'link'" class="w-pop w-link" @submit.prevent="applyLink()">
        <input ref="linkBox" v-model="link" aria-label="链接地址" placeholder="https://example.com" />
        <button type="submit" title="应用链接" aria-label="应用链接"><Check /></button>
        <button
          v-if="editor.isActive('link')"
          type="button"
          title="移除链接"
          aria-label="移除链接"
          @click="applyLink(true)"
        >
          <Trash2 />
        </button>
        <button type="button" title="关闭" aria-label="关闭链接面板" @click="menu = ''"><X /></button>
      </form>
      <div v-if="selectedPicture" class="w-row w-context" aria-label="图片工具" @mousedown.prevent>
        <template v-if="selectedPicture.photos.length > 1">
          <span>第 {{ selectedPicture.index + 1 }} / {{ selectedPicture.photos.length }} 张</span>
          <button
            aria-label="图片前移"
            title="图片前移"
            :disabled="!selectedPicture.index"
            @click="movePhoto(-1)"
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="图片后移"
            title="图片后移"
            :disabled="selectedPicture.index >= selectedPicture.photos.length - 1"
            @click="movePhoto(1)"
          >
            <ChevronRight />
          </button>
        </template>
        <button @click="startReplace"><Replace />换图</button>
        <button @click="removePhoto"><Trash2 />删除</button>
      </div>
      <div
        v-else-if="editor.isActive('table')"
        class="w-row w-context"
        aria-label="表格工具"
        @mousedown.prevent
      >
        <button @click="editor.chain().focus().addRowAfter().run()">加行</button>
        <button @click="editor.chain().focus().addColumnAfter().run()">加列</button>
        <button @click="editor.chain().focus().deleteRow().run()">删行</button>
        <button @click="editor.chain().focus().deleteColumn().run()">删列</button>
        <button @click="editor.chain().focus().deleteTable().run()">删除表格</button>
      </div>
    </div>

    <div
      v-show="!sourceMode"
      ref="scrollArea"
      class="w-scroll"
      :class="{ 'w-dropping': dragging }"
      @scroll.passive="emitScroll"
      @dragover="dragging = !!$event.dataTransfer?.types.includes('Files')"
      @dragleave="dragging = false"
      @drop="dragging = false"
    >
      <EditorContent
        v-if="editor"
        class="w-area"
        :class="{ 'w-empty': editor.isEmpty }"
        :editor="editor"
      />
    </div>
    <textarea
      v-if="sourceMode"
      ref="sourceArea"
      v-model="source"
      aria-label="Markdown 正文"
      placeholder="在这里写 Markdown，或粘贴现有文稿…"
      class="w-source"
      spellcheck="false"
      @input="scheduleUpdate"
      @blur="flush"
      @scroll.passive="emitScroll"
    />
    <footer class="w-foot">
      <span>{{ stats.count.toLocaleString() }} 字</span><i />
      <span>{{ stats.photos }} 张图片</span>
      <span class="w-time" aria-live="polite">{{
        loading || '阅读约 ' + Math.max(1, Math.ceil(stats.count / 350)) + ' 分钟'
      }}</span>
    </footer>
  </section>
</template>

<style scoped>
.writer {
  position: relative;
  container: writer / inline-size;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: var(--ink);
  background: #fff;
}
.w-head,
.w-foot,
.w-row,
.w-head h2,
.w-modes,
.w-pop {
  display: flex;
  align-items: center;
}
.w-head {
  flex: 0 0 56px;
  justify-content: space-between;
  padding: 0 20px;
  border-bottom: 1px solid var(--line);
}
.w-head h2 {
  margin: 0;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}
.w-head h2 svg {
  color: var(--brand);
}
.w-modes {
  background: #f2f5f3;
  border-radius: 8px;
  padding: 3px;
}
.w-modes button {
  border-radius: 6px;
  color: #71807b;
  padding: 0 12px;
  min-height: 26px;
  font-size: 12px;
  font-weight: 500;
}
.w-modes button[aria-pressed='true'] {
  color: var(--ink);
  background: white;
  box-shadow:
    0 1px 3px #132a2021,
    0 0 0 1px #1f413908;
}
.w-tools {
  z-index: 3;
  flex: none;
  position: relative;
  border-bottom: 1px solid var(--line);
}
.w-row {
  min-height: 46px;
  flex-wrap: wrap;
  gap: clamp(1px, 0.78cqw, 6px);
  padding: 6px clamp(9px, 3.2cqw, 20px);
}
.w-row i {
  width: 1px;
  height: 15px;
  background: #e2e8e4;
  margin-inline: 3px;
}
.w-tools button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #3f4945;
  border-radius: 6px;
  transition:
    background-color 0.12s,
    color 0.12s;
  padding: 0;
  width: clamp(26px, 6.8cqw, 33px);
  height: 30px;
  font-weight: 500;
  font-size: 13px;
  white-space: nowrap;
}
.w-tools button:disabled {
  opacity: 0.35;
  cursor: default;
}
.w-tools button:not(:disabled):hover {
  background: #f2f5f3;
}
.w-tools button[aria-expanded='true'],
.w-tools button[aria-pressed='true'],
.w-tools button.selected {
  background: #e8f4ef;
  color: var(--brand);
}
.w-tools svg {
  width: 16px;
  height: 16px;
  stroke-width: 1.85;
}
.w-tools .w-chevron {
  width: 12px;
  height: 12px;
}
.w-holder {
  position: relative;
}
.w-tools .w-block {
  width: 66px;
  padding: 0 6px;
  justify-content: space-between;
}
.w-pop {
  position: absolute;
  z-index: 5;
  left: 0;
  top: calc(100% + 5px);
  background: white;
  border-radius: 10px;
  border: 1px solid var(--line);
  box-shadow: 0 8px 25px #20353015;
  padding: 6px;
  gap: 2px;
}
.w-blocks {
  flex-direction: column;
  width: 118px;
}
.w-blocks button {
  width: 100%;
  justify-content: space-between;
  padding: 0 10px;
}
.w-blocks svg {
  width: 14px;
}
.w-alignments {
  left: auto;
  right: -12px;
}
.w-colors {
  left: auto;
  right: -40px;
  display: grid;
  grid-template-columns: repeat(5, 21px);
  gap: 9px;
  padding: 12px;
}
.w-colors button {
  width: 20px;
  height: 20px;
  border-radius: 50%;
}
.w-colors button:hover {
  outline: 2px solid #ccd9d2;
  outline-offset: 1px;
}
.w-colors button.w-default {
  grid-column: 1 / -1;
  width: 100%;
  height: 26px;
  font-size: 12px;
  border-radius: 5px;
}
.w-link {
  right: 12px;
  left: 12px;
  padding: 8px;
}
.w-link input {
  padding: 4px 8px;
  font: inherit;
  font-size: 14px;
  flex: 1;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 4px;
}
.w-row.w-extra,
.w-row.w-context {
  border-top: 1px solid #edf0ee;
  min-height: 39px;
  padding-block: 4px;
}
.w-context {
  color: var(--muted);
  font-size: 12px;
  background: #fafbfa;
}
.w-context button {
  width: auto;
  padding-inline: 7px;
  font-size: 12px;
  gap: 4px;
}
.w-context svg {
  width: 14px;
  height: 14px;
}
.w-scroll,
.w-source {
  overflow: auto;
  flex: 1;
  min-height: 0;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #dfe4e2 transparent;
}
.w-source {
  width: 100%;
  min-width: 0;
  resize: none;
  border: none;
  background: #fff;
  outline: none;
  color: #2c3834;
  padding: 22px 24px;
  font:
    14px/1.85 ui-monospace,
    Menlo,
    monospace;
  overflow-wrap: anywhere;
}
.w-dropping {
  outline: 2px dashed var(--brand);
  outline-offset: -5px;
}
.w-foot {
  flex: 0 0 38px;
  padding: 0 20px;
  gap: 10px;
  background: #fff;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.w-foot i {
  height: 3px;
  width: 3px;
  border-radius: 50%;
  background: #bac3bf;
}
.w-time {
  margin-left: auto;
}
.w-area {
  height: 100%;
}
.w-area :deep(.tiptap) {
  box-sizing: border-box;
  min-height: 100%;
  padding: clamp(23px, 6cqw, 34px) clamp(22px, 6.4cqw, 36px) 72px;
  outline: none;
  color: #303733;
  font: inherit;
  font-size: 16px;
  line-height: 1.85;
  word-break: break-word;
  overflow-wrap: anywhere;
  caret-color: var(--brand);
}
.w-area.w-empty :deep(.tiptap > p:first-child::before) {
  content: '写下你的第一段文字，或粘贴已有文稿…';
  color: #9ba6a1;
  float: left;
  height: 0;
  pointer-events: none;
}
.w-area :deep(.tiptap > *) {
  margin: 0 0 18px;
}
.w-area :deep(.tiptap > :last-child) {
  margin-bottom: 0;
}
.w-area :deep(.tiptap h1),
.w-area :deep(.tiptap h2),
.w-area :deep(.tiptap h3) {
  line-height: 1.45;
  color: #202924;
  font-weight: 650;
  margin: 24px 0 12px;
}
.w-area :deep(.tiptap h1) {
  font-size: clamp(23px, 5.7cqw, 28px);
  margin-bottom: 17px;
  font-weight: 700;
}
.w-area :deep(.tiptap h2) {
  font-size: 20px;
}
.w-area :deep(.tiptap h3) {
  font-size: 18px;
}
.w-area :deep(.tiptap > :first-child) {
  margin-top: 0;
}
.w-area :deep(.tiptap img) {
  display: block;
  border-radius: 6px;
  width: 100%;
  height: auto;
  cursor: pointer;
}
.w-area :deep([data-gallery]) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.w-area :deep([data-gallery][data-cols='3']) {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.w-area :deep([data-gallery] img) {
  aspect-ratio: 1.3;
  object-fit: cover;
}
.w-area :deep(img.ProseMirror-selectednode),
.w-area :deep(.ProseMirror-selectednode .w-photo-selected) {
  outline: 2px solid var(--brand);
  outline-offset: 3px;
  border-radius: 6px;
}
.w-area :deep(.tiptap a) {
  color: var(--brand);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.w-area :deep(.tiptap blockquote),
.w-area :deep(aside[data-callout]) {
  background: #f5f8f6;
  border-left: 3px solid #88b4a9;
  border-radius: 0 4px 4px 0;
  padding: 12px 16px;
  color: #53645d;
  font-size: 0.95em;
}
.w-area :deep(aside[data-callout='caption']),
.w-area :deep(aside[data-callout='end']) {
  background: transparent;
  border: none;
  font-size: 13px;
  color: var(--muted);
  text-align: center;
  padding: 0;
}
.w-area :deep(aside[data-callout='warning']) {
  background: #fffbf1;
  border-color: #d1aa51;
  color: #765923;
}
.w-area :deep(aside[data-callout='card']) {
  border: 1px solid var(--line);
  background: #fff;
  border-radius: 6px;
}
.w-area :deep(.tiptap :where(ul, ol)) {
  padding-left: 1.5em;
}
.w-area :deep(.tiptap :where(blockquote, li, td, th) p) {
  margin: 0;
}
.w-area :deep(.tiptap pre) {
  color: #dfefe7;
  background: #243531;
  padding: 14px 16px;
  white-space: pre-wrap;
  border-radius: 6px;
}
.w-area :deep(.tiptap code) {
  font-size: 14px;
  font-family: ui-monospace, Menlo, monospace;
}
.w-area :deep(.tiptap p code) {
  background: #f1f4f2;
  padding: 2px 4px;
  border-radius: 3px;
}
.w-area :deep(.tiptap hr) {
  border: 0;
  height: 1px;
  background: var(--line);
  margin-block: 26px;
}
.w-area :deep(.tiptap table) {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  font-size: 14px;
}
.w-area :deep(.tiptap :where(td, th)) {
  padding: 7px 9px;
  border: 1px solid #dbe3de;
  text-align: left;
  vertical-align: top;
}
.w-area :deep(.tiptap th) {
  background: #f3f7f5;
}
.w-area :deep(.tiptap .selectedCell) {
  background: #e2f2ea;
}
@container writer (max-width: 395px) {
  .w-row {
    gap: 1px;
    padding-inline: 7px;
  }
  .w-row i {
    margin-inline: 2px;
  }
  .w-tools .w-block {
    width: 59px;
    padding-inline: 4px;
  }
  .w-head {
    padding: 0 14px;
  }
  .w-modes button {
    padding-inline: 9px;
  }
}
@container writer (max-width: 334px) {
  .w-row i {
    display: none;
  }
}
</style>
