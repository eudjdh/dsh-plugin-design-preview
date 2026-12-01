/**
 * Plugin-owned UI language.
 *
 * The preview's own chrome defaults to Chinese regardless of the DSH locale,
 * and can be switched to English from the toolbar. Only tool copy is
 * translated; labels a design supplies through `Tweak` remain design content.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { LANGUAGE_STORAGE_KEY } from '../shared/constants.ts'
import type { Language } from '../shared/types.ts'
import { en, zh } from './locales.ts'

export type Translate = (key: string, params?: Record<string, unknown>) => string

const DICTIONARIES: Record<Language, Record<string, string>> = {
  zh: zh as unknown as Record<string, string>,
  en: en as unknown as Record<string, string>,
}

function readStored(): Language {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

let current: Language = typeof window === 'undefined' ? 'zh' : readStored()
const listeners = new Set<() => void>()

/** The language currently applied to the plugin UI. */
export function getLanguage(): Language {
  return current
}

/** Switch the plugin UI language and persist it for this browser. */
export function setLanguage(next: Language): void {
  if (next === current) return
  current = next
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
  } catch {
    // Storage may be unavailable; the choice still applies to this page.
  }
  for (const listener of listeners) listener()
}

/** Observe language changes. */
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Translate one key in an explicit language. */
export function translate(language: Language, key: string, params?: Record<string, unknown>): string {
  let text = DICTIONARIES[language][key] ?? DICTIONARIES.zh[key] ?? key
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}

/** React binding for the current language. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage, () => 'zh')
}

/** React binding for a translator that follows the current language. */
export function useTranslate(): Translate {
  const language = useLanguage()
  return useCallback((key: string, params?: Record<string, unknown>) => translate(language, key, params), [language])
}
