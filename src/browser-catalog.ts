import { pluginId, studio } from './studio.ts'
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
        : isPlugin
          ? 'effect'
          : 'transition'
  const provider: 'S' | 'DG' | 'BCC' | undefined = isPlugin ? (name === 'Deep Glow' ? 'DG' : name.startsWith('BCC+') ? 'BCC' : 'S') : undefined
  const pluginMatch = isPlugin ? pluginId(name) : undefined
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

const family = (group:string) => Object.keys(studio).filter(n=>studio[n].group===group)
const zooms = Object.keys(studio).filter((n) => studio[n].group === 'Smooth Zooms')
const amvs = Object.keys(studio).filter((n) => studio[n].group === 'AMV Transitions')
const sapphire = Object.keys(studio).filter((n) => studio[n].group === 'Plugins' && n.startsWith('S_'))

export const folderTree: FolderNode[] = [
  { id: 'favorites', label: 'Favorites', icon: 'star' },
  { id: 'recent', label: 'Recently Used', icon: 'recent' },
  {
    id: 'transitions',
    label: 'Transitions',
    icon: 'transitions',
    children: [
      ...['Cinematic Zooms','Velocity Zooms','Impact Zooms','Rotational Zooms','Camera Shakes','Cut Transitions'].map(label=>({
        id:'transitions/'+label.split(' ')[0].toLowerCase()+'-motion',label,icon:'folder' as const,items:family(label)
      })),
      { id: 'transitions/zoom', label: 'Smooth Zoom', icon: 'folder', items: zooms },
      {
        id: 'transitions/camera',
        label: 'Camera',
        icon: 'folder',
        items: ['Whip Pan', 'Spin Zoom', 'Optics Compensation', 'Lens Distortion', 'Smooth Twixtor-style Motion Accent'],
      },
      { id: 'transitions/shake', label: 'Shake', icon: 'folder', items: ['Impact Shake', 'Directional Shake', 'Chromatic Shake', 'S_Shake'] },
      {
        id: 'transitions/blurmocurves',
        label: 'BlurMoCurves',
        icon: 'folder',
        items: ['S_BlurMoCurves', 'Zoom with Motion Blur', 'Directional Blur', 'Rotational Blur'],
      },
      { id: 'transitions/directional', label: 'Directional', icon: 'folder', items: ['Whip Pan', 'Directional Shake', 'Directional Blur', 'Squeeze', 'Stretch'] },
      { id: 'transitions/rotation', label: 'Rotation', icon: 'folder', items: ['Rotation Zoom', 'Spin Zoom', 'Rotational Blur', 'Swirl'] },
      { id: 'transitions/warp', label: 'Warp', icon: 'folder', items: ['Warp', 'Swirl', 'Squeeze', 'Stretch', 'Turbulent Hit', 'Displacement Impact'] },
      { id: 'transitions/glitch', label: 'Glitch', icon: 'folder', items: ['Digital Glitch', 'Flicker', 'S_Flicker'] },
      { id: 'transitions/flash', label: 'Flash', icon: 'folder', items: ['White Flash', 'Dark Flash', 'Glow Burst'] },
      { id: 'transitions/rgb', label: 'RGB', icon: 'folder', items: ['RGB Impact', 'Chromatic Shake', 'S_DistortRGB', 'S_WarpChroma'] },
      { id: 'transitions/light', label: 'Light Effects', icon: 'folder', items: ['Glow Burst', 'S_Glow', 'S_Rays', 'Deep Glow'] },
      { id: 'transitions/amv', label: 'AMV Transitions', icon: 'folder', items: amvs },
    ],
  },
  {
    id: 'effects',
    label: 'Effects',
    icon: 'effects',
    children: [
      { id: 'effects/sapphire', label: 'Sapphire', icon: 'folder', items: sapphire },
      { id: 'effects/bcc', label: 'Continuum', icon: 'folder', items: ['BCC+ Directional Blur','BCC+ Glow'] },
      { id: 'effects/deep-glow', label: 'Deep Glow', icon: 'folder', items: ['Deep Glow'] },
      {
        id: 'effects/native-ae',
        label: 'Native AE',
        icon: 'folder',
        items: [
          'Lens Distortion',
          'Optics Compensation',
          'Rotational Blur',
          'Directional Blur',
          'Glow Burst',
          'Warp',
          'Swirl',
          'Turbulent Hit',
          'Displacement Impact',
          'Flicker',
          'Digital Glitch',
        ],
      },
      {
        id: 'effects/distortion',
        label: 'Distortion',
        icon: 'folder',
        items: ['Warp', 'Swirl', 'Squeeze', 'Stretch', 'Lens Distortion', 'Optics Compensation', 'Turbulent Hit', 'Displacement Impact'],
      },
      { id: 'effects/blur', label: 'Blur', icon: 'folder', items: ['Directional Blur', 'Rotational Blur', 'Zoom with Motion Blur', 'S_Blur', 'S_BlurMoCurves'] },
      { id: 'effects/glow', label: 'Glow', icon: 'folder', items: ['Glow Burst', 'S_Glow', 'Deep Glow', 'S_Rays'] },
      { id: 'effects/color', label: 'Color', icon: 'folder', items: ['White Flash', 'Dark Flash', 'Flicker', 'RGB Impact', 'Chromatic Shake'] },
      { id: 'effects/impact', label: 'Impact', icon: 'folder', items: ['Impact Shake', 'Punch Zoom', 'Turbulent Hit', 'Displacement Impact', 'RGB Impact'] },
    ],
  },
  {
    id: 'text',
    label: 'Text Animations',
    icon: 'text',
    children: [
      ...['Smooth','Action','Kinetic','Film','Caption'].map(group=>({
        id:'text/'+group.toLowerCase()+'-motion',label:group==='Caption'?'Short Form':group+' Type',icon:'folder' as const,items:family(group+' Typography')
      })),
      { id: 'text/smooth', label: 'Smooth', icon: 'folder', items: ['Smooth Character Reveal', 'Blur and Tracking Reveal', 'Smooth Scale Entrance', 'Cinematic Fade'] },
      { id: 'text/kinetic', label: 'Kinetic', icon: 'folder', items: ['Elastic Character Bounce', 'Directional Word Slide', 'Fast Kinetic Reveal', 'Character Rotation'] },
      { id: 'text/amv', label: 'AMV', icon: 'folder', items: ['Glitch Typography', 'Distorted Text', 'Shake Typography', 'Text Stretch', 'Text Squeeze', 'Flash Typography'] },
      { id: 'text/cinematic', label: 'Cinematic', icon: 'folder', items: ['Progressive Blur', 'Spaced Letter Reveal', 'Cinematic Fade', 'Vertical Mask Reveal'] },
      { id: 'text/character', label: 'Character', icon: 'folder', items: ['Smooth Character Reveal', 'Elastic Character Bounce', 'Character Rotation', 'Spaced Letter Reveal'] },
      { id: 'text/word', label: 'Word', icon: 'folder', items: ['Word-by-Word Pop', 'Directional Word Slide', 'Beat-Synced Word Reveal', 'Smooth Tracking Exit'] },
      { id: 'text/tracking', label: 'Tracking', icon: 'folder', items: ['Blur and Tracking Reveal', 'Spaced Letter Reveal', 'Fast Kinetic Reveal', 'Smooth Tracking Exit'] },
      { id: 'text/glitch', label: 'Glitch', icon: 'folder', items: ['Glitch Typography', 'Distorted Text', 'Shake Typography'] },
      { id: 'text/captions', label: 'Captions', icon: 'folder', items: ['Beat-Synced Word Reveal', 'Smooth Tracking Exit', 'cmd:Subtitle Styling'] },
    ],
  },
  {
    id: 'one-framers',
    label: 'One Framers',
    icon: 'flash',
    children: [
      { id:'one-framers/hits',label:'AMV Hits',icon:'folder',items:family('One Framers').filter(n=>n.endsWith('Hit') || n==='Hard Glitch'||n==='Radial Blur Impact') },
      { id: 'one-framers/flash', label: 'Flash', icon: 'folder', items: ['Exposure Blast', 'White Impact', 'Black Impact', 'Invert'] },
      { id: 'one-framers/glitch', label: 'Glitch', icon: 'folder', items: ['Glitch', 'Digital Corruption', 'Wave Glitch', 'Scanline Hit'] },
      { id: 'one-framers/blur', label: 'Blur', icon: 'folder', items: ['Motion Blur Hit', 'Directional Blur Hit'] },
      { id: 'one-framers/rgb', label: 'RGB', icon: 'folder', items: ['RGB Split', 'Channel Shift', 'Chromatic Aberration'] },
      { id: 'one-framers/distortion', label: 'Distortion', icon: 'folder', items: ['Displacement', 'Pixel Stretch', 'Posterize'] },
      { id: 'one-framers/impact', label: 'Impact', icon: 'folder', items: ['Zoom Hit', 'Sharpen Impact', 'Contrast Hit'] },
      { id: 'one-framers/glow', label: 'Glow', icon: 'folder', items: ['Glow Impact'] },
    ],
  },
  {
    id: 'audio',
    label: 'Audio',
    icon: 'audio',
    children: [
      { id: 'audio/beats', label: 'Beat Markers', icon: 'folder', items: ['beat:detect', 'beat:previous', 'beat:next', 'beat:clear'] },
      { id: 'audio/fades', label: 'Fades', icon: 'folder', items: ['Smooth Fade In', 'Smooth Fade Out', 'Fade In and Out', 'Fast Fade', 'Cinematic Fade (Audio)'] },
      { id: 'audio/reverb', label: 'Reverb', icon: 'folder', items: ['Reverb In', 'Reverb Out', 'Reverb Tail'] },
      { id: 'audio/filters', label: 'Filters', icon: 'folder', items: ['Low Pass In', 'Low Pass Out', 'High Pass In', 'High Pass Out', 'Muffled Audio', 'Underwater Audio'] },
      { id: 'audio/fx', label: 'Audio Effects', icon: 'folder', items: ['Audio Duck', 'Mute Hit', 'Bass Impact Accent'] },
    ],
  },
  {
    id: 'motion-graphics',
    label: 'Motion Graphics',
    icon: 'shapes',
    children: [
      { id: 'motion-graphics/circles', label: 'Circles', icon: 'folder', items: ['shape:Ring Pulse', 'shape:Orbit Ring', 'shape:Radial Burst','shape:Eclipse','shape:Focus Reticle'] },
      { id: 'motion-graphics/arrows', label: 'Arrows', icon: 'folder', items: ['shape:Pointer Arrow', 'shape:Swipe Arrow', 'shape:Curved Arrow','shape:Ascent','shape:Return Arrow'] },
      { id: 'motion-graphics/lines', label: 'Lines', icon: 'folder', items: ['shape:Trim Underline', 'shape:Speed Slash', 'shape:Corner Bracket','shape:Jet Trail','shape:Pulse Line'] },
      { id: 'motion-graphics/shapes', label: 'Shapes', icon: 'folder', items: ['shape:Rectangle', 'shape:Pop Frame', 'shape:Diamond Accent'] },
      { id: 'motion-graphics/highlights', label: 'Highlights', icon: 'folder', items: ['shape:Marker Sweep', 'shape:Focus Box'] },
      { id: 'motion-graphics/callouts', label: 'Callouts', icon: 'folder', items: ['shape:Callout Box', 'shape:Comment Bubble', 'shape:Lower Third'] },
    ],
  },
  { id: 'my-presets', label: 'My Presets', icon: 'presets' },
]

export function getCatalogItem(id: string): CatalogItem | undefined {
  return byId.get(id)
}

export function allCatalogItems(): CatalogItem[] {
  return Array.from(byId.values())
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
