import { random } from './math.ts'
type Host = 'AE' | 'Pr'
type Asset = { host: Host; kind: 'effect' | 'ffx' | 'treatment'; id: string; name: string }
export function assetKey(a: Asset) {
  if (!['AE', 'Pr'].includes(a.host) || !['effect', 'ffx', 'treatment'].includes(a.kind) || !a.id.trim())
    throw Error('Invalid asset')
  return JSON.stringify([a.host, a.kind, a.id])
}
export type Effect = { matchName: string; version: string; displayName?: string }
export async function inventory(
  host: Host,
  api: { effects?: Effect[]; VideoFilterFactory?: { getMatchNames(): Promise<string[]> } },
) {
  if (host === 'AE' && api.effects)
    return Array.from(api.effects, (e) => ({ matchName: e.matchName, version: e.version }))
  if (host === 'Pr' && api.VideoFilterFactory)
    return (await api.VideoFilterFactory.getMatchNames()).map((matchName) => ({ matchName, version: '' }))
  throw Error('Effect inventory unavailable')
}
export const recipes = {
  Shakes: {'Squeeze Y':'squeezeY','Squeeze X':'squeezeX',Basic:'basic',Quick:'quick',Wave:'wave','Wave V2':'wave2','Bounce In':'bounceIn','Bounce Out':'bounceOut',Warp:'warp',Lens:'lens',Kick:'kick',Handheld:'handheld',Recoil:'recoil','Dark flicker':'dark','White flicker':'white'},
  Effects: {'One frame':'pixel',Burst:'burst','Invert offset':'invert',Flash:'flash',Glow:'glow',Distortion:'distortion'},
  Transitions: {'Cut blur':'blur',Push:'push',Whip:'whip',Zoom:'zoom'},
} as const
const geometry = ['ADBE Geometry2']
const stacks = {
  squeezeY:geometry, squeezeX:geometry, basic:geometry, quick:geometry, wave:geometry, wave2:geometry,
  bounceIn:geometry,bounceOut:geometry,warp:['ADBE Turbulent Displace'],lens:['ADBE Optics Compensation'],
  distortion:['ADBE Turbulent Displace'],dark:[],white:[],flash:[],invert:['ADBE Invert','ADBE Offset'],
  pixel: ['ADBE Mosaic'],
  burst: ['ADBE Mosaic'],
  glow: ['ADBE Glo2'],
  blur: ['ADBE Gaussian Blur 2'],
  push: ['ADBE Geometry2'],
  zoom: ['ADBE Geometry2'],
  whip: ['ADBE Geometry2', 'ADBE Motion Blur'],
  kick: ['ADBE Geometry2', 'ADBE Motion Blur'],
  handheld: ['ADBE Geometry2', 'ADBE Motion Blur'],
  recoil: ['ADBE Geometry2', 'ADBE Motion Blur'],
}
type Shot = { id: number; start: number; end: number }
export type Settings = {
  kind: keyof typeof stacks
  mode: 'builtin' | 'prefer' | 'require'
  provider?: string
  frames: number
  placement: 'start' | 'end' | 'playhead' | 'finish' | 'center'
  scope: 'stack' | 'isolated'
  seed: number
  gain?: number
  offsetFrames?: number
  speed?: number
  blurAmount?: number
  flash?: boolean
  direction?: number
  edges?: boolean
  side?: 'Both' | 'Incoming' | 'Outgoing'
  hz: number
  amplitude: number
  decay: number
  x: number[]
  y: number[]
}
type Context = {
  host: Host
  fps: number
  frames: number
  playhead: number
  width: number
  height: number
  shots: Shot[]
  effects: Effect[]
}
export function treatment(s: Settings, c: Context) {
  if (c.host !== 'AE') throw Error('Premiere filter insertion and undo unverified')
  if (
    !Object.hasOwn(stacks, s.kind) ||
    !['builtin', 'prefer', 'require'].includes(s.mode) ||
    !['start', 'playhead', 'end','finish','center'].includes(s.placement) ||
    !['stack', 'isolated'].includes(s.scope)
  )
    throw Error('Invalid treatment')
  if (s.mode === 'require' && s.provider !== 'builtin') throw Error('No verified third-party parameter map')
  const gain=s.gain??1, offset=s.offsetFrames??0
  if(!Number.isFinite(gain)||gain<.01||gain>2||!Number.isInteger(offset)||Math.abs(offset)>128)throw Error('Invalid strength or offset')
  const speed=s.speed??1, direction=s.direction??1, blurAmount=s.blurAmount??1, side=s.side??'Both'
  if (![speed,direction,blurAmount].every(Number.isFinite) || speed<.25 || speed>4 || ![-1,1].includes(direction) ||
      blurAmount<0 || blurAmount>2 || !['Both','Incoming','Outgoing'].includes(side)) throw Error('Invalid motion controls')
  const stack: string[] = [...stacks[s.kind]]
  if (s.blurAmount && stack.includes('ADBE Geometry2') && !stack.includes('ADBE Motion Blur')) stack.push('ADBE Motion Blur')
  const effects = stack.map((matchName) => {
    const matches = c.effects.filter((e) => e.matchName === matchName)
    if (matches.length !== 1 || !matches[0].version) throw Error('Missing or ambiguous effect ' + matchName)
    return { matchName, version: matches[0].version }
  })
  const transition = ['push', 'blur', 'zoom', 'whip'].includes(s.kind)
  const frames = ['pixel','invert','flash'].includes(s.kind) ? 1 : s.frames
  const shots = c.shots.map((l) => ({ ...l })).sort((a, b) => a.start - b.start || a.id - b.id)
  if (
    ![s.hz, s.amplitude, s.decay, c.fps].every(Number.isFinite) ||
    !shots.length ||
    shots.length > 32 ||
    new Set(shots.map((l) => l.id)).size !== shots.length ||
    !Number.isFinite(c.playhead) || ![frames, c.frames, c.width, c.height, s.seed].every(Number.isSafeInteger) ||
    !(c.fps >= 1 && c.fps <= 240) ||
    c.width < 1 ||
    c.height < 1 ||
    frames < 1 ||
    frames > 128 ||
    frames * shots.length > 256 ||
    (s.kind === 'burst'
      ? ![2, 4, 6].includes(frames)
      : !['pixel','invert','flash'].includes(s.kind) && frames < (transition ? 4 : 3)) ||
    !(s.hz > 0 && s.hz <= 60 && s.amplitude > 0 && s.amplitude <= 1 && s.decay >= 0 && s.decay <= 10) ||
    ![s.x, s.y].every(
      (a) => a.length >= 2 && a.length <= 128 && a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1),
    )
  )
    throw Error('Invalid settings or key budget')
  if (transition && (shots.length !== 2 || shots[0].end !== shots[1].start))
    throw Error('Choose two adjacent shots')
  if (s.scope === 'stack' && shots.length > 1 && !transition) throw Error('Choose a single stack anchor')
  const layers = shots.map((shot, index) => {
    const n = transition ? (index ? Math.ceil(frames / 2) : Math.floor(frames / 2)) : frames
    const start = transition
      ? index
        ? shot.start
        : shot.end - n
      : s.placement === 'start'
        ? shot.start
        : s.placement === 'end'
          ? shot.end - n
          : c.playhead - (s.placement==='finish'?n-1:s.placement==='center'?(n-1)/2:0) + (s.kind==='invert'?offset:0)
    if (
      ![shot.start, shot.end, shot.id].every(Number.isSafeInteger) ||
      start < 0 ||
      start < shot.start ||
      start + n > shot.end ||
      start + n > c.frames
    )
      throw Error('Insufficient visible frames')
    const keys = Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0 : i / (n - 1),
        peak = transition ? (index ? 1 - t : t) : 1
      const angle = (2 * Math.PI * s.hz * speed * i) / c.fps
      function axis(a: number[], j: number) {
        const u = t * (a.length - 1),
          k = Math.floor(u)
        const wave = Math.sin(angle + random(s.seed, j) * Math.PI * 2)
        const shape =
          s.kind === 'handheld'
            ? wave * 0.35 + Math.sin(angle * 0.43 + j) * 0.25
            : s.kind === 'recoil'
              ? Math.cos(angle * 0.5) * (j ? -0.8 : 0.15) * (.75+.25*random(s.seed,j))
              : wave
        return (a[k] + (a[Math.ceil(u)] - a[k]) * (u - k)) * shape * Math.exp(-s.decay * t) * s.amplitude
      }
      const strength =
        s.kind === 'pixel' || s.kind === 'burst'
          ? 1
          : transition
            ? peak
            : i === 0 || i === n - 1
              ? 0
              : Math.sin(t * Math.PI)
      const pulse = (i===0||i===n-1?0:Math.sin(Math.PI*t)) * Math.exp(-s.decay*t) * s.amplitude
      const osc = Math.cos(angle + random(s.seed,0)*.5)
      const env = (a:number[]) => {const u=t*(a.length-1), j=Math.floor(u);return a[j]+(a[Math.ceil(u)]-a[j])*(u-j)}
      const horizontal = env(s.x)*pulse*direction, vertical=env(s.y)*pulse*direction
      const phase=angle+random(s.seed,1)*.7
      const bounce = s.kind==='bounceIn' ? (1-t)*Math.abs(Math.sin(phase)) : t*Math.abs(Math.cos(phase))
      const move = s.kind === 'push' || s.kind === 'whip'
      const shake = ['handheld', 'kick', 'recoil'].includes(s.kind)
      let x =
        c.width *
        (move
          ? (index ? -1 : 1) * peak * (s.kind === 'whip' ? 0.35 : 0.18)
          : shake
            ? strength * axis(s.x, 0)
            : 0)
      let y = shake ? strength * c.height * axis(s.y, 1) : 0
      x *= direction*(transition?gain:1); y *= direction
      if(s.kind==='invert')x=c.width*.035*gain*direction
      switch(s.kind){
        case 'basic': x=c.width*horizontal*osc; break
        case 'quick': x=c.width*horizontal*Math.sign(Math.cos(phase*2.5)); y=c.height*vertical*Math.sin(angle*2); break
        case 'wave': y=c.height*vertical*Math.sin(phase); break
        case 'wave2': x=c.width*horizontal*Math.sin(phase); y=c.height*vertical*Math.cos(angle*2); break
        case 'bounceIn': case 'bounceOut': y=-c.height*vertical*bounce; break
      }
      if(!transition && n>1 && (i===0 || i===n-1)){x=0;y=0}
      const blur = s.kind === 'blur' ? peak * 36 : s.kind === 'whip' ? peak * 64 : Math.hypot(x, y) * 0.15
      const scale =
        1 +
        (s.edges===false ? 0 : Math.max((2 * Math.abs(x)) / c.width, (2 * Math.abs(y)) / c.height)) +
        (s.kind === 'zoom' ? peak * 0.6 * gain : 0)
      return {
        frame: start + i,
        x,
        y,
        scale,
        sx: scale + (s.kind==='squeezeX' ? -horizontal*osc*3 : 0),
        sy: scale + (s.kind==='squeezeY' ? -vertical*osc*3 : 0),
        distort: (s.kind==='warp'?osc:s.kind==='distortion'?Math.sin(angle*2):0)*pulse*260*gain,
        lens: s.kind==='lens'?Math.abs(pulse*osc)*320:0,
        exposure: s.kind==='flash'?Math.min(100,100*gain): (s.kind==='dark'||s.kind==='white') && i>0 && i<n-1 ?
          Math.max(0,Math.cos(phase*3))*Math.exp(-s.decay*t)*100*Math.min(1,s.amplitude*10):0,
        flash: s.flash && i===1 ? 40 : 0,
        invert: s.kind==='invert'?Math.min(100,100*gain):0,
        blur:blur*blurAmount*(transition?gain:1),
        angle: (Math.atan2(y, x) * 180) / Math.PI,
        blocks: ['pixel', 'burst'].includes(s.kind) ? Math.max(3,Math.min(512,Math.round((32 + random(s.seed, i) * 24)/gain))) : 0,
        glow: s.kind === 'glow' ? strength * 1.5 * gain : 0,
      }
    })
    return {
      target: shot.id,
      name: transition ? (index ? 'Incoming' : 'Outgoing') : 'MotionKit ' + s.kind,
      start,
      end: start + n,
      keys,
    }
  })
  return {
    context: { host: c.host, fps: c.fps, width: c.width, height: c.height, shots },
    intent: structuredClone(s),
    provider: 'builtin',
    fallback: s.mode === 'prefer' && s.provider !== 'builtin',
    effects,
    layers:transition && side!=='Both' ? layers.filter(l=>l.name===side) : layers,
    scope: s.scope,
  }
}
type Plan = ReturnType<typeof treatment>
type Layer = Plan['layers'][number]
export function applyTreatment(
  preview: Plan,
  host: {
    inspect(): Context
    selection(): number[]
    select(ids: number[]): void
    begin(): void
    end(): void
    canAdd(target: number, effect: string, scope: string): boolean
    create(layer: Layer, scope: string): number
    add(id: number, name: string): void
    setKeys(id: number, keys: Layer['keys']): void
    read(id: number): { layer: Layer; effects: Effect[] }
  },
) {
  const plan = treatment(preview.intent, host.inspect())
  if (JSON.stringify(plan) !== JSON.stringify(preview)) throw Error('Stack changed. Preview and Apply again')
  for (const l of plan.layers)
    for (const e of plan.effects)
      if (!host.canAdd(l.target, e.matchName, plan.scope)) throw Error('Unsupported target or scope')
  const selection = host.selection()
  host.begin()
  try {
    return plan.layers.map((l) => {
      host.select([l.target])
      const id = host.create(l, plan.scope)
      for (const e of plan.effects) host.add(id, e.matchName)
      host.setKeys(id, l.keys)
      const read = host.read(id)
      if (
        JSON.stringify(read.layer) !== JSON.stringify(l) ||
        JSON.stringify(read.effects) !== JSON.stringify(plan.effects)
      )
        throw Error('Treatment readback failed')
      return { id, ...read }
    })
  } catch (e) {
    throw Error(String(e) + '. Inspect partial layers and Undo before refresh')
  } finally {
    try {
      host.select(selection)
    } finally {
      host.end()
    }
  }
}

