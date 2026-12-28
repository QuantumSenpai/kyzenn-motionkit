import { impacts, grades, pluginId, studio } from './studio.ts'
import type { PresetRecipe } from './contracts.ts'

export type PresetKind = 'transition' | 'effect' | 'text' | 'one-framer' | 'audio' | 'shape' | 'graph'

export interface TextSpecimen {
  kicker?: string
  lines: string[]
  sub?: string
  variant: 'bold' | 'condensed' | 'cinematic' | 'kinetic' | 'box' | 'accent-bar' | 'amv' | 'subtitle' | 'outline'
  accent?: string
}

export interface CatalogItem {
  id: string
  name: string
  kind: PresetKind
  source: 'studio' | 'shape' | 'command' | 'beat' | 'saved'
  studioName?: string
  shapeKind?: string
  commandName?: string
  beatOp?: 'detect' | 'previous' | 'next' | 'clear'
  savedRecipe?: PresetRecipe
  provider?: 'S' | 'DG' | 'BCC'
  pluginMatch?: string
  defaultFrames: number
  textSpecimen?: TextSpecimen
  keywords: string
}

export interface FolderNode {
  id: string
  label: string
  icon: 'star' | 'recent' | 'folder' | 'transitions' | 'effects' | 'text' | 'flash' | 'audio' | 'shapes' | 'presets'
  items?: string[]
  children?: FolderNode[]
}

const textSpecimens: Record<string, TextSpecimen> = {
  'Smooth Fade Up': { lines:['DAWN','BREAKS'],variant:'cinematic' },
  'Smooth Fade Down': { lines:['NIGHT','FALLS'],variant:'accent-bar',accent:'#4285f4' },
  'Character Drift': { lines:['DRIFTING','AWAY'],variant:'bold' },
  'Blur Reveal': { lines:['INTO','FOCUS'],variant:'outline' },
  'Tracking Reveal': { lines:['WIDE','OPEN'],variant:'cinematic' },
  'Gentle Word Rise': { lines:['ONE','MORE','DAY'],variant:'accent-bar' },
  'Impact Typography': { lines:['BREAK','THROUGH'],variant:'condensed' },
  'Velocity Text': { lines:['FULL','SPEED'],variant:'accent-bar',accent:'#4285f4' },
  'Glitch Reveal': { lines:['SIGNAL','LOST'],variant:'amv' },
  'RGB Text Impact': { lines:['AFTER','IMAGE'],variant:'amv' },
  'Stretch Reveal': { lines:['STRETCH'],variant:'condensed' },
  'Cinematic Blur': { lines:['LAST','LIGHT'],variant:'cinematic' },
  'Beat-Synced Words': { lines:['HIT','THE','BEAT'],variant:'accent-bar' },
  'Smooth Character Reveal': { kicker: 'THE', lines: ['SMOOTH', 'REVEAL'], variant: 'cinematic' },
  'Blur and Tracking Reveal': { lines: ['CINEMATIC', 'FOCUS'], variant: 'cinematic' },
  'Word-by-Word Pop': { lines: ['EACH', 'WORD', 'POPS'], variant: 'accent-bar', accent: '#f5a623' },
  'Smooth Scale Entrance': { lines: ['CLEAN', 'MOTION'], sub: 'Simplicity', variant: 'bold' },
  'Elastic Character Bounce': { lines: ['ELASTIC', 'BOUNCE'], sub: 'SPRING EASE', variant: 'kinetic', accent: '#f5a623' },
  'Directional Word Slide': { lines: ['FAST', 'DIRECTIONAL', 'SLIDE'], variant: 'accent-bar', accent: '#4285f4' },
  'Fast Kinetic Reveal': { lines: ['KINETIC'], sub: 'TYPOGRAPHY PACK', variant: 'condensed', accent: '#f5a623' },
  'Character Rotation': { lines: ['ROTATE', 'IN PLACE'], variant: 'kinetic' },
  'Glitch Typography': { lines: ['SIGNAL', 'GLITCH'], sub: 'AMV IMPACT', variant: 'amv', accent: '#ff5252' },
  'Distorted Text': { lines: ['WARPED', 'IMPACT'], variant: 'amv', accent: '#f5a623' },
  'Shake Typography': { lines: ['HARD', 'SHAKE'], variant: 'amv', accent: '#e5e5e5' },
  'Progressive Blur': { kicker: 'FRAME BY FRAME', lines: ['SOFT FOCUS'], variant: 'cinematic' },
  'Spaced Letter Reveal': { lines: ['MASTER OF THE', 'TIMELINE'], variant: 'cinematic' },
  'Vertical Mask Reveal': { lines: ['MASKED', 'HEADLINE'], variant: 'outline', accent: '#f5a623' },
  'Text Stretch': { lines: ['STRETCH'], sub: 'WIDE IMPACT', variant: 'condensed' },
  'Text Squeeze': { lines: ['SQUEEZE'], sub: 'SNAP IN', variant: 'condensed', accent: '#4285f4' },
  'Flash Typography': { lines: ['FLASH', 'STRIKE'], variant: 'amv', accent: '#ffffff' },
  'Beat-Synced Word Reveal': { lines: ['LOCKED TO', 'THE BEAT', 'ON FRAME'], variant: 'box' },
  'Smooth Tracking Exit': { lines: ['CLEAN EXIT', 'SUBTITLE'], variant: 'subtitle' },
  'Cinematic Fade': { kicker: 'DIRECTED BY', lines: ['MOTIONKIT'], variant: 'cinematic' },
  'Subtitle Styling': { lines: ['Caption synced cleanly', 'with readable rhythm'], variant: 'subtitle' },
}

