/** Inline 16px icons; the pane has no icon package dependency. */
import type { ReactElement } from 'react'

export type IconName =
  | 'annotate'
  | 'comment'
  | 'sliders'
  | 'send'
  | 'plus'
  | 'minus'
  | 'fit'
  | 'refresh'
  | 'external'
  | 'close'
  | 'fill'
  | 'phone'
  | 'tablet'
  | 'desktop'
  | 'warning'
  | 'check'
  | 'box'
  | 'arrow'
  | 'freehand'
  | 'camera'
  | 'undo'
  | 'history'
  | 'note'
  | 'reply'
  | 'reopen'
  | 'image'
  | 'sync'
  | 'offline'
  | 'download'
  | 'copy'
  | 'cursor'

const PATHS: Record<IconName, ReactElement> = {
  annotate: (
    <>
      <path d="M4 3.5 12.5 17l1.8-5.7L20 9.5 4 3.5Z" />
      <path d="M13 16.5 16.5 20" />
    </>
  ),
  comment: (
    <>
      <path d="M4 5.5h16v9.5H9l-5 4V5.5Z" />
      <path d="M8 9.5h8M8 12h5" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 16h3M11 16h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="16" r="2" />
    </>
  ),
  send: (
    <>
      <path d="M20 4 3.5 11l6.5 2.5L12.5 20 20 4Z" />
      <path d="M10 13.5 20 4" />
    </>
  ),
  plus: <path d="M10 4v12M4 10h12" />,
  minus: <path d="M4 10h12" />,
  fit: (
    <>
      <path d="M3 10h14M3 10l3-3M3 10l3 3M17 10l-3-3M17 10l-3 3" />
    </>
  ),
  refresh: (
    <>
      <path d="M16.5 7.5A7 7 0 1 0 17 12" />
      <path d="M17 3.5v4h-4" />
    </>
  ),
  external: (
    <>
      <path d="M11 5H5v10h10v-6" />
      <path d="M13.5 4.5H19V10M18.5 5 10 13.5" />
    </>
  ),
  close: <path d="M5 5l10 10M15 5 5 15" />,
  fill: (
    <>
      <rect x="3.5" y="5.5" width="13" height="9" rx="1.5" />
      <path d="M6.5 8h7" />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="7" height="15" rx="1.6" />
      <path d="M9 15.5h2" />
    </>
  ),
  tablet: (
    <>
      <rect x="4.5" y="3" width="11" height="14" rx="1.6" />
      <path d="M9 14.5h2" />
    </>
  ),
  desktop: (
    <>
      <rect x="2.5" y="4" width="15" height="9.5" rx="1.4" />
      <path d="M8 16.5h4M10 13.5v3" />
    </>
  ),
  warning: (
    <>
      <path d="M10 3 18 17H2L10 3Z" />
      <path d="M10 8v4M10 14.5v.5" />
    </>
  ),
  check: <path d="M4 10.5 8 14.5 16.5 5.5" />,
  box: (
    <>
      <rect x="3.5" y="5" width="13" height="10" rx="1.5" strokeDasharray="3 2.2" />
      <path d="M3.5 8.5V5H7M13 5h3.5v3.5M16.5 11.5V15H13M7 15H3.5v-3.5" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 16 16 4" />
      <path d="M11 4h5v5" />
    </>
  ),
  freehand: (
    <>
      <path d="M3.5 14.5c2-6 4.3-9.2 5.8-6.4 1.4 2.6 1.7 5.2 3.6 3.1 1.5-1.7 2.2-3.8 2.6-5.2" />
      <circle cx="15.8" cy="5.2" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  camera: (
    <>
      <path d="M3 7.5h3l1.2-2h5.6L14 7.5h3v8H3v-8Z" />
      <circle cx="10" cy="11.2" r="2.4" />
    </>
  ),
  undo: (
    <>
      <path d="M7 5.5 3.5 9 7 12.5" />
      <path d="M4 9h8a3.8 3.8 0 0 1 0 7.6H8.5" />
    </>
  ),
  history: (
    <>
      <path d="M3.6 10a6.5 6.5 0 1 0 2-4.6" />
      <path d="M3.6 4.4v4h4" />
      <path d="M10 6.6V10l2.6 1.6" />
    </>
  ),
  note: (
    <>
      <path d="M4 4h12v8l-4 4H4V4Z" />
      <path d="M12 16v-4h4" />
      <path d="M7.2 7.6h5.6M7.2 10.2h3.4" />
    </>
  ),
  reply: (
    <>
      <path d="M9 5 4 9.5 9 14" />
      <path d="M4.5 9.5H12a4 4 0 0 1 4 4V16" />
    </>
  ),
  reopen: (
    <>
      <path d="M4.5 10a5.5 5.5 0 1 1 1.7 4" />
      <path d="M4.5 5.8V10H8.7" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4.5" width="14" height="11" rx="1.6" />
      <circle cx="7.2" cy="8.2" r="1.3" />
      <path d="m4 14 4.2-4 2.8 2.5 2-1.8 3 3.3" />
    </>
  ),
  sync: (
    <>
      <path d="M4 7.5A6.5 6.5 0 0 1 16 6" />
      <path d="M16 3.4V6h-2.6" />
      <path d="M16 12.5A6.5 6.5 0 0 1 4 14" />
      <path d="M4 16.6V14h2.6" />
    </>
  ),
  offline: (
    <>
      <path d="M6 14.5h8a3 3 0 0 0 .8-5.9A4.5 4.5 0 0 0 6.2 7.5 3.5 3.5 0 0 0 6 14.5Z" />
      <path d="M4 4l12 12" />
    </>
  ),
  download: (
    <>
      <path d="M10 3.5v9M6 9l4 4 4-4" />
      <path d="M4 15.5h12" />
    </>
  ),
  copy: (
    <>
      <rect x="7" y="7" width="9" height="9" rx="1.5" />
      <path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" />
    </>
  ),
  cursor: <path d="M5 3.5 15.5 9l-4.4 1.4L9 15.5 5 3.5Z" />,
}

/**
 * Render one inline icon.
 * @param props.name - icon identity.
 * @param props.size - square size in CSS pixels.
 * @returns the svg element.
 */
export function Icon({ name, size = 16 }: { name: IconName; size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
