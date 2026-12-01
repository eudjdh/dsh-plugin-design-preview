import { beforeEach, describe, expect, it } from 'vitest'
import { getLanguage, setLanguage, subscribeLanguage, translate } from '../src/client/i18n.ts'
import { LANGUAGE_STORAGE_KEY } from '../src/shared/constants.ts'

describe('plugin language', () => {
  beforeEach(() => {
    setLanguage('zh')
    window.localStorage.clear()
  })

  it('defaults tool copy to Chinese', () => {
    expect(translate('zh', 'send.action')).toBe('发送到对话')
    expect(translate('zh', 'annotate.on')).toBe('标注')
    expect(translate('zh', 'language.label')).toBe('语言')
  })

  it('switches to English and persists the choice', () => {
    setLanguage('en')
    expect(getLanguage()).toBe('en')
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(translate('en', 'send.action')).toBe('Send to chat')
  })

  it('notifies subscribers on a change only', () => {
    let calls = 0
    const off = subscribeLanguage(() => {
      calls += 1
    })
    setLanguage('zh')
    setLanguage('en')
    off()
    setLanguage('zh')
    expect(calls).toBe(1)
  })

  it('interpolates parameters and falls back to the key', () => {
    expect(translate('zh', 'comments.countMany', { count: 3 })).toBe('3 条批注')
    expect(translate('zh', 'missing.key')).toBe('missing.key')
  })
})
