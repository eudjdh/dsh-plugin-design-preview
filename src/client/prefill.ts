/**
 * Insert the generated feedback into the chat composer.
 *
 * The draft-initialization contract appends to the user's draft without
 * mounting the composer. Copy the feedback when that contract cannot apply it.
 */
import type { DesignContext } from './platform.ts'
import { conversationOf, sessionsOf } from './platform.ts'

export type PrefillResult = 'applied' | 'copied' | 'failed'

export async function copyFeedback(text: string): Promise<'copied' | 'failed'> {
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
  if (!sessions) return copyFeedback(text)

  let reference: ReturnType<typeof sessions.retain> | undefined
  try {
    reference = sessions.retain(sessionId, { source: 'designPreview' })
    const binding = await reference.ready
    const input = conversationOf(ctx)?.input
    if (input?.requestDraftInitialization?.(binding, { prompt: text, whenDraftExists: 'append' }) === 'applied') {
      try {
        input.for(binding.ctx).focus()
      } catch {
        // The feedback is already in the composer.
      }
      return 'applied'
    }
  } catch {
    // Retain or input resolution failed; fall back to the clipboard.
  } finally {
    reference?.release()
  }
  return copyFeedback(text)
}
