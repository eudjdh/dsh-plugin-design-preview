/**
 * Comment persistence plus an in-page store.
 *
 * Two occurrences of the same file (a duplicated tab) must see one list, and
 * other browser tabs must see it too. The store is keyed by the persistence
 * key. Older lists are a read-only baseline. Each edit writes just the
 * affected comment IDs, so separate tabs cannot replace unrelated edits.
 */
import { COMMENT_STORAGE_PREFIX, MAX_COMMENTS } from '../shared/constants.ts'
import { DEVICE_PRESETS } from '../shared/types.ts'
import type { CommentView, DesignComment } from '../shared/types.ts'
import { isCommentInteraction, isSnapshot } from '../shared/protocol.ts'

interface Entry {
  comments: readonly DesignComment[]
  readonly listeners: Set<() => void>
  readonly unsaved: Map<string, DesignComment | null>
}

const entries = new Map<string, Entry>()
const ITEM_STORAGE_PREFIX = 'dsh.designPreview.comment:'

function isComment(value: unknown): value is DesignComment {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record['id'] === 'string' &&
    record['kind'] === 'element' &&
    typeof record['selector'] === 'string' &&
    typeof record['note'] === 'string' &&
    typeof record['createdAt'] === 'number' &&
    isSnapshot(record['snapshot']) &&
    (record['view'] === undefined || isCommentView(record['view'])) &&
    (record['interaction'] === undefined || isCommentInteraction(record['interaction']))
  )
}

function isCommentView(value: unknown): value is CommentView {
  if (typeof value !== 'object' || value === null) return false
  const { device, width, height, scale, fit, scheme, variant } = value as Partial<CommentView>
  return (
    DEVICE_PRESETS.some((preset) => preset.id === device) &&
    typeof width === 'number' && Number.isInteger(width) && width >= 0 &&
    typeof height === 'number' && Number.isInteger(height) && height >= 0 &&
    typeof scale === 'number' && scale >= 0.25 && scale <= 2 &&
    typeof fit === 'boolean' &&
    (scheme === 'light' || scheme === 'dark') &&
    (variant === undefined || (typeof variant === 'string' && variant.length <= 200))
  )
}

function itemPrefix(key: string): string {
  return `${ITEM_STORAGE_PREFIX}${encodeURIComponent(key)}:`
}

function parseJson(raw: string | null): unknown {
  try {
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

/** Combine the previous list format, persisted edits and in-memory fallbacks. */
export function loadComments(
  key: string,
  unsaved: ReadonlyMap<string, DesignComment | null> = new Map(),
  previous: readonly DesignComment[] = [],
): DesignComment[] {
  const byId = new Map<string, DesignComment>()
  try {
    const storage = window.localStorage
    const baseline = parseJson(storage.getItem(`${COMMENT_STORAGE_PREFIX}${key}`)) as { comments?: unknown } | null
    if (Array.isArray(baseline?.comments)) {
      for (const comment of baseline.comments.filter(isComment).slice(0, MAX_COMMENTS)) {
        byId.set(comment.id, comment)
      }
    }
    const prefix = itemPrefix(key)
    for (let index = 0; index < storage.length; index += 1) {
      const item = storage.key(index)
      if (!item?.startsWith(prefix)) continue
      let id: string
      try {
        id = decodeURIComponent(item.slice(prefix.length))
      } catch {
        continue
      }
      const value = parseJson(storage.getItem(item))
      if (value === null) byId.delete(id)
      if (isComment(value) && value.id === id) byId.set(id, value)
    }
  } catch {
    // Keep the last readable list if access to browser storage is revoked.
    byId.clear()
    for (const comment of previous) byId.set(comment.id, comment)
  }
  for (const [id, value] of unsaved) {
    if (value === null) byId.delete(id)
    else byId.set(id, value)
  }
  return [...byId.values()]
    .sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id))
    .slice(-MAX_COMMENTS)
}

function entryOf(key: string): Entry {
  let entry = entries.get(key)
  if (!entry) {
    entry = { comments: loadComments(key), listeners: new Set(), unsaved: new Map() }
    entries.set(key, entry)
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

export function hasUnsavedComments(key: string): boolean {
  return entryOf(key).unsaved.size > 0
}

/** Copy archived comments without replacing edits or evicting current comments. */
export function mergeArchivedComments(
  current: readonly DesignComment[],
  archived: readonly DesignComment[],
): readonly DesignComment[] {
  if (archived.length === 0 || current.length >= MAX_COMMENTS) return current
  const merged = [...current]
  const ids = new Set(current.map((comment) => comment.id))
  for (const comment of archived) {
    if (merged.length >= MAX_COMMENTS) break
    if (ids.has(comment.id)) continue
    merged.push(comment)
    ids.add(comment.id)
  }
  return merged
}

/** Observe changes from this page or another browser tab. */
export function subscribeComments(key: string, listener: () => void): () => void {
  const entry = entryOf(key)
  entry.listeners.add(listener)
  return () => entry.listeners.delete(listener)
}

/** Persist only the IDs changed by the caller's update. */
export function setCommentsStore(
  key: string,
  action: readonly DesignComment[] | ((previous: readonly DesignComment[]) => readonly DesignComment[]),
): void {
  const entry = entryOf(key)
  const previous = new Map(entry.comments.map((comment) => [comment.id, comment]))
  const next = (typeof action === 'function' ? action(entry.comments) : action).slice(-MAX_COMMENTS)
  const changes = new Map<string, DesignComment | null>()
  for (const comment of next) {
    if (comment !== previous.get(comment.id)) changes.set(comment.id, comment)
    previous.delete(comment.id)
  }
  for (const id of previous.keys()) changes.set(id, null)
  if (changes.size === 0) return
  for (const [id, value] of changes) entry.unsaved.set(id, value)
  retrySavingComments(key)
}

export function retrySavingComments(key: string): void {
  const entry = entryOf(key)
  for (const [id, value] of entry.unsaved) {
    try {
      window.localStorage.setItem(`${itemPrefix(key)}${encodeURIComponent(id)}`, JSON.stringify(value))
      entry.unsaved.delete(id)
    } catch {
      // Keep the write available for another attempt or export.
    }
  }
  entry.comments = loadComments(key, entry.unsaved, entry.comments)
  notify(entry)
}

// Re-read after a change so a delayed event cannot restore an older entry.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea && event.storageArea !== window.localStorage) return
    for (const [key, entry] of entries) {
      if (event.key !== null && event.key !== `${COMMENT_STORAGE_PREFIX}${key}` && !event.key.startsWith(itemPrefix(key))) continue
      entry.comments = loadComments(key, entry.unsaved, entry.comments)
      notify(entry)
    }
  })
}
