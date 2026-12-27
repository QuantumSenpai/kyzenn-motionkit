// Private adapter contracts. No dispatcher route until disposable host checks pass.
import { splitText } from '../../src/math.ts'

type Layer = {
  id: number
  index: number
  source: number
  name: string
  start: number
  in: number
  out: number
  keys: number[]
  // Inspection must account for external users as well as selected properties.
  references: number[]
  hazards: string[]
  footageOnly: boolean
}
type Scene = {
  id: number
  width: number
  height: number
  aspect: number
  fps: number
  origin: number
  frames: number
  layers: Layer[]
  names: string[]
}
export function trimPlan(scene: Scene, ids: number[], mode: 'group' | 'individual') {
  if (
    ![scene.width, scene.height, scene.frames, scene.id].every((v) => Number.isSafeInteger(v) && v > 0) ||
    ![scene.aspect, scene.fps].every((v) => Number.isFinite(v) && v > 0) ||
    !Number.isSafeInteger(scene.origin) ||
    new Set(scene.layers.map((l) => l.id)).size !== scene.layers.length ||
    new Set(scene.layers.map((l) => l.index)).size !== scene.layers.length
  )
    throw Error('Invalid composition or ambiguous layer identity')
  const selected = scene.layers.filter((l) => ids.includes(l.id)).sort((a, b) => a.index - b.index)
  if (
    !selected.length ||
    ids.length > 64 ||
    selected.length !== ids.length ||
    new Set(ids).size !== ids.length ||
    !['group', 'individual'].includes(mode)
  )
    throw Error('Select 1–64 distinct layers')
  for (const l of scene.layers) {
    if (
      ![l.id, l.index].every((v) => Number.isSafeInteger(v) && v > 0) ||
      !Array.isArray(l.references) ||
      !Array.isArray(l.hazards)
    )
      throw Error('Unknown dependencies')
    if (l.references.some((id) => ids.includes(id))) throw Error('External reference from ' + l.name)
    if (l.hazards.some((h) => ['adjustment', 'unknown', 'expression'].includes(h)))
      throw Error('Unsafe surrounding stack')
  }
  selected.forEach((l, i) => {
    if (l.hazards.length || l.references.length)
      throw Error(l.name + ': ' + (l.hazards.join(', ') || 'dependent layer'))
    if (mode === 'group' && l.index !== selected[0].index + i) throw Error('Select contiguous layers')
    if (
      ![l.start, l.in, l.out, ...l.keys].every(Number.isSafeInteger) ||
      l.in < 0 ||
      l.out > scene.frames ||
      l.in >= l.out
    )
      throw Error('Invalid layer timing')
  })
  const names = new Set(scene.names)
  return (mode === 'group' ? [selected] : selected.map((l) => [l]))
    .map((group) => {
      const first = group[0],
        start = Math.min(...group.map((l) => l.in)),
        end = Math.max(...group.map((l) => l.out))
      const base = first.name + ' · Trim'
      let name = base
      for (let i = 2; names.has(name); i++) name = base + ' ' + i
      names.add(name)
      return {
        name,
        index: first.index,
        start,
        end,
        duration: end - start,
        children: group.map((l) => ({
          id: l.id,
          source: l.source,
          start: l.start - start,
          in: l.in - start,
          out: l.out - start,
          keys: l.keys.map((k) => k - start),
        })),
      }
    })
    .reverse()
}
type Group = ReturnType<typeof trimPlan>[number]
export function applyTrim(
  read: () => Scene,
  preview: Scene,
  ids: number[],
  mode: 'group' | 'individual',
  host: {
    begin(): void
    end(): void
    nest(group: Group): void
    offset(id: number, start: number): void
    read(group: Group): Group
  },
) {
  const now = read()
  if (JSON.stringify(now) !== JSON.stringify(preview)) throw Error('Stack changed. Refresh')
  const groups = trimPlan(now, ids, mode)
  host.begin()
  try {
    for (const group of groups) {
      host.nest(group)
      for (const child of group.children) host.offset(child.id, child.start)
      if (JSON.stringify(host.read(group)) !== JSON.stringify(group)) throw Error('Timing readback mismatch')
    }
  } catch (e) {
    throw Error(
      String(e) +
        '. Stop. Undo MotionKit Trim once, inspect parent and child offsets, then refresh. Do not retry.',
    )
  } finally {
    host.end()
  }
}
type RecordOfTrim = {
  parent: Scene
  wrapper: number
  child: Scene
  original: Group
  identity: boolean
  uses: number
}
export function expansion(saved: RecordOfTrim | null, current: RecordOfTrim) {
  if (!saved) throw Error('Missing trim provenance')
  const { parent, wrapper, child, original, identity, uses } = current
  const layer = parent.layers.find((l) => l.id === wrapper)
  if (!layer || layer.source !== child.id || saved.parent.id !== parent.id || wrapper !== saved.wrapper)
    throw Error('Wrong wrapper or parent')
  if (
    !identity ||
    layer.keys.length ||
    layer.hazards.length ||
    layer.references.length ||
    uses !== 1 ||
    parent.layers.some((l) => l.references.includes(wrapper))
  )
    throw Error('Modified wrapper or dependent usage')
  if (
    layer.in !== original.start ||
    layer.start !== original.start ||
    layer.out !== original.end ||
    child.frames !== original.duration ||
    child.origin !== 0 ||
    parent.width !== child.width ||
    parent.height !== child.height ||
    parent.fps !== child.fps ||
    parent.aspect !== child.aspect
  )
    throw Error('Timing or composition mismatch')
  if (
    !child.layers.length ||
    child.layers.length !== original.children.length ||
    child.layers.some((l, i) => {
      const c = original.children[i]
      return (
        !l.footageOnly ||
        l.id !== c.id ||
        JSON.stringify(l.keys) !== JSON.stringify(c.keys) ||
        l.hazards.length ||
        l.references.length ||
        l.source !== c.source ||
        l.start !== c.start ||
        l.in !== c.in ||
        l.out !== c.out
      )
    })
  )
    throw Error('Unsupported child or changed source')
  if (JSON.stringify(saved) !== JSON.stringify(current)) throw Error('Changed provenance')
  return {
    eligible: true,
    writeEnabled: false,
    restore: original.children.map((c) => ({
      ...c,
      start: c.start + original.start,
      in: c.in + original.start,
      out: c.out + original.start,
      keys: c.keys.map((k) => k + original.start),
    })),
  }
}

