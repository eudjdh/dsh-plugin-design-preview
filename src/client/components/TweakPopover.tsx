/** Floating panel for host-rendered `Tweak` controls. */
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { Translate } from '../platform.ts'
import type { TweakControl, TweakGroup } from '../../shared/types.ts'
import { Icon } from './Icon.tsx'

type LocalValues = Record<string, number | string | boolean>

export interface TweakPopoverProps {
  readonly t: Translate
  readonly groups: readonly TweakGroup[]
  readonly onSet: (groupId: string, controlId: string, value: number | string | boolean) => void
  readonly onReset: (groupId: string) => void
  readonly onClose: () => void
}

function shownValue(control: TweakControl, local: LocalValues): number | string | boolean {
  return local[control.id] ?? control.value
}

function Control({
  group,
  control,
  local,
  onSet,
}: {
  group: TweakGroup
  control: TweakControl
  local: LocalValues
  onSet: TweakPopoverProps['onSet']
}): ReactElement {
  const id = `${group.id}-${control.id}`
  const value = shownValue(control, local)
  switch (control.kind) {
    case 'slider':
      return (
        <label className="dp-control" htmlFor={id}>
          <span className="dp-control-label">
            {control.label}
            <span className="dp-control-value">
              {String(value)}
              {control.unit ?? ''}
            </span>
          </span>
          <input
            id={id}
            type="range"
            min={control.min}
            max={control.max}
            step={control.step}
            value={Number(value)}
            onChange={(event) => onSet(group.id, control.id, Number(event.target.value))}
          />
        </label>
      )
    case 'color':
      return (
        <label className="dp-control dp-control-row" htmlFor={id}>
          <span className="dp-control-label">{control.label}</span>
          <span className="dp-color">
            <input
              id={id}
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : '#000000'}
              onChange={(event) => onSet(group.id, control.id, event.target.value)}
            />
            <code>{String(value)}</code>
          </span>
        </label>
      )
    case 'toggle':
      return (
        <label className="dp-control dp-control-row" htmlFor={id}>
          <span className="dp-control-label">{control.label}</span>
          <input
            id={id}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onSet(group.id, control.id, event.target.checked)}
          />
        </label>
      )
    case 'select':
      return (
        <label className="dp-control dp-control-row" htmlFor={id}>
          <span className="dp-control-label">{control.label}</span>
          <select id={id} value={String(value)} onChange={(event) => onSet(group.id, control.id, event.target.value)}>
            {control.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )
    default:
      return <></>
  }
}

/**
 * Render the design-controls panel.
 *
 * Values are held locally while the user drags and echoed back by the frame,
 * so a round trip never snaps a controlled input back under the pointer.
 * @param props - groups and handlers.
 * @returns the panel element.
 */
export function TweakPopover({ t, groups, onSet, onReset, onClose }: TweakPopoverProps): ReactElement {
  const [local, setLocal] = useState<LocalValues>({})
  const visible = groups.filter((group) => group.visible && group.controls.length > 0)

  const update = (groupId: string, controlId: string, value: number | string | boolean): void => {
    setLocal((previous) => ({ ...previous, [controlId]: value }))
    onSet(groupId, controlId, value)
  }

  return (
    <section className="dp-tweaks" aria-label={t('tweaks.title')} role="dialog">
      <header className="dp-sheet-head">
        <span className="dp-sheet-title">{t('tweaks.title')}</span>
        <button type="button" className="dp-icon-btn" aria-label={t('common.close')} onClick={onClose}>
          <Icon name="close" size={14} />
        </button>
      </header>
      {visible.length === 0 ? (
        <p className="dp-empty-hint">{t('tweaks.empty')}</p>
      ) : (
        visible.map((group) => (
          <div key={group.id} className="dp-tweak-group">
            <div className="dp-tweak-head">
              <h4>{group.label}</h4>
              <button
                type="button"
                className="dp-link-btn"
                onClick={() => {
                  setLocal({})
                  onReset(group.id)
                }}
              >
                {t('tweaks.reset')}
              </button>
            </div>
            {group.controls.map((control) => (
              <Control key={control.id} group={group} control={control} local={local} onSet={update} />
            ))}
          </div>
        ))
      )}
    </section>
  )
}
