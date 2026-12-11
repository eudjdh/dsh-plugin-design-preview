import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefillMessage } from '../src/client/prefill.ts'
import type { ConversationInput, DesignContext } from '../src/client/platform.ts'

function context(input: ConversationInput) {
  const binding = { ctx: {} }
  const release = vi.fn()
  const services: Record<string, unknown> = {
    sessions: { retain: () => ({ ready: Promise.resolve(binding), release }) },
    conversation: { input },
  }
  const ctx = { get: (service: string) => services[service] } as unknown as DesignContext
  return { binding, ctx, release }
}

afterEach(() => vi.unstubAllGlobals())

describe('feedback prefill', () => {
  it('requests append and focuses the composer only after the request applies', async () => {
    const focus = vi.fn()
    const request = vi.fn<NonNullable<ConversationInput['requestDraftInitialization']>>(() => 'applied')
    const { binding, ctx, release } = context({ requestDraftInitialization: request, for: () => ({ focus }) })
    expect(await prefillMessage(ctx, 'review-session', 'feedback')).toBe('applied')
    expect(request).toHaveBeenCalledWith(binding, { prompt: 'feedback', whenDraftExists: 'append' })
    expect(focus).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
  })

  it.each(['blocked', 'preserved', 'unavailable', 'throws'] as const)(
    'uses the clipboard and leaves the composer alone when the request is %s',
    async (result) => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      vi.stubGlobal('navigator', { clipboard: { writeText } })
      const resolveInput = vi.fn(() => ({ focus: vi.fn(), setDraft: vi.fn() }))
      const { ctx, release } = context({
        for: resolveInput,
        ...(result === 'unavailable' ? {} : {
          requestDraftInitialization: () => {
            if (result === 'throws') throw new Error('draft service unavailable')
            return result
          },
        }),
      })
      expect(await prefillMessage(ctx, 'review-session', 'feedback')).toBe('copied')
      expect(resolveInput).not.toHaveBeenCalled()
      expect(writeText).toHaveBeenCalledWith('feedback')
      expect(release).toHaveBeenCalledOnce()
    },
  )
})
