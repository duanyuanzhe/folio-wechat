import type { StyleSettings } from './types'
import { defaultSettings, sliders, themes } from './themes'
import createDOMPurify from 'dompurify'
import { marked } from 'marked'
import TurndownService from 'turndown'

const purifier = createDOMPurify(window)
const allowedTags = [
  'div',
  'section',
  'article',
  'aside',
  'figure',
  'figcaption',
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'span',
  'strong',
  'b',
  'i',
  'em',
  'u',
  'del',
  's',
  'strike',
  'mark',
  'a',
  'img',
  'code',
  'pre',
  'blockquote',
  'ol',
  'ul',
  'li',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
]
const allowedAttrs = [
  'href',
  'src',
  'alt',
  'title',
  'style',
  'start',
  'rowspan',
  'colspan',
  'data-gallery',
  'data-cols',
  'data-callout',
  'data-color',
]
const imageData = /^data:image\/(?:png|gif|jpe?g|webp|avif|bmp);base64,[a-z0-9+/]+={0,2}$/i
const callouts = new Set([
  'note',
  'tip',
  'quote',
  'warning',
  'card',
  'summary',
  'step',
  'end',
  'caption',
])

function safeImage(src: string) {
  if (src.startsWith('data:')) return imageData.test(src)
  if (!src || src.includes('\\') || src.startsWith('//')) return false
  try {
    const url = new URL(src, document.baseURI)
    if (url.username || url.password) return false
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin)
  } catch {
    return false
  }
}

