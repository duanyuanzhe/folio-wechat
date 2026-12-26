import type { Draft } from './types'
import { htmlToMarkdown } from './transfer-import'

export { sanitizeContent, markdownToHtml, htmlToMarkdown, importArticle } from './transfer-import'
export type ExportFormat = 'html' | 'md' | 'txt' | 'png' | 'folio' | 'zip'

function parse(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  return template
}

// Operate on a detached tree after serializing any rich-text version.
function textOf(fragment: DocumentFragment) {
  for (const el of fragment.querySelectorAll('br,p,h1,h2,h3,h4,h5,h6,blockquote,li,aside,pre,tr')) {
    el.after('\n')
  }
  for (const el of fragment.querySelectorAll('td:not(:last-child),th:not(:last-child)')) el.after('\t')
  return (fragment.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
}

async function embedImage(url: string) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('无法读取图片')
    const blob = await response.blob()
    if (!/^image\/(?:png|jpe?g|gif|webp|avif|bmp)$/i.test(blob.type)) throw new Error('无法识别图片格式')
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  } catch {
    throw new Error('图片加载失败，请检查网络，或把受跨域限制的外链图片换成本地图片。')
  } finally {
    window.clearTimeout(timeout)
  }
}

// Local paths cannot be resolved in WeChat or after sharing a downloaded file.
// Clipboard and Markdown may keep external URLs. HTML and PNG must work offline.
async function pack(html: string, offline: boolean) {
  const template = parse(html)
  const byUrl = new Map<string, HTMLImageElement[]>()
  for (const img of template.content.querySelectorAll('img')) {
    const src = img.getAttribute('src')
    if (!src || src.startsWith('data:')) continue
    const url = new URL(src, document.baseURI)
    if (!offline && url.origin !== location.origin) continue
    if (!/^https?:$/.test(url.protocol)) throw new Error('请先将图片保存到本地，再插入正文。')
    const targets = byUrl.get(url.href) || []
    targets.push(img)
    byUrl.set(url.href, targets)
  }
  // Limit simultaneous image downloads and reuse the result for repeated URLs.
  const queue = byUrl.entries()
  async function worker() {
    for (const [url, targets] of queue) {
      const data = await embedImage(url)
      for (const img of targets) img.src = data
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, byUrl.size) }, worker))
  return template
}

type ClipboardContent = { html: string; text: string }

function copyFallback(content: ClipboardContent) {
  let copied = false
  const handler = (event: ClipboardEvent) => {
    if (!event.clipboardData) return
    event.preventDefault()
    event.stopImmediatePropagation()
    event.clipboardData.setData('text/html', content.html)
    event.clipboardData.setData('text/plain', content.text)
    copied = true
  }
  document.addEventListener('copy', handler, true)
  try {
    return document.execCommand('copy') && copied
  } catch {
    return false
  } finally {
    document.removeEventListener('copy', handler, true)
  }
}

export async function copyArticle(rendered: string): Promise<void> {
  const content = pack(rendered, false).then((template) => ({
    html: template.innerHTML,
    text: textOf(template.content),
  }))
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    // Pass promises directly to the browser so Safari sees the original user
    // gesture even when an image still has to be converted to a data URL.
    const rich = content.then((c) => new Blob([c.html], { type: 'text/html' }))
    const plain = content.then((c) => new Blob([c.text], { type: 'text/plain' }))
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': rich, 'text/plain': plain })])
      return
    } catch {
      await Promise.allSettled([rich, plain])
    }
  }
  if (!copyFallback(await content)) {
    throw new Error('浏览器未允许复制，请允许剪贴板权限，或导出 HTML 后手动复制。')
  }
}