export const palettes = {
  Ink: ['101114', 'F5F5F2', 'B5FA39', '96BEDD', 'D8FF93'],
  Mango: ['24152E', 'FFF2D6', 'FF9845', 'F67886', 'FFCB87'],
  Ice: ['071D2B', 'EAFBFF', '55D6FF', '9AABFF', 'BFF5FF'],
}
export function colorPlan(
  hex: string,
  targets: { id: string; kind: string; selected: boolean; alpha: number; uses: number }[],
  depth: number,
) {
  if (!/^[0-9a-f]{6}$/i.test(hex) || ![8, 16, 32].includes(depth)) throw Error('Invalid sRGB color or depth')
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const selected = targets.filter((t) => t.selected === true)
  if (!selected.length || selected.length > 96 || new Set(selected.map((t) => t.id)).size !== selected.length)
    throw Error('Select distinct color properties')
  return selected.map((t) => {
    if (
      !['fill', 'stroke', 'text', 'solid', 'control'].includes(t.kind) ||
      !Number.isFinite(t.alpha) ||
      !Number.isSafeInteger(t.uses) ||
      !(t.alpha >= 0 && t.alpha <= 1) ||
      !(t.uses >= 1)
    )
      throw Error('Unsupported color target')
    return {
      id: t.id,
      rgba: [...rgb, t.alpha],
      duplicate: t.kind === 'solid' && t.uses > 1,
      depth,
      space: 'sRGB',
    }
  })
}
export function selectionLayer(kind: 'adjustment' | 'text', layers: Layer[], text = '') {
  if (
    !layers.length ||
    layers.some((l) => l.hazards.length || l.in >= l.out) ||
    !['adjustment', 'text'].includes(kind) ||
    (kind === 'text' && !text.trim())
  )
    throw Error('Invalid selection or text')
  return {
    kind,
    text,
    targets: layers.map((l) => l.id),
    index: Math.min(...layers.map((l) => l.index)),
    start: Math.min(...layers.map((l) => l.in)),
    end: Math.max(...layers.map((l) => l.out)),
  }
}
export function animator(
  text: string,
  kind: 'punch' | 'reveal',
  font: string,
  fonts: string[],
  size: number,
  width: number,
  height: number,
  margin: number,
) {
  const words = splitText(text, 'Word')
  if (
    !words.length ||
    words.length > 96 ||
    !['punch', 'reveal'].includes(kind) ||
    !fonts.length ||
    !(margin >= 0 && margin < 0.5 && size > 0 && width > 0 && height > 0)
  )
    throw Error('Invalid text or safe area')
  const safe = 1 - 2 * margin
  return {
    text,
    font: fonts.includes(font) ? font : fonts[0],
    fallback: !fonts.includes(font),
    verifyGlyphs: true,
    overflow:
      text.split('\n').some((line) => splitText(line, 'Character').length * size > width * safe) ||
      text.split('\n').length * size * 1.2 > height * safe,
    selector: 'Words',
    property: kind === 'punch' ? 'Scale' : 'Opacity',
    ranges: words.map((word, i) => ({
      word,
      from: i,
      to: i + 1,
      keys:
        kind === 'punch'
          ? [
              [i * 3, 100],
              [i * 3 + 2, 125],
              [i * 3 + 5, 100],
            ]
          : [
              [i * 3, 0],
              [i * 3 + 3, 100],
            ],
    })),
  }
}