function isColor(value: string) {
  return (
    /^(#[\da-f]{3,8}|[a-z]+|(?:rgba?|hsla?)\([\d\s.,%/+\-]+\))$/i.test(value) &&
    CSS.supports('color', value)
  )
}

// Read parsed values, then discard all original CSS, including network URLs,
// inherited variables, positioning and vendor-specific properties.
function filterStyle(el: HTMLElement) {
  const { color, backgroundColor, textAlign, fontWeight, fontStyle, textDecorationLine } = el.style
  el.removeAttribute('style')
  if (isColor(color)) el.style.color = color
  if (isColor(backgroundColor)) el.style.backgroundColor = backgroundColor
  if (/^(left|center|right|justify)$/.test(textAlign)) el.style.textAlign = textAlign
  if (/^(bold|[6-9]00)$/.test(fontWeight)) el.style.fontWeight = fontWeight
  if (fontStyle === 'italic') el.style.fontStyle = fontStyle
  if (/^(underline|line-through)$/.test(textDecorationLine))
    el.style.textDecorationLine = textDecorationLine
}

export function sanitizeContent(html: string): string {
  const fragment = purifier.sanitize(html, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttrs,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  if (!fragment) throw new Error('无法安全读取这段内容。')
  for (const el of fragment.querySelectorAll<HTMLElement>('*')) {
    if (el.hasAttribute('style')) filterStyle(el)
    if (
      el.hasAttribute('href') &&
      (el.tagName !== 'A' || !/^(https?:\/\/|mailto:|tel:|#)/i.test(el.getAttribute('href')!))
    ) {
      el.removeAttribute('href')
    }
    if (el.tagName === 'IMG') {
      if (!safeImage(el.getAttribute('src') || '')) el.remove()
    } else {
      el.removeAttribute('src')
    }
    if (el.hasAttribute('data-color') && (el.tagName !== 'MARK' || !isColor(el.dataset.color!))) {
      el.removeAttribute('data-color')
    }
    if (
      el.hasAttribute('data-callout') &&
      (el.tagName !== 'ASIDE' || !callouts.has(el.dataset.callout!))
    ) {
      el.removeAttribute('data-callout')
    }
    if (el.tagName === 'DIV' && el.dataset.gallery === 'true') {
      el.dataset.cols = el.dataset.cols === '3' ? '3' : '2'
    } else {
      el.removeAttribute('data-gallery')
      el.removeAttribute('data-cols')
    }
    for (const key of ['rowspan', 'colspan']) {
      if (el.hasAttribute(key) && !/^([1-9]|[1-4]\d|50)$/.test(el.getAttribute(key)!))
        el.removeAttribute(key)
    }
  }
  const template = document.createElement('template')
  template.content.append(fragment)
  return template.innerHTML
}

export function markdownToHtml(source: string): string {
  return sanitizeContent(marked.parse(source, { async: false, gfm: true }))
}

const customBlock = 'div[data-gallery="true"], aside[data-callout], table'
const markdown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  blankReplacement(_content, node) {
    if (node.matches(customBlock)) return '\n\n' + node.outerHTML + '\n\n'
    return node.matches('div,section,article,p,h1,h2,h3,h4,h5,h6,blockquote,li,ul,ol,pre') ? '\n\n' : ''
  },
})
// Preserve blocks with no lossless Markdown syntax. Marked reads these blocks
// back as HTML and they pass through the same allowlist as other imports.
markdown.addRule('folioBlocks', {
  filter(node) {
    return (
      node.matches(customBlock + ', mark, u, s, del, span[style]') ||
      (node.matches('p,h1,h2,h3,h4,h5,h6') && Boolean(node.style.textAlign))
    )
  },
  replacement(_content, node) {
    const el = node as HTMLElement
    return /^(MARK|U|S|DEL|SPAN)$/.test(el.tagName) ? el.outerHTML : '\n\n' + el.outerHTML + '\n\n'
  },
})

export function htmlToMarkdown(html: string): string {
  return markdown.turndown(html)
}

function plainToHtml(text: string): string {
  const holder = document.createElement('div')
  for (const line of text.split(/\r\n?|\n/)) {
    const p = document.createElement('p')
    p.textContent = line
    holder.append(p)
  }
  return holder.innerHTML
}

function restore(source: string) {
  // Never restore a draft ID or an unvalidated style object from disk.
  try {
    const data = JSON.parse(source)
    if (
      data?.type !== 'folio-wechat' ||
      data.version !== 1 ||
      typeof data.html !== 'string' ||
      typeof data.title !== 'string'
    )
      throw new Error()
    const options = data.settings
    const settings = { ...defaultSettings }
    if (themes.some((t) => t.id === options.themeId)) settings.themeId = options.themeId
    if (typeof options.accent === 'string' && /^#[0-9a-f]{6}$/i.test(options.accent))
      settings.accent = options.accent
    if (options.font === 'serif' || options.font === 'sans') settings.font = options.font
    for (const { key, min, max } of sliders) {
      const n = options[key]
      if (Number.isFinite(n) && n >= min && n <= max) settings[key] = n
    }
    const html = sanitizeContent(data.html)
    if (!html.trim()) throw new Error()
    return { title: data.title.trim().slice(0, 120) || '未命名文稿', html, settings }
  } catch {
    throw new Error('无法读取墨页原稿。请检查文件是否完整，或使用导出时的版本打开。')
  }
}

export async function importArticle(
  file: File,
): Promise<{ title: string; html: string; settings?: StyleSettings }> {
  if (/\.folio$/i.test(file.name)) {
    if (file.size > 64 * 1024 * 1024) throw new Error('原稿超过 64 MB，请先压缩图片或拆分文章。')
    return restore(await file.text())
  }
  if (file.size > 32 * 1024 * 1024) throw new Error('文件超过 32 MB，请先压缩图片或拆分文章。')
  const source = (await file.text()).replace(/^\uFEFF/, '').trim()
  if (!source) throw new Error('文件内容为空。')
  let html: string
  if (/\.(md|markdown)$/i.test(file.name)) html = markdownToHtml(source)
  else if (/\.html?$/i.test(file.name)) html = sanitizeContent(source)
  else if (/\.txt$/i.test(file.name)) html = plainToHtml(source)
  else throw new Error('请选择墨页原稿、Markdown、TXT 或 HTML 文件。')

  const template = document.createElement('template')
  template.innerHTML = html
  if (!template.content.textContent?.trim() && !template.content.querySelector('img')) {
    throw new Error('没有找到可导入的正文或图片。')
  }
  const title =
    template.content.querySelector('h1')?.textContent?.trim() ||
    file.name.replace(/\.[^.]+$/, '').trim() ||
    '未命名文稿'
  return { title: title.slice(0, 120), html }
}
