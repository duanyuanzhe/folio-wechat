import createDOMPurify from 'dompurify'
import type { StyleSettings } from './types'
import { defaultSettings, themes } from './themes'

const purifier = createDOMPurify(window)
const allowedTags = [
  'p',
  'section',
  'div',
  'aside',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'small',
  'u',
  's',
  'del',
  'strike',
  'span',
  'mark',
  'sub',
  'sup',
  'a',
  'blockquote',
  'ul',
  'ol',
  'li',
  'code',
  'pre',
  'img',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
]
const fonts = {
  sans: "-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif",
  serif: "'Songti SC','STSong','Noto Serif CJK SC','SimSun',serif",
}
const mono = "Menlo,Consolas,'Liberation Mono',monospace"

function clamp(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

function escapeText(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function mixture(a: string, b: string, weight: number) {
  const rgb = [1, 3, 5].map((i) => {
    const aChannel = parseInt(a.slice(i, i + 2), 16)
    const bChannel = parseInt(b.slice(i, i + 2), 16)
    return Math.round(aChannel * weight + bChannel * (1 - weight))
      .toString(16)
      .padStart(2, '0')
  })
  return '#' + rgb.join('')
}

// Read only supported declarations. Never copy a pasted CSS string into the output.
function color(value: string | null) {
  return value && /^(?:#[a-f\d]{3,8}|rgba?\([\d.,% /]+\)|[a-z]{3,24})$/i.test(value) ? value : ''
}

function inlineFormatting(el: HTMLElement) {
  const css = el.style
  const foreground = color(css.color)
  const background = color(css.backgroundColor)
  let style = ''
  if (foreground) style += `color:${foreground};`
  if (background) style += `background-color:${background};`
  if (/^(?:bold|[6-9]00)$/.test(css.fontWeight)) style += 'font-weight:bold;'
  if (css.fontStyle === 'italic') style += 'font-style:italic;'
  if (/^([1-3]\d|4[0-8])px$/.test(css.fontSize)) style += `font-size:${css.fontSize};`
  if (/^(underline|line-through)$/.test(css.textDecorationLine)) {
    style += `text-decoration:${css.textDecorationLine};`
  }
  return style
}

function alignment(el: HTMLElement, fallback: string) {
  const align = el.style.textAlign || el.getAttribute('align')
  return align && /^(?:left|center|right|justify)$/.test(align) ? align : fallback
}

function imageSource(src: string) {
  // Keep only raster image data and web or document-relative URLs.
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|apng);base64,[a-z\d+/]+={0,2}$/i.test(src)) return src
  if (!src || src.startsWith('//') || src.includes('\\')) return ''
  try {
    const link = new URL(src, document.baseURI)
    if (link.username || link.password) return ''
    if (link.protocol === 'https:' || (link.protocol === 'http:' && link.origin === location.origin)) {
      return escapeText(src)
    }
  } catch {
    /* Skip malformed image URLs. */
  }
  return ''
}

// Tiptap serializes each local photo as a long, double-quoted base64 attribute.
// Parse a lightweight placeholder instead of feeding megabytes through the HTML
// parser on every keystroke. Only raster data with a strict alphabet can bypass
// the parser, and only an exact <img src> match can restore one of those values.
function separatePhotos(html: string) {
  const photos = new Map<string, string>()
  if (!html.includes('src="data:image/')) return { html, photos }
  const prefix = 'data:image/folio,' + Math.random().toString(36).slice(2) + '-'
  const pattern =
    /(<img\b[^<>]*?\ssrc=")(data:image\/(?:png|jpe?g|gif|webp|avif|bmp|apng);base64,[a-zA-Z0-9+/]+={0,2})"/g
  const source = html.replace(pattern, (_, start, data) => {
    const key = prefix + photos.size
    photos.set(key, data)
    return start + key + '"'
  })
  return { html: source, photos }
}

/**
 * Shared by live preview, rich clipboard and file export. Rebuild HTML from
 * a small vocabulary so the result has no dependency on app styles/scripts.
 */
export function renderArticle(html: string, settings: StyleSettings): string {
  const theme = themes.find((item) => item.id === settings.themeId) ?? themes[0]!
  const font = settings.font === 'serif' || settings.font === 'sans' ? settings.font : theme.font
  const face = fonts[font]
  const { bg, ink } = theme
  const accent = /^#[a-f\d]{6}$/i.test(settings.accent) ? settings.accent : theme.accent
  const tint = mixture(accent, bg, 0.075)
  const border = mixture(accent, bg, 0.32)
  const secondary = mixture(ink, bg, 0.72)
  const size = clamp(settings.fontSize, 12, 32, defaultSettings.fontSize)
  const leading = clamp(settings.lineHeight, 1, 3, defaultSettings.lineHeight)
  const tracking = clamp(settings.letterSpacing, -1, 6, defaultSettings.letterSpacing)
  const gap = clamp(settings.paragraphGap, 0, 64, defaultSettings.paragraphGap)
  const margin = clamp(settings.margin, 0, 64, defaultSettings.margin)
  const radius = clamp(settings.radius, 0, 96, defaultSettings.radius)
  const spacing = `margin:0 0 ${gap}px;`
  const body = `font-size:${size}px;line-height:${leading};letter-spacing:${tracking}px;`
  const small = Math.max(12, size - 2)
  let headingNumber = 0

  const input = separatePhotos(html)
  const fragment = purifier.sanitize(input.html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: [
      'src',
      'alt',
      'href',
      'style',
      'align',
      'start',
      'colspan',
      'rowspan',
      'data-color',
      'data-gallery',
      'data-cols',
      'data-callout',
    ],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
  })
  if (!fragment) throw new Error('无法安全解析文章，请检查导入的内容。')

  function children(parent: Node): string {
    let result = ''
    for (const child of parent.childNodes) result += renderNode(child)
    return result
  }

  function title(el: HTMLElement, text: string) {
    const centered = ['center', 'color', 'mark'].includes(theme.title)
    const align = alignment(el, centered ? 'center' : 'left')
    const headColor = ['color', 'bar', 'line'].includes(theme.title) ? accent : ink
    const style = [
      `margin:0 0 ${gap + 6}px;`,
      `padding:${centered ? 12 : 4}px 0 0;`,
      `font-family:${face};font-size:${size + 7}px;font-weight:${font === 'serif' ? 600 : 700};`,
      `line-height:1.45;letter-spacing:${tracking + (centered ? 1.3 : 0.3)}px;`,
      `text-align:${align};color:${headColor};`,
    ]
    if (theme.title === 'line') style.push(`border-bottom:1px solid ${accent};padding-bottom:14px;`)
    if (theme.title === 'bar') style.push(`border-left:5px solid ${accent};padding:0 0 0 13px;`)
    if (theme.title === 'mark') {
      text = `<span style="border-bottom:5px solid ${border};padding:0 4px;">${text}</span>`
    }
    return `<h1 style="${style.join('')}">${text}</h1>`
  }

  function heading(el: HTMLElement, text: string) {
    const align = alignment(el, theme.heading === 'center' ? 'center' : 'left')
    const style = [
      `margin:${Math.max(20, gap + 8)}px 0 ${Math.max(10, gap - 4)}px;`,
      `font-size:${size + 3}px;font-weight:700;line-height:1.4;`,
      `text-align:${align};color:${theme.heading === 'plain' ? ink : accent};`,
    ]
    switch (theme.heading) {
      case 'side':
        style.push(`padding-left:11px;border-left:3px solid ${accent};`)
        break
      case 'rule':
        style.push(`padding-bottom:8px;border-bottom:1px solid ${border};`)
        break
      case 'underline':
        text = `<span style="border-bottom:2px solid ${accent};padding-bottom:3px;">${text}</span>`
        break
      case 'number':
        headingNumber++
        // The writer may have supplied chapter numbers or re-imported an export.
        if (
          !/^\s*(?:第?[一二三四五六七八九十百\d]+(?:[章节、.．)）]|\s)|[（(][一二三四五六七八九十百\d]+[）)])/.test(
            el.textContent || '',
          )
        ) {
          text = `<span style="font-family:${fonts.sans};font-size:${size + 5}px;">${String(headingNumber).padStart(2, '0')} </span>${text}`
        }
        break
      case 'fill':
        style.push(`background-color:${tint};padding:9px 13px;border-radius:4px;`)
        break
      case 'dot':
        text = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;vertical-align:middle;margin:0 10px 3px 0;background-color:${accent};"></span>${text}`
        break
      case 'center':
        style.push(`letter-spacing:${tracking + 1.5}px;`)
    }
    return `<h2 style="${style.join('')}">${text}</h2>`
  }

  const quoteStyles = {
    inset: `border-left:3px solid ${accent};background-color:${tint};padding:13px 16px;`,
    rule: `border-top:1px solid ${border};border-bottom:1px solid ${border};color:${accent};padding:14px 4px;text-align:center;`,
    side: `border-left:3px solid ${border};padding:2px 0 2px 15px;`,
    tint: `padding:15px 17px;border-radius:8px;background-color:${tint};color:${accent};`,
    frame: `border:1px solid ${border};padding:14px 16px;border-radius:5px;`,
    center: `text-align:center;color:${accent};padding:8px 16px;font-size:${size + 1}px;`,
  }

  function callout(el: HTMLElement, text: string) {
    const kind = el.getAttribute('data-callout') || 'note'
    const formats = {
      note: `border-left:3px solid ${accent};background-color:${tint};padding:12px 15px;`,
      tip: `background-color:${tint};color:${accent};padding:12px 16px;border-radius:9px;`,
      quote: quoteStyles[theme.quote],
      warning: 'background-color:#fff7eb;border-left:3px solid #bf752f;color:#7c471f;padding:13px 15px;',
      card: `border:1px solid ${border};border-radius:9px;padding:17px;`,
      summary: `border-top:2px solid ${accent};padding:15px 16px;background-color:${tint};`,
      step: `border-bottom:1px dashed ${border};padding:6px 0 9px;color:${accent};font-weight:bold;`,
      end: `padding:16px 0;text-align:center;letter-spacing:3px;color:${accent};font-size:${small}px;`,
      caption: `text-align:center;line-height:1.6;color:${secondary};font-size:${small}px;margin-top:-${Math.round(gap / 2)}px;`,
    }
    const key = Object.prototype.hasOwnProperty.call(formats, kind)
      ? (kind as keyof typeof formats)
      : 'note'
    const align = alignment(el, '')
    const style = formats[key] + (align ? `text-align:${align};` : '')
    return `<aside data-callout="${key}" style="box-sizing:border-box;${spacing}${style}">${text}</aside>`
  }

  function image(el: HTMLElement, cols?: 2 | 3) {
    const raw = el.getAttribute('src') || ''
    const src = input.photos.get(raw) ?? imageSource(raw)
    const alt = escapeText(el.getAttribute('alt') || '')
    if (!src) return alt
    const style = cols
      ? `display:inline-block;vertical-align:middle;width:${cols === 2 ? '48.5' : '31.83'}%;margin:0.75%;`
      : `display:block;width:100%;margin:0 auto ${el.parentElement ? 0 : gap}px;`
    return `<img src="${src}" alt="${alt}" style="${style}max-width:100%;height:auto;border-radius:${radius}px;" />`
  }

  function gallery(el: HTMLElement) {
    const cols = el.getAttribute('data-cols') === '3' ? 3 : 2
    const pictures = Array.from(el.querySelectorAll('img'), (img) => image(img, cols)).join('')
    return `<div data-gallery="true" data-cols="${cols}" style="${spacing}font-size:0;line-height:0;letter-spacing:0;text-align:center;">${pictures}</div>`
  }

  function renderNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.nodeValue || '')
    if (node.nodeType !== Node.ELEMENT_NODE) return ''
    const el = node as HTMLElement
    const tag = el.localName
    if (tag === 'img') return image(el)
    if (tag === 'div' && el.hasAttribute('data-gallery')) return gallery(el)
    const inner = children(el)
    switch (tag) {
      case 'h1':
        return title(el, inner)
      case 'h2':
        return heading(el, inner)
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        return `<${tag} style="font-size:${size + 1}px;font-weight:700;line-height:1.5;margin:20px 0 10px;color:${accent};text-align:${alignment(el, 'left')};">${inner}</${tag}>`
      case 'p': {
        const compact = /^(?:blockquote|li|td|th|aside)$/.test(el.parentElement?.localName || '')
        const gapStyle = compact ? `margin:0 0 ${el.nextElementSibling ? 6 : 0}px;` : spacing
        const align = alignment(el, compact ? 'inherit' : 'left')
        return `<p style="${gapStyle}text-align:${align};${compact ? '' : body}${inlineFormatting(el)}">${inner || (el.nextElementSibling ? '<br>' : '')}</p>`
      }
      case 'aside':
        return callout(el, inner)
      case 'blockquote':
        return `<blockquote style="${spacing}font-size:${size - 1}px;color:${secondary};line-height:1.8;${quoteStyles[theme.quote]}">${inner}</blockquote>`
      case 'strong':
      case 'b': {
        const colorMark = el.closest<HTMLElement>('span[style]')?.style.color
        return `<strong style="font-weight:700;color:${colorMark ? 'inherit' : accent};${inlineFormatting(el)}">${inner}</strong>`
      }
      case 'i':
      case 'em':
        return `<em style="font-style:italic;${inlineFormatting(el)}">${inner}</em>`
      case 'mark': {
        const highlight =
          color(el.getAttribute('data-color')) || color(el.style.backgroundColor) || '#FFEDAC'
        return `<mark data-color="${highlight}" style="color:inherit;background-color:${highlight};">${inner}</mark>`
      }
      case 's':
      case 'del':
      case 'strike':
        return `<s style="text-decoration:line-through;">${inner}</s>`
      case 'u':
        return `<u style="text-decoration:underline;">${inner}</u>`
      case 'small':
      case 'sup':
      case 'sub':
      case 'span': {
        const style = inlineFormatting(el)
        return `<${tag}${style ? ` style="${style}"` : ''}>${inner}</${tag}>`
      }
      case 'br':
        return '<br>'
      case 'hr':
        return `<hr style="height:0;width:28%;margin:28px auto;border:0;border-top:1px solid ${border};">`
      case 'a': {
        const url = (el.getAttribute('href') || '').trim()
        if (!/^(?:https?:\/\/|mailto:|tel:|#)/i.test(url)) return inner
        return `<a href="${escapeText(url)}" style="color:${accent};text-decoration:underline;">${inner}</a>`
      }
      case 'ul':
      case 'ol': {
        const start = Number(el.getAttribute('start'))
        const startAttr =
          tag === 'ol' && Number.isInteger(start) && el.hasAttribute('start') ? ` start="${start}"` : ''
        const type = tag === 'ol' ? 'decimal' : 'disc'
        return `<${tag}${startAttr} style="${spacing}list-style-type:${type};padding-left:1.6em;">${inner}</${tag}>`
      }
      case 'li':
        return `<li style="margin:4px 0;padding-left:2px;">${inner}</li>`
      case 'pre':
        return `<pre style="${spacing}padding:14px 16px;white-space:pre-wrap;text-align:left;overflow-wrap:anywhere;border-radius:7px;background-color:#233432;color:#F4F8F6;font-family:${mono};font-size:${small}px;line-height:1.65;letter-spacing:0;">${inner}</pre>`
      case 'code':
        if (el.parentElement?.localName === 'pre')
          return `<code style="font:inherit;color:inherit;">${inner}</code>`
        return `<code style="font-family:${mono};font-size:0.9em;color:${accent};background-color:${tint};border-radius:3px;padding:1px 4px;">${inner}</code>`
      case 'figure':
        return `<figure style="${spacing}">${inner}</figure>`
      case 'figcaption':
        return `<figcaption style="margin-top:8px;font-size:${small}px;color:${secondary};text-align:center;">${inner}</figcaption>`
      case 'table':
        return `<table style="${spacing}width:100%;table-layout:fixed;border-collapse:collapse;line-height:1.6;font-size:${small}px;">${inner}</table>`
      case 'thead':
      case 'tbody':
      case 'tfoot':
      case 'tr':
        return `<${tag}>${inner}</${tag}>`
      case 'th':
      case 'td': {
        const attrs = ['colspan', 'rowspan']
          .map((key) => {
            const value = el.getAttribute(key)
            return value && /^[1-9]\d?$/.test(value) ? ` ${key}="${value}"` : ''
          })
          .join('')
        const head = tag === 'th' ? `background-color:${tint};font-weight:700;color:${accent};` : ''
        return `<${tag}${attrs} style="${head}border:1px solid ${border};padding:7px 9px;word-break:break-word;text-align:${alignment(el, 'left')};">${inner}</${tag}>`
      }
      default:
        return inner
    }
  }

  const style =
    'box-sizing:border-box;width:100%;max-width:100%;overflow-wrap:anywhere;text-align:left;' +
    `padding:22px ${margin}px 24px;background-color:${bg};color:${ink};font-family:${face};` +
    body
  return `<section style="${style}">${children(fragment)}</section>`
}