// Native-shaped object boundary for a disposable AE rehearsal, never exported by the CEP dispatcher.
type Native = Record<string, any>
export function trimAdapter(app: Native, comp: Native) {
  let child: Native, wrapper: Native
  const frame = comp.frameDuration
  function frames(seconds: number) {
    const value = seconds / frame
    if (!Number.isFinite(value) || Math.abs(value - Math.round(value)) > 0.0001)
      throw Error('Subframe timing unsupported')
    return Math.round(value)
  }
  function layerById(c: Native, id: number) {
    for (let i = 1; i <= c.numLayers; i++) if (c.layer(i).id === id) return c.layer(i)
    throw Error('Layer identity changed')
  }
  function keys(group: Native, output: number[]) {
    for (let i = 1; i <= group.numProperties; i++) {
      const p = group.property(i)
      if (p.expression) throw Error('Expression dependency')
      if (p.numProperties) keys(p, output)
      else for (let j = 1; j <= p.numKeys; j++) output.push(frames(p.keyTime(j)))
      if (output.length > 512) throw Error('Too many child keys')
    }
    return output
  }
  return {
    begin() {
      if (app.project.activeItem !== comp) throw Error('Parent changed')
      app.beginUndoGroup('MotionKit Trim')
    },
    end() {
      app.endUndoGroup()
    },
    nest(g: Group) {
      const indices = g.children.map((c) => layerById(comp, c.id).index)
      child = comp.layers.precompose(indices, g.name, true)
      wrapper = comp.layer(g.index)
      if (!child || wrapper.source.id !== child.id || child.numLayers !== g.children.length)
        throw Error('Unexpected wrapper')
      child.displayStartTime = 0
      child.duration = g.duration * frame
      wrapper.startTime = g.start * frame
      wrapper.inPoint = g.start * frame
      wrapper.outPoint = g.end * frame
    },
    offset(id: number, start: number) {
      layerById(child, id).startTime = start * frame
    },
    read(g: Group) {
      if (
        wrapper.source.id !== child.id ||
        frames(wrapper.startTime) !== g.start ||
        child.displayStartTime !== 0
      )
        throw Error('Wrapper placement changed')
      return {
        name: child.name,
        index: wrapper.index,
        start: frames(wrapper.inPoint),
        end: frames(wrapper.outPoint),
        duration: frames(child.duration),
        children: g.children.map((_, i) => {
          const l = child.layer(i + 1)
          return {
            id: l.id,
            source: l.source.id,
            start: frames(l.startTime),
            in: frames(l.inPoint),
            out: frames(l.outPoint),
            keys: keys(l, []),
          }
        }),
      }
    },
  }
}

