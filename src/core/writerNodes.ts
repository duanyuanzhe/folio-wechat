import { Node } from '@tiptap/core'
import type { DOMOutputSpec } from '@tiptap/pm/model'
import { Image } from '@tiptap/extension-image'
import type { Photo } from './images'

// Use the same image normalization path for typing, paste, and file import.
// The built-in input rule directly constructs an image from arbitrary text.
export const Picture = Image.extend({
  addInputRules() {
    return []
  },
}).configure({ allowBase64: true })

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes() {
    return {
      kind: {
        default: 'note',
        parseHTML: (el) => el.getAttribute('data-callout') || 'note',
        renderHTML: (attrs) => ({ 'data-callout': attrs.kind }),
      },
    }
  },
  parseHTML: () => [{ tag: 'aside[data-callout]' }],
  renderHTML: ({ HTMLAttributes }) => ['aside', HTMLAttributes, 0],
})

// An image group is a single undoable unit. Its saved HTML contains normal
// image elements so it survives export and re-import outside of ProseMirror.
export const Gallery = Node.create({
  name: 'gallery',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      photos: {
        default: [],
        parseHTML: (el) =>
          Array.from(el.querySelectorAll('img[src]'), (img) => ({
            src: img.getAttribute('src') || '',
            alt: img.getAttribute('alt') || '',
          })),
        rendered: false,
      },
      cols: {
        default: 2,
        parseHTML: (el) => (el.getAttribute('data-cols') === '3' ? 3 : 2),
        rendered: false,
      },
    }
  },
  parseHTML: () => [{ tag: 'div[data-gallery]' }],
  renderHTML({ node }) {
    const images = (node.attrs.photos as Photo[]).map(({ src, alt }): DOMOutputSpec => [
      'img',
      { src, alt },
    ])
    return ['div', { 'data-gallery': 'true', 'data-cols': node.attrs.cols }, ...images]
  },
})
