import { placement, legacyOptions, validOptions, type Options } from './studio.ts'
import { AfterEffects, detect, type CEP } from './bridge.ts'
import { splitText } from './math.ts'
import { action, plan, byId, commands, named, parsePreset, recipe, speaker, validate } from './core.ts'
import type { Action, Host, Params, PresetRecipe, MediaJob } from './contracts.ts'
import { eventAssets, mock, photo } from './mock.ts'
export const tabs = ['Main', 'Curves', 'Effects', 'Text', 'Color', 'Library', 'Settings']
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
  welcome:true, graphOnly:false, pinGraph:false, theme:'Adobe Charcoal', accent:'#4285f4', background:'#1d1d1d', surface:'#232323',
  contrast:false, compact:false, previews:true, speed:1, placement:'Playhead Start',
  thumbSize:144, sidebarWidth:204,
  openFolders:['transitions','effects','text','one-framers','audio','motion-graphics'] as string[],
  favPresets:['Smooth Zoom In','Whip Pan','Soft Impact','Smooth Character Reveal','Glitch'] as string[],
  recentStudio:[] as string[],
  studioOptions:{} as Record<string,Options>,
  defaultDuration:0, durationOverride:true, defaultStrength:100,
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
  palette:'Ink' as 'Ink'|'Mango'|'Ice',
  assetPins:[] as {host:'AE';kind:'effect'|'ffx';id:string;name:string;version:string}[],
  customTreatments: [] as {name:string;recipe:string;saved:string}[],
  lastTreatment: '',
  recipeValues:{} as Record<string,string>,
  recentTreatments:[] as string[],
  effectPins: {} as Record<string,string>,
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
      if(raw.length>4_000_000)throw Error('Preference data too large')
      const p = JSON.parse(raw)
      const known=(v:unknown)=>typeof v==='string'&&commands.some(c=>c.name===v)
      const names=(v:unknown)=>Array.isArray(v)&&v.every(n=>typeof n==='string'&&n.length<=256)
      if(!p||!Array.isArray(p.workspaces)||!p.workspaces.every((w:{groups: {name:string;items:string[]}[]})=>
        w&&Array.isArray(w.groups)&&w.groups.length>0&&w.groups.every(g=>g&&typeof g.name==='string'&&Array.isArray(g.items)&&g.items.every(known))))throw Error('Invalid groups')
      for(const k of ['pins','folders','recentPresets','recent','recentTreatments','openFolders','favPresets','recentStudio'])if(p[k]!==undefined&&!names(p[k]))throw Error('Invalid names')
      if(p.thumbSize===168)delete p.thumbSize
      if(p.thumbSize!==undefined&&(!Number.isFinite(p.thumbSize)||p.thumbSize<100||p.thumbSize>320))delete p.thumbSize
      if(p.sidebarWidth!==undefined&&(!Number.isFinite(p.sidebarWidth)||p.sidebarWidth<120||p.sidebarWidth>360))delete p.sidebarWidth
      if(p.studioOptions && (typeof p.studioOptions!=='object' || Array.isArray(p.studioOptions) || Object.keys(p.studioOptions).some(k=>!validOptions(k.replace(/\/out$/, ''),p.studioOptions[k]) && !legacyOptions(k.replace(/\/out$/, ''),p.studioOptions[k]))))throw Error('Invalid studio preset')
      if(!p.studioOptions)p.studioOptions={}
      if((!p.durationOverride && p.defaultDuration===12) || !Number.isInteger(p.defaultDuration) || p.defaultDuration<0 || p.defaultDuration>600)delete p.defaultDuration
      if(p.defaultStrength!==undefined&&(!Number.isFinite(p.defaultStrength)||p.defaultStrength<10||p.defaultStrength>200))delete p.defaultStrength
      if(p.keys!==undefined&&(!p.keys||typeof p.keys!=='object'||Object.entries(p.keys).some(([k,v])=>!known(k)||typeof v!=='string'||!/^\d?$/.test(v))))throw Error('Invalid shortcuts')
      if(p.assetPins!==undefined&&(!Array.isArray(p.assetPins)||p.assetPins.length>512||p.assetPins.some((a:typeof d.assetPins[number])=>!a||a.host!=='AE'||!['effect','ffx'].includes(a.kind)||![a.id,a.name,a.version].every(v=>typeof v==='string'&&v.length<=160))))throw Error('Invalid asset favorites')
      if(p.customTreatments!==undefined&&(!Array.isArray(p.customTreatments)||p.customTreatments.length>128||p.customTreatments.some((v:typeof d.customTreatments[number])=>!v||typeof v.name!=='string'||v.name.length>64||typeof v.recipe!=='string'||typeof v.saved!=='string'||v.saved.length>16384)))throw Error('Invalid custom treatments')
      if(p.lastTreatment!==undefined&&(typeof p.lastTreatment!=='string'||p.lastTreatment.length>16384))throw Error('Invalid recent treatment')
      if(p.recipeValues!==undefined&&(!p.recipeValues||typeof p.recipeValues!=='object'||Object.keys(p.recipeValues).length>96||Object.values(p.recipeValues).some(v=>typeof v!=='string'||v.length>16384)))throw Error('Invalid recipe settings')
      if(p.effectPins!==undefined&&(!p.effectPins||typeof p.effectPins!=='object'||Array.isArray(p.effectPins)||Object.values(p.effectPins).some(v=>typeof v!=='string'||v.length>16384)))throw Error('Invalid treatment favorites')
      if(!['AE','Pr'].includes(p.host)||!p.brand||typeof p.brand!=='object')throw Error('Invalid workspace')
      for(const k of ['accent','surface','background'])if(!/^#[0-9a-f]{6}$/i.test(p[k]))delete p[k]
      if(![.25,.5,1,1.5,2].includes(p.speed))delete p.speed
      if(typeof p.theme!=='string')delete p.theme
      if(!placement.includes(p.placement))delete p.placement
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
declare const __OWNER_BUILD__: boolean
export const ownerCandidate=typeof __OWNER_BUILD__!=='undefined' && __OWNER_BUILD__
declare const __CEP_BUILD__: boolean
const cep = (window as Window & { __adobe_cep__?: CEP }).__adobe_cep__
export const native =
  detect(cep, typeof __CEP_BUILD__ !== 'undefined' && __CEP_BUILD__) === 'Preview'
    ? null
    : new AfterEffects(cep, () => draw())
export const host = () => native ?? mock(prefs.host)
export const assets = native ? [] : eventAssets()
export const state = {
  tab: prefs.graphOnly ? 'Graph' : 'Browse', collection:'Smooth Zooms', activeRecipe:'Smooth Zoom In',editExit:false,
  folderId: 'transitions', browserSearch: '', favOnly: false, sidebarOpen: false, toolsOpen: !prefs.graphOnly && innerHeight >= 440, eachLayer: false,
  replaceMode: false,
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
  trim: 'Legacy',
  side:'Both',
  effect:'One frame',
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
  speed: prefs.speed,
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
try{
  const raw=sessionStorage.getItem('motionkit.curve.draft')
  if(raw&&raw.length<=2000){
    const draft=JSON.parse(raw)
    if(draft && !('side' in draft))draft.side='Both'
    if(!validate(named('Curve editor'),draft).length)state.settings['Curve editor']=draft
  }
}catch{/* Session storage can be disabled by the host. */}
export const params = (name: string) => (state.settings[name] ??= { ...named(name).defaults })
export const current = (name: string): Action => ({ id: named(name).id, params: { ...params(name), ...(name==='Curve editor'?{side:state.side}:{}) } })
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
  if (tab === 'Main') tab = 'Browse'
  if (tab === 'Design' || tab === 'Motion') {
    state.studio = tab === 'Design' ? 'Figma' : 'Motion'
    tab = 'Motion'
  }
  if (tab === 'Curves') {
    state.motion = 'Curve editor'
    state.studio = 'Motion'
    tab = 'Motion'
  } else if (tab === 'Text') tab = 'Typography'
  const main = document.querySelector('main')
  if (main && tab !== state.tab) state.scroll[state.tab] = main.scrollTop
  Object.assign(state, { tab, modal: '', message: '' })
  draw()
  if (native && !document.hidden && ['Browse', 'Edit', 'Graph', 'Motion', 'Studio', 'Typography', 'Effects'].includes(tab))
    void syncContext(false)
}
export function open(name: string) {
  const c = named(name)
  recent(prefs.recent, name)
  state.last = name
  state.trim='Legacy'
  state.side='Both'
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
    go(type === 'Figma' ? 'Design' : 'Motion')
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
    if(name==='Curve editor')state.side=String(a.params.side||'Both')
  }
  update()
}

