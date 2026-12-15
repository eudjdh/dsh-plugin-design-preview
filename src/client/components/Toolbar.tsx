/**
 * Compact preview toolbar: device frame, zoom, variant, design controls
 * (demoted to a secondary icon), reload and language.
 *
 * The annotation/comment/tweak buttons now live in the review-first header; the
 * toolbar keeps the 0.4.0 button labels (`手机`, `平板`, `桌面`, `铺满`,
 * `重新加载`, `设计控件`, `语言`) and the `.dp-toolbar` class.
 */
import type { ReactElement } from 'react'
import type { Translate } from '../platform.ts'
import type { DeviceId, Language, VariantState } from '../../shared/types.ts'
import { DEVICE_PRESETS } from '../../shared/types.ts'
import { Icon, type IconName } from './Icon.tsx'

const DEVICE_ICON: Record<DeviceId, IconName> = {
  fill: 'fill',
  mobile: 'phone',
  tablet: 'tablet',
  desktop: 'desktop',
}

const DEVICE_LABEL: Record<DeviceId, string> = {
  fill: 'device.fill',
  mobile: 'device.mobile',
  tablet: 'device.tablet',
  desktop: 'device.desktop',
}

function percent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`
}

export interface ToolbarProps {
  readonly t: Translate
  readonly device: DeviceId
  readonly onDevice: (id: DeviceId) => void
  readonly fixed: boolean
  readonly fit: boolean
  readonly zoom: number
  readonly onFit: () => void
  readonly onZoom: (next: number) => void
  readonly tweakCount: number
  readonly tweaksOpen: boolean
  readonly onToggleTweaks: () => void
  readonly variant: VariantState | null
  readonly language: Language
  readonly onLanguage: (language: Language) => void
  readonly onReload: () => void
}

/**
 * Render the compact preview toolbar.
 * @param props - current view state and callbacks.
 * @returns the toolbar element.
 */
export function Toolbar(props: ToolbarProps): ReactElement {
  const { t } = props
  const fixed = props.fixed
  return (
    <div className="dp-toolbar" role="toolbar" aria-label={t('tab.title')} data-dp-toolbar="">
      <div className="dp-seg" role="group" aria-label={t('device.label')}>
        {DEVICE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="dp-icon-btn"
            aria-pressed={props.device === preset.id}
            title={t(DEVICE_LABEL[preset.id])}
            aria-label={t(DEVICE_LABEL[preset.id])}
            onClick={() => props.onDevice(preset.id)}
          >
            <Icon name={DEVICE_ICON[preset.id]} />
          </button>
        ))}
      </div>

      {fixed ? (
        <div className="dp-zoom" role="group" aria-label={t('zoom.value')}>
          <button
            type="button"
            className="dp-icon-btn"
            title={t('zoom.out')}
            aria-label={t('zoom.out')}
            onClick={() => props.onZoom(Math.max(0.25, Math.round((props.zoom - 0.1) * 100) / 100))}
          >
            <Icon name="minus" size={14} />
          </button>
          <button
            type="button"
            className={`dp-zoom-value${props.fit ? ' is-muted' : ''}`}
            title={t('zoom.fit')}
            aria-label={t('zoom.fit')}
            onClick={props.onFit}
          >
            {props.fit ? t('zoom.fit') : percent(props.zoom)}
          </button>
          <button
            type="button"
            className="dp-icon-btn"
            title={t('zoom.in')}
            aria-label={t('zoom.in')}
            onClick={() => props.onZoom(Math.min(2, Math.round((props.zoom + 0.1) * 100) / 100))}
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
      ) : null}

      <span className="dp-toolbar-spacer" />

      {props.variant && props.variant.count > 1 ? (
        <span className="dp-variant" title={t('feedback.variant')}>
          {props.variant.name}
        </span>
      ) : null}

      {props.tweakCount > 0 ? (
        <>
          <span className="dp-toolbar-sep" aria-hidden="true" />
          <button
            type="button"
            className="dp-icon-btn dp-tweaks-btn"
            data-dp-action="tweaks"
            title={t('tweaks.title')}
            aria-label={t('tweaks.title')}
            aria-expanded={props.tweaksOpen}
            onClick={props.onToggleTweaks}
          >
            <Icon name="sliders" />
          </button>
        </>
      ) : null}

      <button
        type="button"
        className="dp-icon-btn"
        data-dp-action="reload"
        title={t('status.reload')}
        aria-label={t('status.reload')}
        onClick={props.onReload}
      >
        <Icon name="refresh" />
      </button>

      <select
        className="dp-lang"
        value={props.language}
        title={t('language.label')}
        aria-label={t('language.label')}
        onChange={(event) => props.onLanguage(event.target.value === 'en' ? 'en' : 'zh')}
      >
        <option value="zh">中文</option>
        <option value="en">English</option>
      </select>
    </div>
  )
}