const byId = new Map<string, CatalogItem>()

function registerItem(item: CatalogItem) {
  byId.set(item.id, item)
}

// Register all native MotionKit studio recipes
for (const [name, r] of Object.entries(studio)) {
  const isText = r.group.endsWith('Typography') || r.group === 'Subtitle Animation'
  const isHit = r.group === 'One Framers'
  const isAudio = r.group === 'Audio'
  const isPlugin = r.group === 'Plugins'
  const kind: PresetKind = isText
    ? 'text'
    : isHit
      ? 'one-framer'
      : isAudio
        ? 'audio'
        : isPlugin || r.group==='Color Correction'
          ? 'effect'
          : 'transition'
  const provider: 'S' | 'DG' | 'BCC' | undefined = isPlugin ? (name === 'Deep Glow' ? 'DG' : name.startsWith('BCC+') ? 'BCC' : 'S') : undefined
  const pluginMatch = isPlugin ? pluginId(name) : r.plugins?.[0]
  registerItem({
    id: name,
    name,
    kind,
    source: 'studio',
    studioName: name,
    provider,
    pluginMatch,
    defaultFrames: r.frames,
    textSpecimen: isText ? textSpecimens[name] ?? { lines: name.toUpperCase().split(' '), variant: 'bold' } : undefined,
    keywords: (name + ' ' + r.group + ' ' + r.ease + (provider === 'S' ? ' sapphire' : provider === 'DG' ? ' deep glow' : '')).toLowerCase(),
  })
}

// Register Subtitle Styling command under Text -> Captions
registerItem({
  id: 'cmd:Subtitle Styling',
  name: 'Subtitle Styling',
  kind: 'text',
  source: 'command',
  commandName: 'Subtitle Styling',
  defaultFrames: 18,
  textSpecimen: textSpecimens['Subtitle Styling'],
  keywords: 'subtitle styling captions text lower third',
})

// Register Beat Marker actions under Audio -> Beat Markers
const beatItems: Array<[string, string, 'detect' | 'previous' | 'next' | 'clear']> = [
  ['beat:detect', 'Detect Beats', 'detect'],
  ['beat:previous', 'Previous Beat', 'previous'],
  ['beat:next', 'Next Beat', 'next'],
  ['beat:clear', 'Clear Beat Markers', 'clear'],
]
for (const [id, name, beatOp] of beatItems) {
  registerItem({
    id,
    name,
    kind: 'audio',
    source: 'beat',
    beatOp,
    defaultFrames: 1,
    keywords: (name + ' audio beat markers rhythm tempo').toLowerCase(),
  })
}

