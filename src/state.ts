import { AfterEffects, detect, type CEP } from './bridge.ts'
import { splitText } from './math.ts'
import { action, plan, byId, commands, named, parsePreset, recipe, speaker } from './core.ts'
import type { Action, Host, Params, PresetRecipe, MediaJob } from './contracts.ts'
import { eventAssets, mock, photo } from './mock.ts'
export const tabs = ['Home', 'Motion', 'Reels', 'Typography', 'Media', 'Library', 'Doctor', 'Settings']
export const profiles = [
  'Event Aftermovies',
  'Motion Graphics',
  'Photography',
  'Social Reels',
  'Typography',
  'Media Preparation',
]
export const favorites = [
  'Curve editor',
  'Anchor point',
  'Layer stagger',
  'Randomise',
  'Fit and fill',
  'Motion blur',
]
export const stock = commands
  .filter((c) => ['Reels', 'Typography', 'Figma', 'Curve'].includes(c.category))
  .map((c) => ({ ...recipe(c.name, [action(c)]), tags: [c.category] }))
export const intro = recipe(
  'Create Speaker Introduction',
  speaker.map((n) => action(named(n))),
)
export const initial = () => ({
  host: 'AE' as Host,
  profile: profiles[0],
  performance: 'Balanced',
  reduce: false,
  workspaces: profiles.map((name, i) => ({
    name,
    groups: [
      {
        name: 'Quick actions',
        items: [
          favorites,
          ['Curve editor', 'Multiplayer cursor', 'Keyframe utilities'],
          ['Photo Mosaic', 'Photo Stack', 'Contact Sheet'],
          ['Filmstrip', 'Word Reveal', 'Polaroid'],
          ['Typewriter', 'Subtitle Styling', 'Editorial Title'],
          ['Fit and fill', 'Freeze frame', 'Trim'],
        ][i],
      },
    ],
  })),
  pins: ['Editorial Photography', 'Figma Playground', 'Filmstrip', 'Typewriter'],
  recent: [] as string[],
  recentPresets: [] as string[],
  folders: [] as string[],
  saved: [] as PresetRecipe[],
  keys: {} as Record<string, string>,
  brand: {
    color: '#c6f64a',
    bg: '#191919',
    font: 'System',
    radius: 4,
    spacing: 6,
    duration: 1,
    ease: 'Smooth',
  } as Params,
})
const key = 'motionkit.v1'
export let readOnly = false
function read() {
  const d = initial()
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const p = JSON.parse(raw)
      if (profiles.includes(p.profile) && p.workspaces.length === 6 && Array.isArray(p.saved))
        return {
          ...d,
          ...p,
          saved: p.saved.map((x: unknown) => parsePreset(JSON.stringify(x))),
        } as typeof d
      readOnly = true
    }
  } catch {
    readOnly = true
    return d
  }
  return d
}
export const prefs = read()
export const group = () => prefs.workspaces[profiles.indexOf(prefs.profile)].groups
declare const __CEP_BUILD__: boolean
const cep = (window as Window & { __adobe_cep__?: CEP }).__adobe_cep__
export const native =
  detect(cep, typeof __CEP_BUILD__ !== 'undefined' && __CEP_BUILD__) === 'Preview'
    ? null
    : new AfterEffects(cep, () => draw())
