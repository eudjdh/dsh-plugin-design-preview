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
