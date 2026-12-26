import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { StyleSettings } from './types'
import { defaultSettings } from './themes'
import { templates, contentOf, type ArticleTemplate } from './library'
import {
  listDrafts,
  loadDraft,
  saveDraft,
  deleteDraft,
  DraftConflict,
  type DraftSummary,
  type StoredDraft,
} from './storage'

const lastKey = 'folio/current'
const untitled = '未命名文稿'
function remember(id: string) {
  try {
    localStorage.setItem(lastKey, id)
  } catch {
    /* IndexedDB remains authoritative. */
  }
}
function lastId() {
  try {
    return localStorage.getItem(lastKey)
  } catch {
    return null
  }
}

// Parse just a heading or a short text block, not every embedded photo.
function suggestedTitle(html: string) {
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)
  const template = document.createElement('template')
  function text(markup: string, limit: number) {
    template.innerHTML = markup.slice(0, 4096)
    const line = template.content.textContent?.trim().replace(/[\t\r\n ]+/g, ' ') || ''
    return Array.from(line).slice(0, limit).join('')
  }
  if (heading) return text(heading[1], 120) || untitled
  for (const match of html.matchAll(/<(p|h[2-6]|aside|pre)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const line = text(match[2], 32)
    if (line) return line
  }
  return untitled
}

