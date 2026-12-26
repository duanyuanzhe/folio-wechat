import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    target: 'es2022',
    license: { fileName: 'third-party-licenses.txt' },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(?:prosemirror-|orderedmap|w3c-keyname)/.test(id)) return 'prosemirror'
          if (/node_modules\/@tiptap/.test(id)) return 'editor'
          if (/node_modules\/(?:marked|turndown)/.test(id)) return 'markdown'
        },
      },
    },
  },
})