// Register Motion Graphics (Shapes) — Trim Paths native AE shapes + verified core commands
const shapeDefs: Array<{ id: string; name: string; shapeKind?: string; commandName?: string; kw: string }> = [
  { id: 'shape:Ring Pulse', name: 'Ring Pulse', shapeKind: 'circle', kw: 'circle ring pulse trim path stroke' },
  { id: 'shape:Orbit Ring', name: 'Orbit Ring', shapeKind: 'ring', kw: 'circle orbit ring spin stroke' },
  { id: 'shape:Radial Burst', name: 'Radial Burst', shapeKind: 'burst', kw: 'circle radial burst accent lines' },
  { id: 'shape:Pointer Arrow', name: 'Pointer Arrow', shapeKind: 'arrow', kw: 'arrow pointer trim path line' },
  { id: 'shape:Swipe Arrow', name: 'Swipe Arrow', shapeKind: 'swipe', kw: 'arrow swipe directional motion' },
  { id: 'shape:Curved Arrow', name: 'Curved Arrow', shapeKind: 'curved', kw: 'arrow curved callout path' },
  { id: 'shape:Trim Underline', name: 'Trim Underline', shapeKind: 'line', kw: 'line underline trim stroke' },
  { id: 'shape:Speed Slash', name: 'Speed Slash', shapeKind: 'slash', kw: 'line diagonal slash accent amv' },
  { id: 'shape:Corner Bracket', name: 'Corner Bracket', shapeKind: 'bracket', kw: 'line corner bracket frame hud' },
  { id: 'shape:Rectangle', name: 'Rectangle', commandName: 'Rectangle', shapeKind: 'rect', kw: 'shape rectangle box matte' },
  { id: 'shape:Pop Frame', name: 'Pop Frame', shapeKind: 'frame', kw: 'shape frame border trim rect' },
  { id: 'shape:Diamond Accent', name: 'Diamond Accent', shapeKind: 'diamond', kw: 'shape diamond geometric rotate' },
  { id: 'shape:Marker Sweep', name: 'Marker Sweep', commandName: 'Animated highlight', shapeKind: 'highlight', kw: 'highlight marker sweep text' },
  { id: 'shape:Focus Box', name: 'Focus Box', shapeKind: 'highlight', kw: 'highlight focus box outline' },
  { id: 'shape:Callout Box', name: 'Callout Box', shapeKind: 'callout', kw: 'callout box label pointer' },
  { id: 'shape:Comment Bubble', name: 'Comment Bubble', commandName: 'Animated comment bubbles', shapeKind: 'callout', kw: 'callout comment bubble' },
  { id: 'shape:Lower Third', name: 'Lower Third', commandName: 'Speaker Lower Third', shapeKind: 'callout', kw: 'callout lower third title' },
]

for (const [shapeKind,name] of Object.entries({
  eclipse:'Eclipse',scope:'Focus Reticle',ascent:'Ascent',returnArrow:'Return Arrow',streak:'Jet Trail',pulse:'Pulse Line'
})) shapeDefs.push({id:'shape:'+name,name,shapeKind,kw:'stroke trim path '+shapeKind})
for (const s of shapeDefs) {
  registerItem({
    id: s.id,
    name: s.name,
    kind: 'shape',
    source: s.commandName ? 'command' : 'shape',
    commandName: s.commandName,
    shapeKind: s.shapeKind,
    defaultFrames: 16,
    keywords: (s.name + ' motion graphics ' + s.kw).toLowerCase(),
  })
}

