declare module '*.md' {
  const content: string
  export default content
}

declare module 'virtual:bridge' {
  /** The compiled in-frame bridge program, embedded as one script body. */
  export const BRIDGE_CODE: string
}
