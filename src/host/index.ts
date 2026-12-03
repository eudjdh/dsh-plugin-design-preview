/**
 * Host half of the design preview.
 *
 * The browser half does all rendering; this half only contributes one
 * on-demand skill that teaches the model how to author a design document this
 * preview (and Codex's visualize artifacts) can open. Keeping the Host surface
 * this small is deliberate: no tools, no filesystem access, no prompt sections.
 */
import skillContent from '../../skill/SKILL.md'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'

/** Kebab-case skill identity; prefixed so a user skill cannot shadow it by accident. */
export const SKILL_NAME = 'dsh-design-mockup'

/** Routing description shown in the model's skill catalog. */
export const SKILL_DESCRIPTION =
  'Author self-contained HTML design mockups (with variant carousels and live design controls) and show them inline in the chat via a design-preview fence, or in the DSH Design Preview tab.'

/**
 * Register the embedded skill when the composition has a skill registry.
 * The dynamic injection keeps the plugin harmless in profiles without skills.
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
}
