/**
 * Insert the generated feedback into the chat composer.
 *
 * Preferred path is the documented draft-initialization contract: it appends
 * after whatever the user already typed and does not require the composer to
 * be mounted. A direct `setDraft` covers an older/newer input face, and the
 * clipboard is the final fallback so feedback is never lost.
 */
import type { DesignContext } from './platform.ts'
import { conversationOf, sessionsOf } from './platform.ts'

export type PrefillResult = 'applied' | 'copied' | 'failed'

async function copy(text: string): Promise<PrefillResult> {
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/**
 * Deliver one feedback message to the Session's composer.
 * @param ctx - client context.
 * @param sessionId - target Session.
 * @param text - Markdown feedback.
 * @returns how the text was delivered.
 */
export async function prefillMessage(ctx: DesignContext, sessionId: string, text: string): Promise<PrefillResult> {
  const sessions = sessionsOf(ctx)
  if (!sessions) return copy(text)

  let reference: ReturnType<typeof sessions.retain> | undefined
  try {
    reference = sessions.retain(sessionId, { source: 'designPreview' })
    const binding = await reference.ready
    const input = conversationOf(ctx)?.input
    if (input) {
      let applied = false
      try {
        if (typeof input.requestDraftInitialization === 'function') {
          applied =
            input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) === 'applied'
        }
      } catch {
        applied = false
      }
      if (!applied) {
        try {
          input.for(binding.ctx).setDraft(text)
          applied = true
        } catch {
          applied = false
        }
      }
      if (applied) {
        try {
          input.for(binding.ctx).focus()
        } catch {
          // Focus is best effort; the text is already in the composer.
        }
        return 'applied'
      }
    }
  } catch {
    // Retain or input resolution failed; fall back to the clipboard.
  } finally {
    reference?.release()
  }
  return copy(text)
}
