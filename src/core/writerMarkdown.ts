import { htmlToMarkdown, markdownToHtml } from './transfer'

// Keep embedded images out of the editable source. Only exact image src
// attributes may reference an alias, never text, code or other links.
export class SourceDraft {
  private images = new Map<string, string>()
  private ids = new Map<string, string>()
  private prefix = this.newPrefix()

  private newPrefix() {
    return 'folio-' + crypto.getRandomValues(new Uint32Array(2)).join('-') + '-'
  }

  reset() {
    this.images.clear()
    this.ids.clear()
    this.prefix = this.newPrefix()
  }

  compact(markdown: string) {
    return /data:image\//i.test(markdown) ? this.toSource(markdownToHtml(markdown)) : markdown
  }

  expand(markdown: string) {
    return this.images.size ? htmlToMarkdown(this.toHTML(markdown)) : markdown
  }

  toHTML(markdown: string) {
    const html = markdownToHtml(markdown)
    if (!this.images.size) return html
    const template = document.createElement('template')
    template.innerHTML = html
    for (const img of template.content.querySelectorAll('img[src]')) {
      const src = this.images.get(img.getAttribute('src')!)
      if (src) img.setAttribute('src', src)
    }
    return template.innerHTML
  }

  toSource(html: string) {
    if (!/data:image\//i.test(html)) return htmlToMarkdown(html)
    const template = document.createElement('template')
    template.innerHTML = html
    for (const img of template.content.querySelectorAll('img[src]')) {
      const src = img.getAttribute('src')!
      if (!/^data:image\//i.test(src)) continue
      let id = this.ids.get(src)
      if (!id) {
        id = this.prefix + (this.images.size + 1) + '.local'
        this.ids.set(src, id)
        this.images.set(id, src)
      }
      img.setAttribute('src', id)
    }
    return htmlToMarkdown(template.innerHTML)
  }
}