export const host = () => native ?? mock(prefs.host)
export const assets = native ? [] : eventAssets()
export const state = {
  tab: 'Home',
  message: '',
  modal: '',
  edit: false,
  search: '',
  filter: 'All',
  cursor: 0,
  motion: 'Curve editor',
  reel: 'Editorial Photography',
  type: 'Typewriter',
  fig: 'Multiplayer cursor',
  studio: 'Motion',
  settings: {} as Record<string, Params>,
  last: 'Curve editor',
  saveName: '',
  tags: '',
  folder: '',
  saveActions: [] as Action[],
  workflow: native ? recipe('Untitled', []) : structuredClone(intro),
  jobs: [] as MediaJob[],
  media: 'Download',
  queueId: 0,
  assets: assets.slice(0, 6).map((a) => ({ ...a })),
  chosen: [0],
  ratio: '9:16',
  w: 1080,
  h: 1350,
  before: false,
  safe: false,
  margins: { Top: 10, Right: 10, Bottom: 10, Left: 10 },
  quality: 'Balanced',
  outputQuality: 'Balanced',
  speed: 1,
  loop: false,
  matte: '',
  portrait: '',
  busy: false,
  offset: 0,
  library: { q: '', category: 'All', view: 'Grid', scope: 'All', folder: '', limit: 30 },
  doctor: { severity: 'All', category: 'All' },
  scroll: {} as Record<string, number>,
  planCount: 6,
  target: 12,
  sections: [] as number[],
}
export let draw = () => {}
export function bind(fn: () => void) {
  draw = fn
}
export function update(message = '') {
  state.message = message
  try {
    if (readOnly) state.message = 'Stored presets unreadable · originals retained, changes in memory only'
    else localStorage.setItem(key, JSON.stringify(prefs))
  } catch {
    state.message = 'Local storage unavailable · changes in memory only'
  }
  draw()
}
export const params = (name: string) => (state.settings[name] ??= { ...named(name).defaults })
export const current = (name: string): Action => ({ id: named(name).id, params: { ...params(name) } })
export function move<T>(a: T[], i: number, d: number) {
  if (i + d >= 0 && i + d < a.length) a.splice(i + d, 0, ...a.splice(i, 1))
  draw()
}
export function toggle(a: string[], v: string) {
  a.includes(v) ? a.splice(a.indexOf(v), 1) : a.push(v)
  update()
}
export function recent(a: string[], v: string) {
  a.splice(0, a.length, v, ...a.filter((x) => x !== v).slice(0, 9))
}
export function go(tab: string) {
  const main = document.querySelector('main')
  if (main && tab !== state.tab) state.scroll[state.tab] = main.scrollTop
  Object.assign(state, { tab, modal: '', message: '' })
  draw()
}
export function open(name: string) {
  const c = named(name)
  recent(prefs.recent, name)
  state.last = name
  const type = c.category
  if (type === 'Typography' && name !== state.type && state.settings[state.type] && !state.settings[name])
    state.settings[name] = { ...params(state.type) }
  if (type === 'Speaker' || type === 'Shape') {
    if (state.workflow.actions.length < 64) state.workflow.actions.push(current(name))
    state.modal = 'Workflow'
  } else if (type === 'Typography') {
    state.type = name
    go(type)
  } else if (type === 'Reels') {
    state.reel = name
    state.sections = []
    go(type)
  } else {
    state.studio = type === 'Figma' ? 'Figma' : 'Motion'
    if (type === 'Figma') state.fig = name
    else state.motion = name
    go('Motion')
  }
  update()
}
export function saveAs(name: string, actions = [current(name)]) {
  Object.assign(state, {
    saveName: name + ' copy',
    saveActions: structuredClone(actions),
    modal: 'Save preset',
    folder: '',
    tags: '',
  })
  draw()
}
export function load(p: PresetRecipe) {
  recent(prefs.recentPresets, p.name)
  if (p.actions.length > 1 || ['Shape', 'Speaker'].includes(byId(p.actions[0].id).category)) {
    state.workflow = structuredClone(p)
    state.modal = 'Workflow'
  } else {
    const a = p.actions[0],
      name = byId(a.id).name
    state.settings[name] = { ...a.params }
    open(name)
  }
  update()
}

export async function refresh() {
  if (!native || native.busy) return
  state.message = ''
  await native.run()
  const photos = native.context.photos || []
  const old = state.assets
  state.assets = photos.map(
    (a, i) =>
      old.find((o) => o.id === a.id && o.name === a.name) ?? {
        id: a.id,
        name: a.name,
        src: photo(i),
        video: false,
        duration: 2,
        x: 50,
        y: 50,
        crop: 'Cover',
        ratio: a.width / a.height,
      },
  )
  state.chosen = state.assets.slice(0, 1).map((a) => a.id)
  draw()
}
export function execute(actions: Action[]) {
  if (!native) return update(host().review(plan(actions, host())).message)
  state.message = ''
  const [width, height] =
    state.ratio === 'Custom'
      ? [state.w, state.h]
      : state.ratio === '16:9'
        ? [1920, 1080]
        : state.ratio === '9:16'
          ? [1080, 1920]
          : [1080, state.ratio === '4:5' ? 1350 : 1080]
  void native.run(actions, (a) => {
    const c = byId(a.id),
      p = a.params
    const units =
      c.category === 'Typography'
        ? splitText(String(p.script), String(p.split))
            .filter((s) => s.trim())
            .map((s) =>
              c.name === 'Word Reveal' ? s.match(/\s*\S+\s*/gu) || [] : splitText(s, 'Character'),
            )
        : []
    const photos =
      c.category === 'Reels'
        ? state.assets.map((v) => [v.id, v.duration, v.x, v.y, Number(v.crop === 'Contain')])
        : []
    if (c.category === 'Reels' && !photos.length) throw Error('Choose stills and refresh')
    return { width, height, quality: state.outputQuality, photos, units }
  })
}