// Saved intent never includes a previous selection, layer IDs or baked samples.
export function saveTreatment(plan: Plan) {
  return JSON.stringify({
    version: 1,
    host: plan.context.host,
    intent: plan.intent,
    provider: plan.provider,
    effects: plan.effects,
  })
}
export function repeatTreatment(saved: string, context: Context) {
  if (saved.length > 16384) throw Error('Treatment preset too large')
  const preset = JSON.parse(saved)
  if (
    preset?.version !== 1 ||
    preset.host !== context.host ||
    preset.provider !== 'builtin' ||
    !Array.isArray(preset.effects) ||
    !preset.intent
  )
    throw Error('Unsupported treatment preset')
  const plan = treatment(preset.intent, context)
  return { plan, changed: JSON.stringify(plan.effects) !== JSON.stringify(preset.effects) }
}

// Fixed columns keep the ExtendScript reader independent of JSON and executable strings.
export function treatmentPacket(plan:Plan) {
  if(plan.scope!=='stack') throw Error('Only adjustment-stack scope is available')
  const {kind}=plan.intent
  return [kind,plan.effects.map(e=>encodeURIComponent(e.matchName)+'='+encodeURIComponent(e.version)).join(';'),
    ...plan.layers.map(l=>[l.target,l.start,l.name==='Incoming'?'in':l.name==='Outgoing'?'out':'hit',
      ...l.keys.map(k=>[k.x,k.y,k.sx,k.sy,k.blur,k.angle,k.blocks,k.glow,k.distort,k.lens,k.exposure,k.flash,k.invert]
        .map(v=>Math.round(v*10000)/10000).join(','))].join(':'))].join('~')
}
