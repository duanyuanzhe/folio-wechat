export type Photo = { src: string; alt: string }

export const photoAccept = 'image/jpeg,image/png,image/webp,image/gif,image/avif'

// Word may supply local files separately from <img src="file:/…"> or
// <img src="cid:…">. Resolve them in an inert template before sanitization.
export function clipboardArticle(html: string, text: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  for (const el of template.content.querySelectorAll('style,script,title')) el.remove()
  if (template.content.textContent?.trim()) return template
  if (!text.trim()) {
    if (template.content.querySelector('[data-gallery],table,aside[data-callout]')) return template
    return
  }
  const images = Array.from(template.content.querySelectorAll('img'))
  template.content.replaceChildren()
  for (const line of text.split(/\r\n?|\n/)) {
    const paragraph = document.createElement('p')
    paragraph.textContent = line
    template.content.append(paragraph)
  }
  template.content.append(...images)
  return template
}

export function clipboardPhotos(article: HTMLTemplateElement, photos: (Photo | undefined)[]) {
  const images = Array.from(article.content.querySelectorAll('img'))
  const unresolved = images.filter((img) =>
    /^(?:$|file:|cid:|blob:)/i.test(img.getAttribute('src') || ''),
  )
  // Without a one-to-one mapping, leave usable remote images intact.
  const slots = images.length === photos.length ? images : unresolved
  photos.forEach((photo, index) => {
    if (!photo) return
    const target = slots[index] || document.createElement('img')
    target.src = photo.src
    if (!target.alt) target.alt = photo.alt
    if (!target.parentNode) article.content.append(target)
  })
  return article.innerHTML
}

function readDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

// Decode only one source at a time. Keep transparent PNGs lossless and avoid
// flattening animated GIFs to their first frame.
export async function preparePhoto(file: File): Promise<Photo> {
  if (!photoAccept.split(',').includes(file.type)) {
    throw new Error('请选择 JPG、PNG、WebP、GIF 或 AVIF 图片')
  }
  if (file.size > 30 * 1024 * 1024) throw new Error('单张图片请小于 30 MB')
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    const alt = '配图'
    const longest = Math.max(image.naturalWidth, image.naturalHeight)
    if (!longest) throw new Error('图片格式无法识别')
    if (file.type === 'image/gif' || (longest <= 1920 && file.size < 500 * 1024)) {
      return { src: await readDataURL(file), alt }
    }

    const scale = Math.min(1, 1920 / longest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法处理此图片')
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
    const result = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.86))
    canvas.width = canvas.height = 0
    const keepOriginal = !result || (scale === 1 && result.size >= file.size)
    return { src: await readDataURL(keepOriginal ? file : result), alt }
  } finally {
    URL.revokeObjectURL(url)
  }
}