export function useNotebook(flush: () => void, notify: (message: string) => void) {
  const current = ref<StoredDraft>({
    id: '',
    title: '',
    html: '',
    settings: { ...defaultSettings },
    updated: 0,
  })
  const drafts = ref<DraftSummary[]>([])
  const saved = ref<'pending' | 'saved' | 'failed'>('pending')
  const loaded = ref(false)
  const listOpen = ref(false)
  const title = computed(() => current.value.title || untitled)
  let switching = false
  let revision = 0
  let timer: number | undefined
  let writing: Promise<boolean> | undefined
  let updatingTitle = false

  function newArticle(text: string, html: string, settings: StyleSettings): StoredDraft {
    const title = text === untitled ? suggestedTitle(html) : text
    return { id: crypto.randomUUID(), title, html, settings: { ...settings }, updated: 0 }
  }
  function record(d: StoredDraft) {
    const { id, title, updated } = d
    drafts.value = [{ id, title, updated }, ...drafts.value.filter((t) => t.id !== id)]
  }
  function schedule() {
    if (!loaded.value) return
    revision++
    saved.value = 'pending'
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void save(), 450)
  }
  watch(
    () => current.value.title,
    () => {
      if (!loaded.value || updatingTitle) return
      current.value.autoTitle = false
      schedule()
    },
    { flush: 'sync' },
  )
  watch(
    () => current.value.html,
    (html) => {
      if (!loaded.value) return
      if (current.value.autoTitle) {
        updatingTitle = true
        current.value.title = suggestedTitle(html)
        updatingTitle = false
      }
      schedule()
    },
    { flush: 'sync' },
  )
  watch(() => current.value.settings, schedule, { deep: true, flush: 'sync' })

  // Only one writer per tab. If typing continues while IndexedDB is busy, the
  // next snapshot must use the version committed by this one.
  async function persist() {
    let recovered = false
    while (true) {
      window.clearTimeout(timer)
      const version = revision
      const draft = current.value
      const updated = Math.max(Date.now(), draft.updated + 1)
      const doc = { ...draft, settings: { ...draft.settings }, updated }
      try {
        await saveDraft(doc, draft.updated)
      } catch (error) {
        if (error instanceof DraftConflict && !recovered) {
          // The editor is keyed by ID. Flush queued keystrokes before remounting it.
          flush()
          draft.id = crypto.randomUUID()
          draft.updated = 0
          draft.title = title.value + ' · 冲突副本'
          recovered = true
          continue
        }
        saved.value = 'failed'
        notify('本地保存失败，请先导出文稿备份，检查浏览器存储空间。')
        return false
      }
      draft.updated = updated
      remember(doc.id)
      record(doc)
      flush()
      if (version !== revision) continue
      saved.value = 'saved'
      if (recovered) notify('原稿已在其他窗口修改或删除。你的编辑已另存为冲突副本。')
      // Stop any pending navigation or deletion that targeted the old ID.
      return !recovered
    }
  }
  function save(_force = false): Promise<boolean> {
    if (!loaded.value) return Promise.resolve(false)
    flush()
    window.clearTimeout(timer)
    if (writing) return writing
    // A manual save on an unchanged tab must not create a new revision.
    if (saved.value === 'saved') return Promise.resolve(true)
    saved.value = 'pending'
    writing = persist().finally(() => {
      writing = undefined
    })
    return writing
  }

  // pagehide alone can be too late for the final asynchronous IDB write.
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!loaded.value) return
    flush()
    if (saved.value === 'saved') return
    void save()
    event.preventDefault()
    event.returnValue = true
  }
  window.addEventListener('beforeunload', beforeUnload)
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', beforeUnload)
    void save()
  })

  function mountDoc(doc: StoredDraft) {
    loaded.value = false
    window.clearTimeout(timer)
    const autoTitle = doc.autoTitle ?? (doc.title === untitled || doc.title === suggestedTitle(doc.html))
    current.value = { ...doc, autoTitle, settings: { ...defaultSettings, ...doc.settings } }
    saved.value = doc.updated ? 'saved' : 'pending'
    remember(doc.id)
    loaded.value = true
    if (!doc.updated) void save()
  }
  async function init() {
    let initial: StoredDraft | undefined
    try {
      drafts.value = await listDrafts()
      const last = lastId()
      const id = drafts.value.find((item) => item.id === last)?.id || drafts.value[0]?.id
      if (id) initial = await loadDraft(id)
    } catch {
      notify('当前浏览器无法读取草稿，离开前请导出备份。')
    }
    const item = templates[0]
    mountDoc(initial || newArticle(item.title, contentOf(item), defaultSettings))
  }

  // Lock before any asynchronous read, then flush again before replacing the
  // editor in case input arrived during that read.
  async function navigate(action: () => Promise<boolean>) {
    if (!loaded.value || switching) return false
    switching = true
    try {
      if (!(await save())) return false
      const ok = await action()
      await nextTick()
      return ok
    } finally {
      switching = false
    }
  }
  function open(id: string, duplicate = false) {
    return navigate(async () => {
      try {
        const doc = await loadDraft(id)
        if (!doc) {
          notify('文稿已在其他窗口删除。')
          drafts.value = await listDrafts()
          return false
        }
        if (!(await save())) return false
        if (duplicate) mountDoc(newArticle(doc.title + ' · 副本', doc.html, doc.settings))
        else if (id !== current.value.id || doc.updated > current.value.updated) mountDoc(doc)
        listOpen.value = false
        return true
      } catch {
        notify('暂时无法读取这份文稿。')
        return false
      }
    })
  }
  function remove(id: string) {
    return navigate(async () => {
      try {
        const active = current.value.id === id
        const next = active ? drafts.value.find((t) => t.id !== id) : undefined
        const other = next ? await loadDraft(next.id) : undefined
        if (!(await save())) return false
        const expected = active ? current.value.updated : drafts.value.find((t) => t.id === id)?.updated
        if (expected === undefined) return false
        await deleteDraft(id, expected)
        drafts.value = drafts.value.filter((t) => t.id !== id)
        if (active) {
          flush()
          if (saved.value !== 'saved') return save()
          mountDoc(other ?? newArticle(untitled, '<p></p>', defaultSettings))
        }
        notify('文稿已删除')
        return true
      } catch (error) {
        if (error instanceof DraftConflict) {
          notify('文稿已在其他窗口修改或删除，请重新打开后确认。')
          drafts.value = await listDrafts().catch(() => drafts.value)
        } else notify('删除失败，请检查本地存储。')
        return false
      }
    })
  }
  function create(text = untitled, html = '<p></p>', style = defaultSettings) {
    return navigate(async () => {
      mountDoc(newArticle(text, html, style))
      listOpen.value = false
      return true
    })
  }
  function apply(item: ArticleTemplate) {
    return create(item.title, contentOf(item), { ...defaultSettings, themeId: item.theme })
  }
  async function showList() {
    listOpen.value = true
    try {
      await save()
      drafts.value = await listDrafts()
    } catch {
      notify('无法读取本地草稿。')
    }
  }
  return {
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
  }
}