export function palette(name: string, colors: string[]) {
  if (!name.trim() || colors.length !== 5 || colors.some((hex) => !/^[0-9a-f]{6}$/i.test(hex)))
    throw Error('Invalid palette')
  const swatches = colors.map((hex, i) => {
    const rgb = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16))
    const linear = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    return {
      role: ['background', 'text', 'accent', 'secondary', 'glow'][i],
      hex,
      rgb,
      luminance: linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722,
    }
  })
  const bg = swatches[0].luminance
  return {
    name,
    swatches: swatches.map((s) => ({
      ...s,
      contrast: (Math.max(bg, s.luminance) + 0.05) / (Math.min(bg, s.luminance) + 0.05),
    })),
  }
}

// Rehearsal only. Always create a new text layer so edits to older layers survive.
export function createSelectionLayer(app: Native, comp: Native, plan: ReturnType<typeof selectionLayer>) {
  const layers: Native[] = Array.from(comp.selectedLayers)
  const step = comp.frameDuration
  if (
    app.project.activeItem !== comp ||
    !layers.length ||
    layers.length !== plan.targets.length ||
    layers.some((l) => l.locked || !plan.targets.includes(l.id)) ||
    plan.index !== Math.min(...layers.map((l) => l.index)) ||
    Math.abs(Math.min(...layers.map((l) => l.inPoint)) / step - plan.start) > 0.0001 ||
    Math.abs(Math.max(...layers.map((l) => l.outPoint)) / step - plan.end) > 0.0001 ||
    plan.start < 0 ||
    plan.end * step > comp.duration + 0.000001 ||
    plan.start >= plan.end ||
    !['text', 'adjustment'].includes(plan.kind) ||
    (plan.kind === 'text' && !plan.text.trim())
  )
    throw Error('Selection span changed. Refresh')
  const above = comp.layer(plan.index)
  let created: Native | undefined
  app.beginUndoGroup('MotionKit Selection')
  try {
    const l =
      plan.kind === 'adjustment'
        ? comp.layers.addSolid(
            [1, 1, 1],
            'MotionKit Adjustment',
            comp.width,
            comp.height,
            comp.pixelAspect,
            comp.duration,
          )
        : comp.layers.addText(plan.text)
    created = l
    if (plan.kind === 'adjustment') l.adjustmentLayer = true
    l.moveBefore(above)
    l.inPoint = plan.start * step
    l.outPoint = plan.end * step
    if (
      l.index + 1 !== above.index ||
      Math.abs(l.inPoint / step - plan.start) > 0.0001 ||
      Math.abs(l.outPoint / step - plan.end) > 0.0001 ||
      (plan.kind === 'adjustment'
        ? !l.adjustmentLayer
        : l.property('ADBE Text Properties').property('ADBE Text Document').value.text !== plan.text)
    )
      throw Error('Unconfirmed layer. Inspect and Undo MotionKit Selection')
    return l.id
  } finally {
    try {
      if (created) created.selected = false
      for (const l of layers) l.selected = true
    } finally {
      app.endUndoGroup()
    }
  }
}