// Saved settings and favorites still resolve older IDs through getCatalogItem.
export const folderTree: FolderNode[] = [
  { id:'favorites', label:'Favorites', icon:'star' },
  { id:'recent', label:'Recently Used', icon:'recent' },
  { id:'transitions', label:'Motion', icon:'transitions', children:[
    { id:'transitions/zoom', label:'Zoom', icon:'folder', items:['Smooth Zoom In','Smooth Zoom Out','Velocity Zoom In','Cinematic Push'] },
    { id:'transitions/cuts', label:'Cuts', icon:'folder', items:['Cut Pulse','Smooth Pan','Whip Pan','Directional Whip','Cinematic Dissolve'] },
    { id:'transitions/shake', label:'Shake', icon:'folder', items:['Smooth Handheld','Soft Impact','Micro Shake'] },
  ]},
  { id:'effects', label:'Effects', icon:'effects', items:['Directional Blur','Radial Blur Transition','Glow Burst','Exposure Burst'] },
  { id:'text', label:'Text', icon:'text', items:['Smooth Character Reveal','Smooth Fade Up','Word-by-Word Pop','Cinematic Blur','Cinematic Word Reveal','Beat Scale','Tracking Reveal','Velocity Text','Impact Typography','Character Drift','Beat-Synced Words','Minimal Subtitle','Mask Reveal','Stretch Reveal','RGB Text Impact','Glitch Reveal','Slow Tracking Expansion','Smooth Tracking Exit','cmd:Subtitle Styling'] },
  { id:'one-framers', label:'One Framers', icon:'flash', items:[...Object.keys(impacts),'Signal Tear Hit'] },
  { id:'color', label:'Color Correction', icon:'effects', items:Object.keys(grades) },
  { id:'plugins', label:'Plug-ins', icon:'effects', items:['S_Shake','S_BlurMoCurves','S_Glow','S_DistortRGB','S_WarpChroma','Deep Glow','BCC+ Glow'] },
  { id:'audio', label:'Audio', icon:'audio', children:[
    { id:'audio/beats', label:'Beat Markers', icon:'folder', items:beatItems.map(([id])=>id) },
    { id:'audio/fades', label:'Fades', icon:'folder', items:['Smooth Fade In','Smooth Fade Out'] },
  ]},
  { id:'motion-graphics', label:'Motion Graphics', icon:'shapes', items:[
    'shape:Eclipse','shape:Focus Reticle','shape:Pointer Arrow','shape:Curved Arrow','shape:Jet Trail','shape:Pulse Line',
  ]},
  { id:'my-presets', label:'My Presets', icon:'presets' },
]

export function getCatalogItem(id: string): CatalogItem | undefined {
  return byId.get(id)
}

export function allCatalogItems(): CatalogItem[] {
  return folderTree.flatMap(node => collectIds(node).map(id => byId.get(id)!))
}

function collectIds(node: FolderNode): string[] {
  const out = new Set<string>()
  if (node.items) for (const id of node.items) out.add(id)
  if (node.children) for (const c of node.children) for (const id of collectIds(c)) out.add(id)
  return Array.from(out)
}

export function findFolder(id: string, nodes: FolderNode[] = folderTree): FolderNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n
    if (n.children) {
      const hit = findFolder(id, n.children)
      if (hit) return hit
    }
  }
  return undefined
}

export function folderItems(
  folderId: string,
  favs: string[],
  recents: string[],
  saved: PresetRecipe[],
  query: string,
  favOnly: boolean,
): CatalogItem[] {
  const savedItems: CatalogItem[] = saved.map((p) => {
    const isCurve = p.actions.length === 1 && p.actions[0].id === 'curve.curve-editor'
    return {
      id: 'saved:' + p.name,
      name: p.name,
      kind: isCurve ? 'graph' : 'effect',
      source: 'saved',
      savedRecipe: p,
      defaultFrames: 12,
      keywords: (p.name + ' ' + p.tags.join(' ') + ' my presets saved').toLowerCase(),
    }
  })

  const q = query.trim().toLowerCase()
  let list: CatalogItem[]

  if (q) {
    // Global fast search across all items + saved presets
    list = [...allCatalogItems(), ...savedItems]
  } else if (folderId === 'favorites') {
    list = favs
      .map((id) => byId.get(id) || savedItems.find((s) => s.id === id))
      .filter((x): x is CatalogItem => !!x)
  } else if (folderId === 'recent') {
    list = recents
      .map((id) => byId.get(id) || savedItems.find((s) => s.id === id))
      .filter((x): x is CatalogItem => !!x)
  } else if (folderId === 'my-presets') {
    list = savedItems
  } else {
    const node = findFolder(folderId)
    const ids = node ? collectIds(node) : []
    list = ids.map((id) => byId.get(id)).filter((x): x is CatalogItem => !!x)
  }

  if (favOnly && folderId !== 'favorites') {
    const set = new Set(favs)
    list = list.filter((i) => set.has(i.id))
  }
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean)
    list = list.filter((item) => terms.every((t) => item.keywords.includes(t) || item.name.toLowerCase().includes(t)))
  }
  return list
}
