import type { CommandDefinition, Host, ProjectContext } from './contracts.ts'

const layerApis: Record<string, string> = {
  'Select portrait': 'selectedLayers / FootageItem.file',
  'Add subject matte': 'AVLayer.setTrackMatte',
  Precompose: 'layers.precompose',
  'Null controller': 'layers.addNull',
  'Freeze frame': 'ADBE Time Remapping',
  Trim: 'Layer.inPoint / outPoint',
  'Motion blur': 'Layer.motionBlur',
  'Layer stagger': 'Layer.startTime',
  'Reverse order': 'Layer.moveBefore / time remap',
  'Insert speaker name': 'layers.addText',
  'Insert designation': 'layers.addText',
  'Add outline': 'layers.addShape',
}
const limits: Record<string, string> = {
  'Select portrait': 'Checks the selected portrait against its exact filename. No import',
  'Add subject matte': 'Matching hidden alpha still directly above selected portrait. No automatic cutout',
  'Text Behind Subject': 'Select a foreground with alpha or a track matte',
  Loop: 'Matching endpoints only. New repeats use linear keys',
  'Motion blur': '0 disables. Positive amounts enable layer and composition switches',
  'Match transform': 'First selected layer is the source. Static transforms only',
  'Reverse order': 'Descending reverses contiguous layers. Reverse timing uses fresh time remap',
  'Anchor point': 'Static scale, angle and anchor. Up to 128 animated position keys',
  'Layer stagger': 'Selection uses host order. Entire layer must fit',
  'Fit and fill': 'Unparented, unmasked, square pixels and quarter turns only',
  'Add outline': 'Rectangular frame only',
}
export function capability(c: CommandDefinition, host: Host) {
  const { category, name } = c
  const keys = c.required === 'keys' || name === 'Loop'
  const reel = category === 'Reels'
  const generative = ['Reels', 'Typography', 'Figma', 'Shape'].includes(category)
  const pr = host === 'Pr'
  const supported = !pr || reel || ['Rotation', 'Trim', 'Randomise'].includes(name)
  const min = name === 'Distribute' ? 3 : !pr && (name === 'Loop' || category === 'Curve') ? 2 : 1
  const selection: 'photos' | 'keys' | 'layers' | null =
    reel || (pr && supported)
      ? 'photos'
      : generative && name !== 'Text Behind Subject'
        ? null
        : keys
          ? 'keys'
          : 'layers'
  let api = layerApis[name] || 'AVLayer / Transform'
  let limit = 'Editable 2D layers only. Protected transforms rejected'
  if (!supported) {
    api = '—'
    limit = 'No Premiere handler. Use After Effects or a compatible template'
  } else if (pr) {
    api = reel
      ? 'Project.createSequenceFromMedia'
      : name === 'Trim'
        ? 'VideoClipTrackItem.createSetEndAction'
        : 'ComponentParam'
    limit = reel
      ? 'New cuts only, source timing'
      : 'New sequence only. Existing track locks cannot be inspected'
  } else if (keys) {
    api = 'Property / KeyframeEase'
    limit = 'Selected numeric keys only. No expressions or roving keys'
  } else if (generative) {
    api = reel ? 'addComp / layers.add' : category === 'Shape' ? 'layers.addShape' : 'addShape / addText'
    limit = reel
      ? 'Selected online stills only. Stylised layout'
      : 'Editable approximation. Check fonts and timing'
  }
  if (supported && !pr && limits[name]) limit = limits[name]
  return {
    host,
    supported,
    target: pr ? '26.0' : '26.5–26.9',
    minimumVerified: null,
    project: reel || (pr && supported) ? 'project' : pr ? 'sequence' : 'composition',
    selection,
    min,
    api,
    permission: 'active document',
    properties: keys ? 'numeric' : generative ? 'generated' : '2D',
    output: reel ? (pr ? 'new cuts sequence' : 'new composition') : generative ? 'new layers' : name,
    undo: supported && !(pr && reel) && name !== 'Select portrait',
    cost: c.performance,
    limit,
  } as const
}

export function gate(c: CommandDefinition, host: Host, ctx: ProjectContext) {
  const rule = capability(c, host)
  if (!rule.supported) return rule.limit
  if (!ctx.name) return 'Open a project and refresh'
  if (rule.project === 'composition' && !ctx.comp) return 'Open a composition and refresh'
  if (rule.project === 'sequence' && !ctx.sequence) return 'Open a sequence and refresh'
  if ((c.category === 'Speaker' || c.name === 'Text Behind Subject') && ctx.selection.layers !== 1)
    return 'Select one foreground layer and refresh'
  const k = rule.selection
  if (k === 'photos')
    return ctx.photos?.length ? '' : 'Select still images in the Project panel and refresh'
  if (k && ctx.selection[k] < rule.min)
    return 'Select at least ' + rule.min + ' ' + (rule.min === 1 ? k.slice(0, -1) : k) + ' and refresh'
  if (k && ctx.selection[k] > 64) return 'Select at most 64 ' + k
  return k ? ctx.issue || '' : ''
}
