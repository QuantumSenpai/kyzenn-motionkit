import type {
  Action,
  CommandDefinition,
  Field,
  HostAdapter,
  OperationPlan,
  Params,
  PresetRecipe,
} from './contracts.ts'
import { curves, easings } from './math.ts'
export const num = (label: string, value: number, min = 0, max = 100, step = 1, unit = ''): Field => ({
  label,
  value,
  min,
  max,
  step,
  unit,
})
export const pick = (label: string, options: string[], value = options[0]): Field => ({
  label,
  value,
  options,
})
export const str = (label: string, value: string): Field => ({ label, value })
export const duration = num('Duration', 1, 0.1, 120, 0.1, 's')
export const timing = {
  duration,
  delay: num('Delay', 0, 0, 30, 0.1, 's'),
  ease: pick('Easing', easings, 'Smooth'),
}
export const font = pick('Font', ['System', 'Helvetica Neue', 'Georgia', 'Courier New', 'Arial'])
export const color = str('Accent', '#c6f64a'),
  bg = str('Background', '#181818')
export const direction = pick('Direction', ['Right', 'Left', 'Up', 'Down'])
export const position = { x: num('X', 50, 0, 100, 1, '%'), y: num('Y', 50, 0, 100, 1, '%') }
export const seed = num('Seed', 24, 0, 99999)
export const reels =
  'Editorial Photography|Figma Playground|Infinite Canvas|Photo Mosaic|Scrapbook|Polaroid|Filmstrip|Contact Sheet|Newspaper Reveal|Minimal Documentary|Speaker Introduction|Group Photo Reveal|Photo Stack|Magazine Spread|Kinetic Photo Grid|Memory Wall'.split(
    '|',
  )
export const figma =
  'Multiplayer cursor|Named cursor|Cursor drag|Selection rectangle|Resize handles|Frame labels|Animated comment bubbles|Text selection|Text replacement|Animated highlight|Auto layout rearrangement|Component swap|Frame duplication|Context menu|Alignment guides|Pixel reveal|Infinite canvas zoom|Group selection|Prototype transition|Animated measurement indicators'.split(
    '|',
  )
export const types =
  'Typewriter|Scramble|Word Reveal|Character Reveal|Kinetic Scale|Text Punch|Rolling Numbers|Masked Text|Tracking Reveal|Highlight Sweep|Text Replacement|Newspaper Headline|Speaker Lower Third|Subtitle Styling|Editorial Title|Text Behind Subject'.split(
    '|',
  )
