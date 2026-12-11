/** Stable identities shared by both halves and the frame bridge. */

/** npm package name; also the Loader row name and the module id in the bundle. */
export const PACKAGE_NAME = 'dsh-plugin-design-preview'

/** Tab kind discriminator; `openResource(address, { kind })` names it. */
export const DESIGN_KIND = 'design-preview'

/** Locale namespace for all user-facing copy. */
export const LOCALE_NS = 'designPreview'

/** localStorage prefix for per-file comment stores. */
export const COMMENT_STORAGE_PREFIX = 'dsh.designPreview.comments:'

/** sessionStorage prefix for the per-file `window.openai.widgetState` shim. */
export const WIDGET_STORAGE_PREFIX = 'dsh.designPreview.widget:'

/** localStorage key for the plugin's own UI language (independent of the DSH locale). */
export const LANGUAGE_STORAGE_KEY = 'dsh.designPreview.language'

/** Maximum comments kept per file. */
export const MAX_COMMENTS = 200

/** Message-port handshake retry interval (ms). */
export const HELLO_RETRY_MS = 250

/** Stop retrying the handshake after this many attempts. */
export const HELLO_MAX_ATTEMPTS = 40

export const BRIDGE_TIMEOUT_MS = HELLO_RETRY_MS * HELLO_MAX_ATTEMPTS
export const MAX_CAPTURED_CONTROLS = 96
export const MAX_WIDGET_STATE_LENGTH = 16 * 1024
