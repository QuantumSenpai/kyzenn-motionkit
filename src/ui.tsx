import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import type { Field, Params } from './contracts.ts'
import { clamp } from './math.ts'
import { draw, prefs, state as s, update } from './state.ts'
const paths: Record<string, string> = {
  Main: 'M3 4H11V12H3ZM15 4H21V8H15ZM3 16H11V20H3ZM15 12H21V20H15Z',
  Curves: 'M3 19C14 19 10 5 21 5M3 16V22M21 2V8',
  Effects: 'M13 2L5 14H11L10 22L20 9H13Z',
  Color: 'M12 2C10 6 4 12 4 15A8 8 0 0 0 20 15C20 12 14 5 12 2ZM8 15Q8 18 11 19',
  Text: 'M4 7V4H20V7M12 4V20M8 20H16',
  Shakes: 'M2 12H6L9 4L13 20L16 10L18 12H22',
  Transitions: 'M3 5H21V19H3ZM6 17L17 7',
  'One Frame': 'M4 4H20V20H4ZM8 4V20M16 4V20',
  Precompose: 'M3 8H16V21H3ZM8 3H21V16',
  'Null controller': 'M3 3H8M3 3V8M21 3H16M21 3V8M3 21H8M3 21V16M21 21H16M21 21V16M9 12H15M12 9V15',
  Rotation: 'M4 10A8 8 0 1 1 7 19M4 4V10H10',
  Flip: 'M12 2V22M3 18L8 6V18ZM21 18L16 6V18Z',
  Align: 'M3 3V21M6 5H19V10H6ZM6 14H14V19H6Z',
  Trim: 'M3 8H21M3 16H21M7 3V21M17 3V21',
  'Freeze frame': 'M3 5H21V19H3ZM9 9V15M15 9V15',
  'Keyframe utilities': 'M12 3L21 12L12 21L3 12Z',
  'Match transform': 'M3 3H12V12H3ZM12 12H21V21H12ZM15 5H19V9',
  'Reverse order': 'M3 7H20L16 3M21 17H4L8 21',
  Home: 'M3 10L12 3 21 10V21H15V14H9V21H3Z',
  Motion: 'M3 19C14 19 10 5 21 5M3 16V22M21 2V8M4 5H9M4 5V10',
  Reels: 'M3 8H21V21H3ZM3 8L2 4 20 1 21 5ZM8 3L11 7M14 2L17 6M10 12V17L15 14.5Z',
  Typography: 'M4 7V4H20V7M12 4V20M8 20H16',
  Media: 'M2 6Q2 4 4 4H9L12 7H20Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18Z',
  Library: 'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
  Doctor: 'M2 12H7L10 4 14 20 17 12H22',
  Settings: 'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4V8H12V4ZM14 10V14H18V10ZM6 16V20H10V16Z',
  Search: 'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
  Queue: 'M12 3A9 9 0 1 1 3 12M12 7V12L16 14M3 6H7M2 9H5',
  More: 'M3 12H5M11 12H13M19 12H21',
  Close: 'M6 6L18 18M6 18L18 6',
  Add: 'M12 4V20M4 12H20',
  Up: 'M6 14L12 8 18 14',
  Down: 'M6 10L12 16 18 10',
  Next: 'M9 5L16 12 9 19',
  Play: 'M6 4V20L20 12Z',
  Pause: 'M8 5V19M16 5V19',
  Restart: 'M4 5V19M19 5V19L7 12Z',
  Loop: 'M4 11V6H20L16 2M20 13V18H4L8 22',
  Pin: 'M9 3H15L16 10 19 14H5L8 10ZM12 14V22',
  Save: 'M6 3H18V21L12 17 6 21Z',
  Copy: 'M8 8H20V21H8ZM4 16H3V3H15V4',
  Workflow: 'M3 3H10V10H3ZM14 14H21V21H14ZM6 10V18H14',
  Reset: 'M4 5V10H9M4 10A8 8 0 1 1 5 17',
  'Anchor point': 'M12 2V7M12 17V22M2 12H7M17 12H22M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M12 12H12.1',
  'Layer stagger': 'M3 5H11V8H3ZM8 11H16V14H8ZM13 17H21V20H13Z',
  'Fit and fill': 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15M8 8H16V16H8Z',
  Randomise: 'M3 6H6C11 6 13 18 18 18H21L18 15M21 18L18 21M3 18H6L9 15M14 8L17 6H21L18 3M21 6L18 9',
  'Motion blur': 'M21 12A6 6 0 1 1 9 12A6 6 0 1 1 21 12M3 9H7M1 12H6M3 15H7',
  Figma: 'M4 3L21 12 14 14 11 21Z',
  Edit: 'M4 16L16 4 20 8 8 20H4ZM14 6L18 10',
  List: 'M4 6H20M4 12H20M4 18H20',
  Check: 'M4 12L10 18 20 6',
  Warning: 'M12 3L22 21H2ZM12 9V14M12 17V17.2',
  Frame: 'M4 7H20V17H4ZM8 4V20M16 4V20',
  Reverse: 'M4 8H20L16 4M20 16H4L8 20',
}
export function Icon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] || paths.Motion} />
    </svg>
  )
}
export function B({
  i,
  t,
  children,
  on,
  active,
  primary,
  disabled,
  cls = '',
}: {
  i?: string
  t?: string
  children?: ComponentChildren
  on?: () => void
  active?: boolean
  primary?: boolean
  disabled?: boolean
  cls?: string
}) {
  return (
    <button
      class={cls + (active ? ' active' : '') + (primary ? ' primary' : '')}
      aria-pressed={active}
      disabled={disabled}
      onClick={on}
      title={t || i}
      aria-label={!children || children === '•' || cls.startsWith('nav') ? t || i : undefined}
    >
      {i && <Icon name={i} />} {children}
    </button>
  )
}
export function Select({
  label,
  items,
  value,
  on,
}: {
  label: string
  items: string[]
  value: string
  on: (v: string) => void
}) {
  return (
    <select aria-label={label} title={label} value={value} onChange={(e) => on(e.currentTarget.value)}>
      {items.map((x) => (
        <option value={x}>{x || 'None'}</option>
      ))}
    </select>
  )
}
export function Tabs({ items, value, on }: { items: string[]; value: string; on: (v: string) => void }) {
  return (
    <div class="segments">
      {items.map((x) => (
        <B active={value === x} on={() => on(x)}>
          {x}
        </B>
      ))}
    </div>
  )
}
export function Section({
  title,
  children,
  extra,
  closed = false,
}: {
  title: string
  children: ComponentChildren
  extra?: ComponentChildren
  closed?: boolean
}) {
  const [hide, set] = useState(closed)
  return (
    <section>
      <div class="row">
        <button class="heading" aria-expanded={!hide} onClick={() => set(!hide)}>
          <Icon name={hide ? 'Next' : 'Down'} />
          {title}
        </button>
        {extra}
      </div>
      {!hide && <div class="body">{children}</div>}
    </section>
  )
}
export function Text({
  label,
  value,
  on,
  placeholder = '',
  max = 160,
}: {
  label: string
  value: string
  on: (v: string) => void
  placeholder?: string
  max?: number
}) {
  return (
    <input
      type="text"
      aria-label={label}
      title={label}
      maxLength={max}
      placeholder={placeholder || label}
      value={value}
      onInput={(e) => on(e.currentTarget.value)}
    />
  )
}
export function NumberBox({ f, value, on }: { f: Field; value: number; on: (n: number) => void }) {
  const drag = useRef([0, 0])
  const [draft, set] = useState<string | null>(null)
  const { min = 0, max = 100, step = 1, label, unit } = f
  const apply = (n: number) => {
    on(+clamp(n, min, max).toFixed(4))
    set(null)
  }
  function adjust(e: KeyboardEvent) {
    if (!['ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return
    e.preventDefault()
    apply(
      e.key === 'Home'
        ? +f.value
        : value +
            (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : e.altKey && step !== 1 ? 0.1 : 1),
    )
  }
  return (
    <label class="num">
      <span
        title="Drag to scrub · double-click to reset · Shift coarse · Option fine"
        onDblClick={() => apply(+f.value)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, value]
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            apply(
              drag.current[1] +
                Math.round((e.clientX - drag.current[0]) / 3) *
                  step *
                  (e.shiftKey ? 10 : e.altKey && step !== 1 ? 0.1 : 1),
            )
        }}
      >
        {label}
      </span>
      <input
        aria-label={label}
        type="number"
        step="any"
        min={min}
        max={max}
        value={draft ?? value}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else adjust(e)
        }}
        onInput={(e) => {
          const el = e.currentTarget
          set(el.value)
          if (el.validity.valid && el.value !== '' && (step !== 1 || Number.isInteger(+el.value)))
            on(+el.value)
        }}
        onBlur={(e) =>
          apply(
            e.currentTarget.value === ''
              ? value
              : step === 1
                ? Math.round(+e.currentTarget.value)
                : +e.currentTarget.value,
          )
        }
      />
      {unit && <small>{unit}</small>}
    </label>
  )
}
export function Fields({
  fields,
  p,
  change,
  skip = [],
}: {
  fields: Record<string, Field>
  p: Params
  change?: (k: string, v: string | number) => void
  skip?: string[]
}) {
  return (
    <div class="fields">
      {Object.entries(fields)
        .filter(([k]) => !skip.includes(k))
        .map(([k, f]) => {
          const set = (v: string | number) => {
            if (change) change(k, v)
            else p[k] = v
            draw()
          }
          return typeof f.value === 'number' ? (
            <NumberBox key={k} f={f} value={+p[k]} on={set} />
          ) : (
            <label key={k} class={k === 'script' ? 'full' : ''}>
              {f.label}
              {f.options ? (
                <Select label={f.label} items={f.options} value={String(p[k])} on={set} />
              ) : f.value.startsWith('#') ? (
                <input
                  aria-label={f.label}
                  type="color"
                  value={p[k]}
                  onInput={(e) => set(e.currentTarget.value)}
                />
              ) : k === 'script' ? (
                <textarea maxLength={10000} value={p[k]} onInput={(e) => set(e.currentTarget.value)} />
              ) : (
                <Text label={f.label} value={String(p[k])} on={set} max={k === 'manual' ? 10000 : 160} />
              )}
            </label>
          )
        })}
    </div>
  )
}
export function Brand({ p }: { p: Params }) {
  return (
    <B
      i="Settings"
      t="Copy matching fields from Settings"
      on={() => {
        for (const [k, v] of Object.entries(prefs.brand)) if (k in p) p[k] = v
        update('Brand settings copied')
      }}
    >
      Use brand
    </B>
  )
}
export function modal(name: string) {
  s.modal = name
  draw()
}
