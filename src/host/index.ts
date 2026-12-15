/**
 * Host half of the design preview.
 *
 * 1. It contributes the on-demand `dsh-design-mockup` skill (the model's design
 *    authoring instructions).
 * 2. It owns the review loop: a persistent review store, the browser-callable
 *    `design-preview` session command and the agent-callable `design_preview`
 *    tool. The browser and the agent share one store (see the DSH
 *    `user-actions` reference); the UI never maintains a second operation path.
 */
import skillContent from '../../skill/SKILL.md'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import { registerQaTool } from './qa.ts'
import { registerReviewCommand, registerReviewTool, reviewStore } from './review.ts'
import type { ReviewCommandRegistry, ReviewToolRegistry } from './review.ts'

/** Kebab-case skill identity; prefixed so a user skill cannot shadow it by accident. */
export const SKILL_NAME = 'dsh-design-mockup'

/** Routing description shown in the model's skill catalog. */
export const SKILL_DESCRIPTION =
  'Author self-contained HTML design mockups (with variant carousels and live design controls) and show them inline in the chat via a design-preview fence, or in the DSH Design Preview tab. Also covers the design review loop: read, wait for, reply to and resolve the user\'s annotations.'

/**
 * Register the embedded skill, the review command and the review tool when
 * the composition provides those services. Each dynamic injection keeps the
 * plugin harmless in profiles without the corresponding service.
 * @param ctx - Host plugin context.
 */
export function apply(ctx: Context): void {
  ctx.inject(['skills'], (scope) => {
    scope.effect(
      () =>
        scope.skills.register({
          name: SKILL_NAME,
          description: SKILL_DESCRIPTION,
          source: 'runtime',
          content: skillContent,
        }),
      'design-preview: skill',
    )
  })

  ctx.inject(['commands', 'tools'], (scope) => {
    scope.effect(() => {
      const store = reviewStore()
      const commands = scope.get('commands') as ReviewCommandRegistry
      const tools = scope.get('tools') as ReviewToolRegistry
      const removeCommand = registerReviewCommand(commands, store)
      const removeTool = registerReviewTool(tools, store)
      const removeQa = registerQaTool(scope, {})
      return () => {
        removeQa()
        removeCommand()
        removeTool()
        store.dispose()
      }
    }, 'design-preview: review loop')
  })
}
