/**
 * Comment persistence plus an in-page store.
 *
 * Two occurrences of the same file (a duplicated tab) must see one list, and
 * other browser tabs must see it too. The store is keyed by the persistence
 * key, hydrates lazily from localStorage, and writes back on a short debounce.
 */
import { COMMENT_STORAGE_PREFIX, MAX_COMMENTS } from '../shared/constants.ts'
import type { DesignComment, ElementSnapshot } from '../shared/types.ts'

interface Entry {
  comments: readonly DesignComment[]
  readonly listeners: Set<() => void>
  loaded: boolean
}

const entries = new Map<string, Entry>()
const persistTimers = new Map<string, number>()

function isSnapshot(value: unknown): value is ElementSnapshot {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record['tag'] === 'string' &&
    typeof record['text'] === 'string' &&
    Array.isArray(record['classes']) &&
    typeof record['styles'] === 'object' &&
    record['styles'] !== null
  )
}

function isComment(value: unknown): value is DesignComment {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record['id'] === 'string' &&
    record['kind'] === 'element' &&
    typeof record['selector'] === 'string' &&
    typeof record['note'] === 'string' &&
    typeof record['createdAt'] === 'number' &&
    isSnapshot(record['snapshot'])
  )
}

function storageKey(key: string): string {
  return `${COMMENT_STORAGE_PREFIX}${key}`
}

/** Read the stored comments for one file from localStorage. */
export function loadComments(key: string): DesignComment[] {
  try {
    const raw = window.localStorage.getItem(storageKey(key))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return []
    const comments = (parsed as { comments?: unknown }).comments
    if (!Array.isArray(comments)) return []
    return comments.filter(isComment).slice(0, MAX_COMMENTS)
  } catch {
    return []
  }
}

/** Write the comments for one file. */
export function storeComments(key: string, comments: readonly DesignComment[]): void {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify({ v: 1, comments: comments.slice(0, MAX_COMMENTS) }))
  } catch {
    // Quota or a disabled storage backend: comments stay in memory for this page.
  }
}

function entryOf(key: string): Entry {
  let entry = entries.get(key)
  if (!entry) {
    entry = { comments: [], listeners: new Set(), loaded: false }
    entries.set(key, entry)
  }
  if (!entry.loaded) {
    entry.loaded = true
    entry.comments = loadComments(key)
  }
  return entry
}

function notify(entry: Entry): void {
  for (const listener of entry.listeners) listener()
}

/** Current comments for a key; the reference is stable until the next change. */
export function commentsSnapshot(key: string): readonly DesignComment[] {
  return entryOf(key).comments
}

/** Observe changes from this page or another browser tab. */
export function subscribeComments(key: string, listener: () => void): () => void {
  const entry = entryOf(key)
  entry.listeners.add(listener)
  return () => entry.listeners.delete(listener)
}

/** Apply one update and persist it after a short idle period. */
export function setCommentsStore(
  key: string,
  action: readonly DesignComment[] | ((previous: readonly DesignComment[]) => readonly DesignComment[]),
): void {
  const entry = entryOf(key)
  const next = (typeof action === 'function' ? action(entry.comments) : action).slice(-MAX_COMMENTS)
  if (next === entry.comments) return
  entry.comments = next
  notify(entry)
  const existing = persistTimers.get(key)
  if (existing !== undefined) window.clearTimeout(existing)
  persistTimers.set(
    key,
    window.setTimeout(() => {
      persistTimers.delete(key)
      storeComments(key, entryOf(key).comments)
    }, 250),
  )
}

// Another browser tab rewrote a file's comments: adopt them without writing back.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || !event.key.startsWith(COMMENT_STORAGE_PREFIX)) return
    const key = event.key.slice(COMMENT_STORAGE_PREFIX.length)
    const entry = entries.get(key)
    if (!entry) return
    entry.comments = loadComments(key)
    notify(entry)
  })
}
