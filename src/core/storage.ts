import { createStore, get, promisifyRequest } from 'idb-keyval'
import type { Draft } from './types'

export type DraftSummary = Pick<Draft, 'id' | 'title' | 'updated'>
export type StoredDraft = Draft & { autoTitle?: boolean }
export class DraftConflict extends Error {}

const drafts = createStore('folio-wechat', 'drafts')
// A separate key range lets the sidebar load without deserializing photo data.
const articleKey = (id: string) => ['article', id]
const summaryKey = (id: string) => ['summary', id]

export async function listDrafts(): Promise<DraftSummary[]> {
  // IndexedDB sorts arrays after strings. IDs are strings, so this includes
  // every summary and no article, regardless of the characters in the ID.
  const range = IDBKeyRange.bound(['summary'], ['summary', []], false, true)
  const rows = await drafts('readonly', (store) => promisifyRequest<DraftSummary[]>(store.getAll(range)))
  return rows.sort((a, b) => b.updated - a.updated)
}

export async function loadDraft(id: string): Promise<StoredDraft | undefined> {
  return get<StoredDraft>(articleKey(id), drafts)
}

// Compare and write in one transaction. Two tabs cannot both commit against
// the same revision. Zero means a new document that must not yet exist.
function changeDraft(id: string, expected: number | undefined, change: (store: IDBObjectStore) => void) {
  return drafts('readwrite', (store) => {
    const request = store.get(summaryKey(id))
    let conflict = false
    request.onsuccess = () => {
      const previous: DraftSummary | undefined = request.result
      if (expected !== undefined && (previous?.updated ?? 0) !== expected) {
        conflict = true
        return
      }
      change(store)
    }
    return promisifyRequest(store.transaction).then(() => {
      if (conflict) throw new DraftConflict()
    })
  })
}

export async function saveDraft(draft: StoredDraft, expected?: number): Promise<void> {
  const { id, title, updated, html, autoTitle } = draft
  const summary: DraftSummary = { id, title, updated }
  // Do not send Vue proxies to IndexedDB's structured clone algorithm.
  const snapshot: StoredDraft = { ...summary, html, autoTitle, settings: { ...draft.settings } }
  await changeDraft(id, expected, (store) => {
    store.put(snapshot, articleKey(id))
    store.put(summary, summaryKey(id))
  })
}

export async function deleteDraft(id: string, expected?: number): Promise<void> {
  await changeDraft(id, expected, (store) => {
    store.delete(articleKey(id))
    store.delete(summaryKey(id))
  })
}