async function renderPng(template: HTMLTemplateElement) {
  const { toBlob } = await import('html-to-image')
  const frame = document.createElement('div')
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:375px;pointer-events:none;'
  const article = document.createElement('div')
  article.style.cssText = 'width:375px;background:#fff;overflow:hidden;'
  for (const img of template.content.querySelectorAll('img')) img.loading = 'eager'
  article.append(template.content)
  frame.append(article)
  document.body.append(frame)
  try {
    await Promise.all(Array.from(article.querySelectorAll('img'), (img) => img.decode())).catch(() => {
      throw new Error('文章内有无法解码的图片，请替换后重试。')
    })
    await document.fonts.ready
    const { offsetWidth: width, offsetHeight: height } = article
    if (!height) throw new Error('没有可导出的正文。')
    if (height > 16000) throw new Error('文章过长，请分段导出长图，或使用 HTML 格式。')
    // Bound both canvas dimensions and total pixels, including on Retina displays.
    const pixelRatio = Math.min(3, 16000 / height, Math.sqrt(15000000 / (width * height)))
    const blob = await toBlob(article, { width, height, pixelRatio, skipFonts: true })
    if (!blob) throw new Error('长图生成失败，请缩短正文或导出 HTML。')
    return blob
  } finally {
    frame.remove()
  }
}

function toDocument(title: string, html: string) {
  const tag = document.createElement('title')
  tag.textContent = title
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
${tag.outerHTML}
<style>*{box-sizing:border-box}body{margin:0 auto;max-width:677px}img{max-width:100%}</style>
</head>
<body>${html}</body>
</html>`
}

function download(blob: Blob, title: string, extension: string) {
  const link = document.createElement('a')
  const name =
    title
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim()
      .slice(0, 75) || '未命名文稿'
  link.href = URL.createObjectURL(blob)
  link.download = name + '.' + extension
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

async function packPhotos(template: HTMLTemplateElement) {
  const photos = template.content.querySelectorAll('img')
  if (!photos.length) throw new Error('这篇文章里还没有图片。')
  const { zipSync } = await import('fflate')
  const entries: Record<string, Uint8Array> = {}
  for (const [i, photo] of photos.entries()) {
    const source = photo.getAttribute('src') || ''
    const type = source.match(/^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i)
    if (!type) throw new Error('有图片格式无法识别，请换成本地图片再导出。')
    const suffix = type[1].toLowerCase().replace('jpeg', 'jpg')
    const name = String(i + 1).padStart(3, '0') + '.' + suffix
    const bytes = atob(source.slice(type[0].length))
    const data = new Uint8Array(bytes.length)
    for (let j = 0; j < bytes.length; j++) data[j] = bytes.charCodeAt(j)
    entries[name] = data
  }
  return new Blob([zipSync(entries, { level: 0 })], { type: 'application/zip' })
}

export async function exportArticle(
  draft: Draft,
  rendered: string,
  format: ExportFormat,
): Promise<void> {
  const { html, title } = draft
  let file: Blob
  if (format === 'zip') {
    file = await packPhotos(await pack(rendered, true))
  } else if (format === 'folio') {
    const settings = { ...draft.settings }
    const source = await pack(html, false)
    const payload = JSON.stringify({
      type: 'folio-wechat',
      version: 1,
      title,
      html: source.innerHTML,
      settings,
    })
    if (new Blob([payload]).size > 64 * 1024 * 1024) throw new Error('原稿超过 64 MB，请分篇备份。')
    file = new Blob([payload], { type: 'application/json' })
  } else if (format === 'txt') {
    file = new Blob([textOf(parse(html).content)], { type: 'text/plain;charset=utf-8' })
  } else if (format === 'md') {
    const source = await pack(html, false)
    file = new Blob([htmlToMarkdown(source.innerHTML)], { type: 'text/markdown;charset=utf-8' })
  } else {
    const template = await pack(rendered, true)
    file =
      format === 'png'
        ? await renderPng(template)
        : new Blob([toDocument(title, template.innerHTML)], { type: 'text/html;charset=utf-8' })
  }
  download(file, title, format)
}