export const sample = `Remember when we said...

Kolkata is building with it.

Well...

WE DID.

One room.
Many minds.

Beyond the screens.

Built in Kolkata.
Together.`
export const commands: CommandDefinition[] = []
type Fields = Record<string, Field>
export function defaults(fields: Fields): Params {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.value]))
}
function register(category: string, names: string[], fields: Fields, ae = false) {
  names.forEach((name) => {
    const id = category.toLowerCase() + '.' + name.toLowerCase().replaceAll(' ', '-')
    const required = category === 'Curve' || name === 'Keyframe utilities' ? 'keys' : ae ? 'layers' : null
    commands.push({
      id,
      name,
      category,
      fields,
      defaults: defaults(fields),
      hosts: ae ? ['AE'] : ['AE', 'Pr'],
      required,
      availability: required ? 'Select ' + required + ' in After Effects' : 'Preview available in demo',
      effects: 'Preview ' + name + ' on ' + (required || 'the local canvas') + ' only',
      undo: false,
      performance: category === 'Reels' ? 'heavy' : category === 'Motion' ? 'light' : 'medium',
    })
  })
}
register(
  'Curve',
  ['Curve editor'],
  {
    duration,
    side: pick('Selected sides', ['Both','Incoming','Outgoing']),
    ease: pick('Curve', [...easings, 'Custom'], 'Smooth'),
    ...Object.fromEntries(
      ['X1', 'Y1', 'X2', 'Y2'].map((k, i) => [
        k,
        num(k, curves.Smooth[i], i % 2 ? -1 : 0, i % 2 ? 2 : 1, 0.01),
      ]),
    ),
    reverse: pick('Reverse', ['Off', 'On']),
  },
  true,
)
export const anchors = [
  'Top left',
  'Top',
  'Top right',
  'Left',
  'Center',
  'Right',
  'Bottom left',
  'Bottom',
  'Bottom right',
]
const amount = num('Amount', 30, 0, 100, 1, '%')
const quick: Record<string, Fields> = {
  'Anchor point': { anchor: pick('Point', anchors, 'Center') },
  Align: {
    anchor: pick('Align to', [...anchors, 'Horizontal centre', 'Vertical centre']),
    bounds: pick('Bounds', ['Composition', 'Selection']),
  },
  Distribute: { axis: pick('Axis', ['Horizontal', 'Vertical']) },
  'Fit and fill': {
    fit: pick('Mode', ['Fit', 'Fill', 'Fit width', 'Fit height', 'Contain', 'Cover', 'Reset scale']),
  },
  'Layer stagger': {
    duration,
    order: pick('Order', ['Forward', 'Reverse', 'Selection', 'Random']),
    unit: pick('Unit', ['Seconds', 'Frames', 'Overlap']),
    frames: num('Frames', 5, 0, 300),
    seed,
  },
  'Reverse order': { order: pick('Order', ['Descending', 'Ascending', 'Reverse timing']) },
  Randomise: { amount, seed },
  Rotation: { angle: num('Angle', 45, -360, 360, 1, '°') },
  Flip: { axis: pick('Axis', ['Horizontal', 'Vertical']) },
  'Null controller': { ...position, parent: pick('Parent layers', ['Yes', 'No']) },
  Precompose: { name: str('Name', 'Group 01') },
  'Freeze frame': { frame: num('Frame', 12, 0, 90) },
  Trim: {
    edge: pick('Trim', ['Range', 'In to playhead', 'Out to playhead']),
    start: num('In', 0.5, 0, 2, 0.1, 's'),
    duration,
  },
  Loop: { count: num('Repeats', 2, 1, 10) },
  'Motion blur': { amount },
  'Match transform': {
    ...position,
    mode: pick('Operation', [
      'Position %',
      'Copy',
      'Paste',
      'Match position',
      'Match scale',
      'Match rotation',
      'Reset selected',
    ]),
  },
  'Keyframe utilities': { mode: pick('Interpolation', ['Hold', 'Linear', 'Smooth']) },
}
for (const [name, fields] of Object.entries(quick)) register('Motion', [name], fields, true)
register('Reels', reels, {
  move: num('Camera', 16, 0, 100, 1, '%'),
  transition: num('Transition', 0.35, 0, 3, 0.05, 's'),
  gap: num('Gap / overlap', -0.25, -3, 3, 0.05, 's'),
  spacing: num('Spacing', 6, 0, 40, 1, 'px'),
  variation: num('Variation', 40),
  seed,
  bg,
  color,
  font,
  radius: num('Radius', 3, 0, 30, 1, 'px'),
  ease: timing.ease,
  direction,
  caption: str('Caption', 'Kolkata  /  2026'),
})
register('Figma', figma, {
  name: str('Name', 'Kyzenn'),
  content: str('Content', 'Design room'),
  color,
  font,
  ...position,
  scale: num('Scale', 100, 20, 200, 1, '%'),
  direction,
  ...timing,
  overshoot: num('Overshoot', 10),
  size: num('Font size', 30, 8, 128),
  stroke: num('Stroke', 3, 1, 24),
  radius: num('Radius', 10, 0, 100),
  path: pick('Cursor path', ['Arc', 'Line', 'Step']),
  enter: pick('Entrance', ['Fade', 'Slide', 'None']),
  exit: pick('Exit', ['None', 'Fade', 'Slide']),
  bg,
})
register('Typography', types, {
  ...position,
  script: str('Script', sample),
  split: pick('Split by', ['Paragraph', 'Line', 'Word', 'Character']),
  ...timing,
  duration: { ...duration, value: 2 },
  font,
  weight: pick('Weight', ['400', '500', '600', '700', '800'], '700'),
  size: num('Size', 32, 8, 100, 1, 'px'),
  animator:pick('Word animation',['Preset','Word punch','Blur settle','Karaoke']),
  wordStep:num('Word stagger',3,1,24,1,'frames'),
  safeMargin:num('Safe margin',0,0,40,1,'%'),
  strokeWidth:num('Stroke width',0,0,12,.5,'px'),
  strokeColor:str('Stroke color','#151515'),
  tracking: num('Tracking', 0, -4, 20, 0.5, 'px'),
  leading: num('Leading', 1.1, 0.7, 3, 0.1),
  align: pick('Align', ['left', 'center', 'right'], 'center'),
  hierarchy: pick('Hierarchy', ['Uniform', 'First line', 'Last line']),
  ink: str('Text', '#f4f3ed'),
  color,
  bg,
  manual: str('Cue lengths', ''),
})
export const speaker = [
  'Select portrait',
  'Configure framing',
  'Add subject matte',
  'Add outline',
  'Insert speaker name',
  'Insert designation',
  'Entrance animation',
  'Exit animation',
]
speaker.forEach((s, i) =>
  register(
    'Speaker',
    [s],
    [
      { source: str('File', 'portrait.jpg') },
      position,
      { source: str('Matte', 'matte.png') },
      { color, width: num('Width', 2, 1, 20) },
      { text: str('Name', 'Ananya') },
      { text: str('Role', 'Designer') },
      timing,
      timing,
    ][i] as Fields,
    true,
  ),
)
register('Shape', ['Rectangle'], {
  ...position,
  color,
  ...timing,
  width: num('Width', 40, 1, 100),
  height: num('Height', 25, 1, 100),
})
export const byId = (id: string) => commands.find((c) => c.id === id)!
export const named = (name: string) => commands.find((c) => c.name === name)!
export const action = (c: CommandDefinition): Action => ({ id: c.id, params: { ...c.defaults } })
export const recipe = (name: string, actions: Action[]): PresetRecipe => ({
  version: 1,
  name,
  actions,
  tags: [],
  folder: '',
})
export function validate(c: CommandDefinition, p: Params) {
  const errors: string[] = []
  if (
    !p ||
    typeof p !== 'object' ||
    Array.isArray(p) ||
    Object.keys(p).length !== Object.keys(c.fields).length
  )
    return ['Invalid parameters']
  for (const [key, f] of Object.entries(c.fields)) {
    const x = p[key]
    if (
      typeof f.value === 'number'
        ? typeof x !== 'number' ||
          !Number.isFinite(x) ||
          x < f.min! ||
          x > f.max! ||
          (f.step === 1 && !Number.isInteger(x))
        : typeof x !== 'string' ||
          /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x) ||
          x.length > (key === 'script' || key === 'manual' ? 10000 : 160) ||
          (f.options && !f.options.includes(x)) ||
          (f.value.startsWith('#') && !/^#[0-9a-f]{6}$/i.test(x))
    )
      errors.push('Invalid ' + f.label)
  }
  if (
    c.category === 'Typography' &&
    (!String(p.script).trim() || (p.manual && !validCues(String(p.manual))))
  )
    errors.push('Enter text and positive cue lengths in seconds')
  if (c.name === 'Precompose' && (!String(p.name).trim() || /[\\/:\r\n]/.test(String(p.name))))
    errors.push('Choose a valid composition name')
  if (
    c.category === 'Speaker' &&
    'source' in p &&
    (!String(p.source).trim() || /[\\/:\r\n]/.test(String(p.source)))
  )
    errors.push('Use a filename without a path')
  return errors
}
export const validCues = (s: string) => s.split(',').every((n) => Number(n) >= 0.1 && Number(n) <= 120)
export function availability(c: CommandDefinition, h: HostAdapter) {
  return !h.capabilities.preview
    ? (h.reason?.(c) ?? 'Host unavailable')
    : !c.hosts.includes(h.capabilities.host)
      ? 'After Effects only'
      : c.required && !h.context.selection[c.required]
        ? c.availability
        : ''
}
export function plan(actions: Action[], host: HostAdapter): OperationPlan {
  const errors: string[] = []
  if (!Array.isArray(actions) || !actions.length || actions.length > 64) errors.push('Choose 1–64 actions')
  else
    for (const a of actions) {
      const c = byId(a?.id)
      if (!c || Object.keys(a).length !== 2) {
        errors.push('Unknown or nested action')
        continue
      }
      const message = availability(c, host)
      if (message) errors.push(message)
      errors.push(...validate(c, a.params))
    }
  return {
    actions,
    estimate: actions?.length || 0,
    validation: { valid: !errors.length, errors: [...new Set(errors)] },
  }
}
export function parsePreset(raw: string): PresetRecipe {
  if (raw.length > 200000) throw Error('Preset too large')
  const p = JSON.parse(raw)
  // Only supply fields introduced since the original v1 schema.
  if (p?.version === 1 && Array.isArray(p.actions) && p.actions.length <= 64)
    for (const a of p.actions) {
      const c = byId(a?.id)
      if (!c || !a.params || typeof a.params !== 'object') continue
      const added =
        c.category === 'Typography'
          ? 'x y animator wordStep strokeWidth strokeColor safeMargin'
          : c.category === 'Figma'
            ? 'size stroke radius'
            : (
                {
                  'Curve editor':'side',
                  Align: 'bounds',
                  Trim: 'edge',
                  'Layer stagger': 'order unit frames seed',
                  'Null controller': 'parent',
                  'Match transform': 'mode',
                } as Record<string, string>
              )[c.name]
      if (added) for (const k of added.split(' ')) if (!(k in a.params)) a.params[k] = c.defaults[k]
    }
  const short = (v: unknown) => typeof v === 'string' && v.length <= 160 && !/[\x00-\x1f\x7f]/.test(v)
  if (
    !p ||
    p.version !== 1 ||
    Object.keys(p).length !== 5 ||
    !short(p.name) ||
    !p.name.trim() ||
    !short(p.folder) ||
    !Array.isArray(p.tags) ||
    p.tags.length > 20 ||
    !p.tags.every(short) ||
    !Array.isArray(p.actions) ||
    !p.actions.length ||
    p.actions.length > 64 ||
    !p.actions.every(
      (a: Action) =>
        a && Object.keys(a).length === 2 && byId(a.id) && !validate(byId(a.id), a.params).length,
    )
  )
    throw Error('Invalid v1 recipe or parameters')
  return p
}
export function fuzzy(text: string, q: string) {
  let i = 0
  for (const ch of text.toLowerCase()) if (ch === q.toLowerCase()[i]) i++
  return i === q.length
}