function syncAssets() {
  if (!native) return
  const photos = native.context.photos || []
  if (photos.length === state.assets.length && photos.every((p,i) => p.id === state.assets[i].id && p.name === state.assets[i].name)) return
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
}

const recoveryStates = new Set(['Unsupported version', 'Host unavailable', 'Disconnected', 'Initialising'])

export async function syncContext(forAction = false): Promise<boolean> {
  if (!native) return false
  if (!forAction && (native.busy || recoveryStates.has(native.state))) return false
  if (forAction && ['Unsupported version', 'Host unavailable'].includes(native.state)) return false
  const ok = await native.sync(forAction ? 0 : 250)
  if (ok) syncAssets()
  draw()
  return ok
}

export async function refresh() {
  if (!native || native.busy) return
  state.message = ''
  await native.run()
  syncAssets()
  draw()
}
export async function execute(actions: Action[]) {
  if (!native) return update(host().review(plan(actions, host())).message)
  state.message = ''
  if (!(await syncContext(true))) return draw()
  const [width, height] =
    state.ratio === 'Custom'
      ? [state.w, state.h]
      : state.ratio === '16:9'
        ? [1920, 1080]
        : state.ratio === '9:16'
          ? [1080, 1920]
          : [1080, state.ratio === '4:5' ? 1350 : 1080]
  return native.run(actions, (a) => {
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
    return { width, height, quality: state.outputQuality, photos, units, placement:ownerCandidate?Math.max(0,placement.slice(0,5).indexOf(prefs.placement)):0 }
  })
}
