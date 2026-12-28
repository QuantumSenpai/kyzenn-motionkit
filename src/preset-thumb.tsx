import { useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import type { CatalogItem, PresetKind } from './browser-catalog.ts'
import { impacts, grades, strokes, channels, defaults, cutTrack, legacyOptions, sample, studio, type Options } from './studio.ts'
import { clamp, curves, ease } from './math.ts'
import type { Curve } from './contracts.ts'
import { prefs, native } from './state.ts'
import { sampleStills } from './mock.ts'

// Shared options cache per preset so Edit tweaks reflect immediately in Browse thumbnails
export const presetOptions = new Map<string, Options>()
// Default AE renders, row-major in impact/grade order. Custom settings use simulation.
const renders=Object.keys({...impacts,...grades})
const studioOrder = new Map(Object.keys(studio).map((k, i) => [k, i]))

export function getPresetOptions(name: string, exit = false): Options {
  const key = name + (exit ? '/out' : '')
  if (!presetOptions.has(key) && studio[name]) {
    const text = /Typography|Subtitle Animation/.test(studio[name].group)
    const options = { ...defaults(name), ...(legacyOptions(name,prefs.studioOptions[key]) ?? prefs.studioOptions[key]) }
    presetOptions.set(key, text ? { ...options, reverse: exit } : options)
  }
  return presetOptions.get(key) || defaults(Object.keys(studio)[0])
}

export function setPresetOptions(name: string, next: Options, exit = false) {
  presetOptions.set(name + (exit ? '/out' : ''), next)
}

function frameMs() {
  return 1000 / (native?.context.comp?.fps || 24) / prefs.speed
}

function TypeGlyph({ kind }: { kind: PresetKind }) {
  const d =
    kind === 'transition'
      ? 'M2 4H14V12H2ZM5 4V12M11 4V12M6 8H10'
      : kind === 'effect'
        ? 'M8.5 1.5L3.5 9H8L7 14.5L12.5 7H8Z'
        : kind === 'text'
          ? 'M3 4V3H13V4M8 3V13M5.5 13H10.5'
          : kind === 'one-framer'
            ? 'M2.5 3.5H13.5V12.5H2.5ZM8 3.5V12.5'
            : kind === 'audio'
              ? 'M2 9V7M5 11V5M8 13V3M11 10.5V5.5M14 9V7'
              : kind === 'shape'
                ? 'M3 12L8 3L13 12Z'
                : 'M2 13C7 13 9 3 14 3'
  return (
    <svg class="mk-type-ic" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

function ImagePreview({ item, playing, settings }: {
  item: CatalogItem
  playing: boolean
  settings: Options
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)
  const scanRef = useRef<HTMLDivElement>(null)
  const isHit = item.kind === 'one-framer'
  const tile=renders.indexOf(item.id)
  const rendered=tile>=0 && settings.gain===1 && settings.blur===1 &&
    JSON.stringify(settings.tracks)===JSON.stringify(studio[item.id].tracks)
  const still=useRef<HTMLDivElement>(null)
  const tint = studio[item.id]?.tint
  const filterId = 'duotone-' + studioOrder.get(item.id)
  const low = prefs.performance === 'Eco'

  useLayoutEffect(() => {
    const stage = stageRef.current
    const shot = imgRef.current
    const flash = flashRef.current
    const scan = scanRef.current
    if (!stage || !shot) return

    if(rendered && !isHit)return
    const tracks = channels({ ...settings, reverse: false },item.id)
    const { curve, reverse } = settings
    const profile=studio[item.id]
    const flow=(profile?.cut || profile?.shake?.[5]===0) && !reverse && curve.every((v,i)=>v===curves[profile.ease][i])
    const shotTracks=(second:boolean)=>profile?.cut ? Object.fromEntries(Object.entries(tracks).map(([k,a])=>
      [k,reverse?cutTrack(a.slice().reverse(),k,second).reverse():cutTrack(a,k,second)])) : tracks
    const outgoing=shotTracks(false),incoming=shotTracks(true)
    const at = (key: string, t: number) => tracks[key] ? sample(t>=.5?incoming[key]:outgoing[key], reverse ? 1-t : t, curve,profile?.times,flow) : 0

    const first = (studioOrder.get(item.id) ?? 0) % 2
    function paintTransition(t: number) {
      const dissolve=playing && tracks.fade
      const idx = playing ? Number(!dissolve && t>=.5) : first
      if (shot!.getAttribute('src') !== sampleStills[idx]) shot!.src = sampleStills[idx]
      const z = 1 + (at('z', t) + at('distance', t) + at('lens', t) * 0.35 + at('chroma', t) * 18) / 100
      const angle = at('turn', t) + at('rotate', t) + at('twirl', t) * 0.36 + settings.rotation * (reverse ? 1 - t : t)
      const shake = at('wave', t) + at('warp', t) + at('shake', t) * 22 * Math.sin(t * Math.max(1, at('frequency', t)) * 2.4)
      const tx = (at('x', t) + at('shift', t)) / 19.2
      const ty = at('y', t) / 10.8
      const sx = z + at('sx', t) / 100
      const sy = z + at('sy', t) / 100
      // Promote to 3D compositor layer only while actively animating to keep idle GPU memory low.
      shot!.style.transform = `${playing ? `translate3d(${tx}%,${ty}%,0)` : `translate(${tx}%,${ty}%)`} rotate(${angle}deg) scale(${sx},${sy}) skewX(${shake * 0.22}deg)`

      const bright = Math.max(
        0.04,
        2 ** at('exposure', t) +
          at('glow', t) * 0.45 + at('bccGlow', t) / 95 +
          at('light', t) * 0.38 +
          at('rays', t) * 0.38 +
          at('brightness', t) * 0.42 +
          at('flicker', t) * Math.sin(t * 36) -
          at('black', t) / 100,
      )
      const blurPx = !playing || low
        ? 0
        : Math.min(
            4.5,
            (at('focus', t) + at('blur', t) + at('bccBlur', t) +
              at('radial', t) +
              at('spin', t) +
              at('red', t) * 0.22 +
              at('softness', t) * 84 +
              Number(settings.motionBlur && !tracks.blur && !tracks.focus && !tracks.spin && !tracks.radial) *
              (profile?.shake ? Math.min(96,Math.hypot(tx*19.2,ty*10.8)*.46) : 32*Math.sin(t*Math.PI)) * settings.blur) /
              13,
          )
      const hue = at('red', t) * 2.2 + at('rgb', t) * 68 + at('chroma', t) * 44
      const filterParts = bright===1 ? [] : [`brightness(${bright.toFixed(2)})`]
      if (profile?.group==='Color Correction') {
        filterParts.push('contrast('+(1+at('contrast',t)/100+at('sharp',t)/240)+')')
        if(tint)filterParts.push('grayscale('+at('tone',t)/100+') url(#'+filterId+')')
      }
      if (blurPx > 0.2) filterParts.push(`blur(${blurPx.toFixed(1)}px)`)
      if (Math.abs(hue) > 1) filterParts.push(`hue-rotate(${hue.toFixed(0)}deg) saturate(1.4)`)
      shot!.style.filter = filterParts.join(' ')
      shot!.style.opacity = String(dissolve ? 1-ease(t,'Custom',curve) : clamp(1 - at('white', t)/100))
      if (flash) {
        const w = at('white', t) / 100
        const blk = at('black', t) / 100
        flash.style.opacity = String(Math.min(playing ? 1 : .68, Math.max(w, blk)))
        flash.style.background = blk > w ? '#000' : '#fff'
      }
      if (scan) scan.style.opacity = '0'
    }

    let previousPhase = -1
    function paintHit(phase: number) {
      const inHit = phase >= 0.5 && phase < 0.5 + settings.frames * frame / cycleMs
      const state = inHit ? 1 : phase < 0.5 ? 0 : 2
      if (state === previousPhase) return
      previousPhase = state
      const idx = playing ? Number(phase>=.5) : first
      if (shot!.getAttribute('src') !== sampleStills[idx]) shot!.src = sampleStills[idx]
      const v = (k: string) => (tracks[k] ? tracks[k][0] : 0)
      if(still.current){
        still.current.hidden=!inHit
        return
      }
      if (!inHit) {
        shot!.style.transform = 'scale(1)'
        shot!.style.filter = 'none'
        shot!.style.opacity = '1'
        if (flash) flash.style.opacity = '0'
        if (scan) scan.style.opacity = '0'
        return
      }
      const scale = 1 + (v('z') + v('lens')*.35)/100
      const skew = (v('wave') * 0.28 + v('warp') * 0.14)
      const stretchX = v('stretch') ? 1.48 : 1
      shot!.style.transform = `translateX(${v('x')/19.2}%) scale(${(scale * stretchX).toFixed(2)},${scale.toFixed(2)}) skewX(${skew.toFixed(1)}deg)`
      const parts: string[] = []
      if (v('invert')) parts.push(`invert(${v('invert') / 100})`)
      if (v('exposure')) parts.push(`brightness(${(1 + v('exposure') * 0.65).toFixed(2)})`)
      if (v('glow') && !tint) parts.push(`brightness(${(1 + v('glow') * 0.36).toFixed(2)}) contrast(1.25)`)
      if (v('contrast')) parts.push(`contrast(${(1 + v('contrast') / (tint ? 110 : 45)).toFixed(2)})`)
      if (v('sharp')) parts.push('contrast('+(1+v('sharp')/160)+')')
      if (v('poster')) parts.push('contrast(2.1) saturate(1.55)')
      if (v('red') || v('blue') || v('green')) parts.push(`hue-rotate(${(v('red') * 2.4 - v('blue') * 1.8).toFixed(0)}deg) saturate(2.1)`)
      if (playing && !low && (v('blur') || v('radial'))) parts.push(`blur(${Math.min(8, (v('blur') + v('radial') * 2) / 14).toFixed(1)}px)`)
      if (v('mosaic')) parts.push('contrast(1.6) saturate(1.35)')
      if (tint) parts.push('grayscale(1) url(#' + filterId + ')')
      shot!.style.filter = parts.length ? parts.join(' ') : 'none'
      shot!.style.opacity = '1'
      if (flash) {
        if (v('white')) {
          flash.style.background = '#fff'
          flash.style.opacity = String(v('white') / (playing ? 100 : 155))
        } else if (v('black')) {
          flash.style.background = '#000'
          flash.style.opacity = String(v('black') / (playing ? 100 : 155))
        } else {
          flash.style.opacity = '0'
        }
      }
      if (scan) {
        scan.style.opacity = v('lines') || v('mosaic') || v('wave') ? '0.85' : '0'
      }
    }

    const frame = frameMs()
    const cycleMs = isHit ? 1000 / prefs.speed : settings.frames * frame
    if (!playing || !prefs.previews || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
      if (isHit) paintHit(0.5)
      else {
        const keys = Math.max(...Object.values(tracks).map(a => a.length))
        paintTransition(profile?.cut ? .42 : keys > 2 ? profile?.times?.[1] ?? 1 / (keys - 1) : at('z',0) > at('z',1) ? 0.08 : 0.88)
      }
      return
    }

    if (isHit) paintHit(0)
    else paintTransition(0)
    const holdMs = 260
    const totalMs = cycleMs + holdMs
    const t0 = performance.now()
    let raf = 0
    let last = -Infinity
    let stopped = false

    function stop() {
      stopped = true
      cancelAnimationFrame(raf)
    }
    function tick(now: number) {
      if (stopped || document.hidden) return
      if (isHit || now - last >= (low ? 65 : 16)) {
        const elapsed = (now - t0) % totalMs
        const p = clamp(elapsed / cycleMs)
        if (isHit) paintHit(p)
        else if (p<1 || last<t0 || (last-t0)%totalMs<cycleMs) paintTransition(p)
        last = now
      }
      raf = requestAnimationFrame(tick)
    }

    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    obs.observe(stage)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    raf = requestAnimationFrame(tick)
    return () => {
      stop()
      obs.disconnect()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [item.id, playing, settings, isHit, low, rendered])

  const trace = useMemo(() => {
    const zoom = !playing && studio[item.id]?.group.endsWith('Zooms') && settings.tracks.z
    if (!zoom) return ''
    return Array.from({length: 33}, (_,i) => {
      const t = settings.reverse ? 1-i/32 : i/32
      const scale = sample(zoom,t,settings.curve,studio[item.id].times) * settings.gain
      return (3+i*1.5) + ',' + (20-clamp(scale/Math.max(32,...zoom),0,1)*16).toFixed(1)
    }).join(' ')
  }, [item.id, playing, settings])
  return (
    <div ref={stageRef} class="mk-stage mk-stage-img">
      {tint && <svg width="0" height="0" style="position:absolute" aria-hidden="true">
        <filter id={filterId} color-interpolation-filters="sRGB">
          <feComponentTransfer>
            <feFuncR type="table" tableValues={tint.map(v=>v[0]).join(' ')} />
            <feFuncG type="table" tableValues={tint.map(v=>v[1]).join(' ')} />
            <feFuncB type="table" tableValues={tint.map(v=>v[2]).join(' ')} />
          </feComponentTransfer>
        </filter>
      </svg>}
      {playing && settings.tracks.fade && <img src={sampleStills[1]} alt="" style="position:absolute;inset:0"/>}
      <img ref={imgRef} src={sampleStills[0]} alt="" loading="lazy" decoding="async" style="position:relative" />
      <div ref={flashRef} class="mk-flash-layer" />
      <div ref={scanRef} class="mk-scan-layer" />
      {rendered && <div class="mk-render" ref={still} title="AE 26.5 · default render"
        style={{backgroundImage:'url(./amv6.webp)',backgroundPosition:(tile%5*25)+'% '+(Math.floor(tile/5)*25)+'%'}}/>}
      {trace && <svg class="mk-zoom-trace" viewBox="0 0 54 24" aria-hidden="true">
        <polyline points={trace} stroke="white" stroke-width="1.5" fill="none"/>
      </svg>}
    </div>
  )
}

function TextPreview({ item, playing, settings, durationOverride }: {
  item: CatalogItem
  playing: boolean
  settings: Options
  durationOverride?: number
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const spec = item.textSpecimen || { lines: [item.name.toUpperCase()], variant: 'bold' as const }
  const low = prefs.performance === 'Eco'
  const profile = studio[item.id]
  const parts = spec.lines.map(line=>settings.grouping==='Characters'?Array.from(line):settings.grouping==='Words'?line.split(/(\s+)/):[line])

  useLayoutEffect(() => {
    const stage = stageRef.current
    const box = contentRef.current
    if (!stage || !box) return

    const tracks = channels({...settings,reverse:false},item.id)
    const units = Array.from(box.querySelectorAll<HTMLElement>('.mk-unit'))
    const groups = item.id==='Beat-Synced Words' ? units.length :
      settings.grouping==='Layer' || !settings.stagger ? 1 : Math.min(units.length,16,settings.frames)
    const previous:number[]=[]
    const v = (k: string) => (tracks[k] ? tracks[k][0] : 0)
    const isMask = item.name === 'Vertical Mask Reveal'
    const isWords = !!studio[item.name]?.words || item.name.includes('Word')
    const lineEls = Array.from(box.querySelectorAll<HTMLElement>('.mk-tline'))

    function paint(p: number) {
      if(profile?.typography){
        box!.style.overflow=item.id==='Mask Reveal'?'hidden':'visible'
        units.forEach((el,i)=>{
          const g=Math.ceil((i+1)*groups/units.length)-1
          const delay=groups===1?0:settings.stagger*g/(groups-1)
          const t=item.id==='Beat-Synced Words'?clamp(p*groups-g):clamp((p-delay)/(groups===1?1:1-settings.stagger))
          if(previous[i]===t)return
          previous[i]=t
          const value=(k:string,base=0)=>tracks[k]?sample(tracks[k],t,settings.curve,profile.times):base
          const sign=item.id==='Alternating Direction' && g%2?-1:1
          const scale=value('size',100)/100
          el.style.opacity=String(clamp(value('opacity',100)/100))
          el.style.transform=`translate(${sign*value('slide')*.48}%,${value('rise')*.65}%) rotate(${sign*value('angle')}deg) scale(${scale*value('wide',100)/100},${scale})`
          el.style.letterSpacing=tracks.tracking?value('tracking')/280+'em':''
          const blur=low?0:value('soft')*.12
          el.style.filter=blur>.1?`blur(${blur}px)`:''
          el.style.textShadow=tracks.red?`${value('red')*.09}px 0 #f03, ${-value('blue')*.15}px 0 cyan`:''
          if(tracks.scramble && el.dataset.word!==' '){
            const offset=Math.round(value('scramble'))
            const next=Array.from(el.dataset.word!,ch=>String.fromCodePoint(clamp(ch.codePointAt(0)!+offset,32,0x10ffff))).join('')
            if(el.textContent!==next)el.textContent=next
          }
        })
        return
      }
      const e = ease(p, 'Custom', settings.curve)
      const inv = 1 - e
      const rise = v('rise') * inv * 0.45
      const slide = v('slide') * inv * 0.35
      const angle = v('angle') * inv * 0.35
      const sizeDelta = v('size') ? ((v('size') - 100) / 100) * inv : 0
      const wideDelta = v('wide') ? ((v('wide') - 100) / 100) * inv : 0
      const sx = Math.max(0.2, 1 + sizeDelta + wideDelta)
      const sy = Math.max(0.2, 1 + sizeDelta)
      const tracking = v('tracking') * inv * 0.08
      const blur = low ? 0 : Math.min(8, Math.abs(v('soft')) * inv * 0.22)
      const jitter = v('scramble') && p < 0.85 ? Math.sin(p * 74) * 5 * inv : 0

      if (isMask) {
        const insetBottom = Math.round(inv * 100)
        box!.style.clipPath = `inset(0 0 ${insetBottom}% 0)`
        box!.style.transform = `translate3d(0,${(inv * 18).toFixed(1)}px,0)`
        box!.style.opacity = '1'
        box!.style.filter = 'none'
        box!.style.letterSpacing = ''
      } else if (isWords && lineEls.length > 1) {
        box!.style.clipPath = ''
        box!.style.transform = ''
        box!.style.opacity = '1'
        box!.style.filter = 'none'
        box!.style.letterSpacing = tracking ? tracking.toFixed(1) + 'px' : ''
        lineEls.forEach((el, idx) => {
          const local = item.name === 'Beat-Synced Word Reveal' ? Number(p >= idx / lineEls.length) : clamp((p - idx * 0.16) / 0.62)
          const le = ease(local, 'Custom', settings.curve)
          const li = 1 - le
          el.style.opacity = String(clamp(le * 1.15, 0, 1))
          el.style.transform = `translate3d(${(v('slide') * li * 0.25).toFixed(1)}px,${(v('rise') * li * 0.45).toFixed(1)}px,0) scale(${(1 + ((v('size') ? v('size') - 100 : -15) / 100) * li).toFixed(2)})`
        })
      } else {
        lineEls.forEach((el) => {
          el.style.opacity = ''
          el.style.transform = ''
        })
        box!.style.clipPath = ''
        box!.style.opacity = String(clamp(0.05 + e * 0.95, 0, 1))
        box!.style.transform = `translate3d(${(slide + jitter).toFixed(1)}px,${rise.toFixed(1)}px,0) rotate(${angle.toFixed(1)}deg) scale(${sx.toFixed(2)},${sy.toFixed(2)})`
        box!.style.letterSpacing = tracking ? `${tracking.toFixed(1)}px` : ''
        box!.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : 'none'
      }
    }

    if (!playing || !prefs.previews) {
      paint(1)
      return
    }
    if (prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
      paint(1)
      return
    }

    paint(settings.reverse ? 1 : 0)
    const frames = durationOverride ?? settings.frames
    const animMs = frames * frameMs()
    const holdMs = 450
    const totalMs = animMs + holdMs
    const t0 = performance.now()
    let raf = 0
    let last = -Infinity
    let prevP = -1
    let stopped = false

    function stop() {
      stopped = true
      cancelAnimationFrame(raf)
    }
    function tick(now: number) {
      if (stopped || document.hidden) return
      if (now - last >= (low ? 65 : 16)) {
        const elapsed = (now - t0) % totalMs
        const p = clamp(elapsed / animMs)
        const nextP = settings.reverse ? 1 - p : p
        if (nextP !== prevP) {
          paint(nextP)
          prevP = nextP
        }
        last = now
      }
      raf = requestAnimationFrame(tick)
    }

    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    obs.observe(stage)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    raf = requestAnimationFrame(tick)
    return () => {
      stop()
      obs.disconnect()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [item.id, playing, settings, durationOverride, low])

  return (
    <div ref={stageRef} class={'mk-stage mk-stage-text mk-tv-' + spec.variant}>
      <div
        ref={contentRef}
        class="mk-tcontent"
        style={spec.accent ? ({ '--t-accent': spec.accent } as Record<string, string>) : undefined}
      >
        {!profile?.typography && spec.kicker && <span class="mk-tkicker">{spec.kicker}</span>}
        {spec.lines.map((line,i) => (
          <span class="mk-tline" style={profile?.typography ? {fontSize:Math.min(13,(spec.variant==='cinematic'?96:128)/line.length)+'cqw'} : undefined}>
            {profile?.typography?parts[i].map(word=>word.trim()||settings.grouping==='Characters'?<span class="mk-unit" data-word={word}>{word===' '?'\u00a0':word}</span>:word):line}
          </span>
        ))}
        {!profile?.typography && spec.sub && <span class="mk-tsub">{spec.sub}</span>}
      </div>
    </div>
  )
}

function ShapePreview({ item, playing, frames }: { item: CatalogItem; playing: boolean; frames: number }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const kind = item.shapeKind || 'circle'
  const low = prefs.performance === 'Eco'

  useLayoutEffect(() => {
    const stage = stageRef.current
    const svg = svgRef.current
    if (!stage || !svg) return
    const drawEls = Array.from(svg.querySelectorAll<SVGGeometryElement>('.mk-draw'))
    const lengths = drawEls.map((el) => (el.getTotalLength ? el.getTotalLength() : 200))

    function paint(p: number) {
      const e = ease(p, 'Custom', [.26,0,.28,1])
      drawEls.forEach((el, idx) => {
        const len = lengths[idx]
        const local = e
        el.style.strokeDasharray = String(len)
        el.style.strokeDashoffset = String(len * (1 - local))
      })

    }

    if (!playing || !prefs.previews || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
      paint(1)
      return
    }
    const t0 = performance.now()
    const totalMs = frames * frameMs() / 0.72
    let raf = 0
    let last = -Infinity
    let prevP = -1
    let stopped = false
    function stop() {
      stopped = true
      cancelAnimationFrame(raf)
    }
    function tick(now: number) {
      if (stopped || document.hidden) return
      if (now - last >= (low ? 65 : 16)) {
        const elapsed = (now - t0) % totalMs
        const p = clamp(elapsed / (totalMs * 0.72))
        if (p !== prevP) {
          paint(p)
          prevP = p
        }
        last = now
      }
      raf = requestAnimationFrame(tick)
    }
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    obs.observe(stage)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    raf = requestAnimationFrame(tick)
    return () => {
      stop()
      obs.disconnect()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [item.id, playing, low, frames])

  return (
    <div ref={stageRef} class="mk-stage mk-stage-shape">
      <svg ref={svgRef} viewBox="0 0 160 90" width="100%" height="100%" fill="none" aria-hidden="true">
        {strokes[kind]?.map(points => (
          <polyline class="mk-draw" points={points.map(p => p.join(',')).join(' ')}
            stroke="#f7fbff" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" />
        ))}
        {kind === 'circle' && (
          <>
            <circle class="mk-draw" cx="80" cy="45" r="24" stroke="#e5e5e5" stroke-width="2.5" />
            <circle class="mk-draw" cx="80" cy="45" r="32" stroke="#4285f4" stroke-width="1.4" opacity="0.7" />
          </>
        )}
        {kind === 'ring' && (
          <>
            <ellipse class="mk-draw" cx="80" cy="45" rx="38" ry="15" transform="rotate(-14 80 45)" stroke="#f5a623" stroke-width="2.2" />
            <circle class="mk-draw" cx="80" cy="45" r="14" stroke="#e5e5e5" stroke-width="2" />
          </>
        )}
        {kind === 'burst' && (
          <g stroke="#e5e5e5" stroke-width="2" stroke-linecap="round">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180
              return (
                <line
                  class="mk-draw"
                  x1={80 + Math.cos(rad) * 14}
                  y1={45 + Math.sin(rad) * 14}
                  x2={80 + Math.cos(rad) * 30}
                  y2={45 + Math.sin(rad) * 30}
                  stroke={deg % 90 === 0 ? '#4285f4' : '#e5e5e5'}
                />
              )
            })}
          </g>
        )}
        {kind === 'arrow' && (
          <g stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path class="mk-draw" d="M36 45H122" stroke="#e5e5e5" />
            <path class="mk-draw" d="M104 31L122 45L104 59" stroke="#4285f4" />
          </g>
        )}
        {kind === 'swipe' && (
          <g stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path class="mk-draw" d="M40 33L58 45L40 57" stroke="#5a6575" />
            <path class="mk-draw" d="M68 33L86 45L68 57" stroke="#e5e5e5" />
            <path class="mk-draw" d="M96 33L114 45L96 57" stroke="#4285f4" />
          </g>
        )}
        {kind === 'curved' && (
          <g stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path class="mk-draw" d="M36 62C46 28 96 24 120 42" stroke="#e5e5e5" />
            <path class="mk-draw" d="M108 32L122 43L106 49" stroke="#f5a623" />
          </g>
        )}
        {kind === 'line' && (
          <g stroke-linecap="round">
            <path class="mk-draw" d="M28 50H132" stroke="#e5e5e5" stroke-width="3" />
            <path class="mk-draw" d="M28 58H96" stroke="#4285f4" stroke-width="1.8" />
          </g>
        )}
        {kind === 'slash' && (
          <g stroke-linecap="round">
            <path class="mk-draw" d="M44 70L116 20" stroke="#e5e5e5" stroke-width="3" />
            <path class="mk-draw" d="M58 72L122 28" stroke="#f5a623" stroke-width="1.6" />
          </g>
        )}
        {kind === 'bracket' && (
          <g stroke="#e5e5e5" stroke-width="2.4" stroke-linecap="square">
            <path class="mk-draw" d="M48 24H34V66H48" />
            <path class="mk-draw" d="M112 24H126V66H112" stroke="#4285f4" />
          </g>
        )}
        {(kind === 'rect' || kind === 'frame') && (
          <g>
            <rect class="mk-draw" x="38" y="24" width="84" height="42" rx="2" stroke="#e5e5e5" stroke-width="2.2" />
            {kind === 'frame' && <rect class="mk-draw" x="45" y="30" width="70" height="30" rx="1" stroke="#4285f4" stroke-width="1.3" />}
          </g>
        )}
        {kind === 'diamond' && (
          <path class="mk-draw" d="M80 16L114 45L80 74L46 45Z" stroke="#f5a623" stroke-width="2.3" />
        )}
        {kind === 'highlight' && item.name === 'Focus Box' ? (
          <g>
            <rect class="mk-draw" x="34" y="22" width="92" height="46" rx="2" stroke="#4285f4" stroke-width="1.8" stroke-dasharray="6 4" />
            <circle class="mk-draw" cx="80" cy="45" r="8" stroke="#f5a623" stroke-width="2" />
          </g>
        ) : kind === 'highlight' ? (
          <g>
            <path class="mk-draw" d="M32 45H128" stroke="#f5a623" stroke-width="14" opacity="0.28" />
            <rect class="mk-draw" x="32" y="35" width="96" height="20" stroke="#f5a623" stroke-width="1.6" />
          </g>
        ) : null}
        {kind === 'callout' && item.name === 'Lower Third' ? (
          <g>
            <path class="mk-draw" d="M26 50V72" stroke="#f5a623" stroke-width="3.2" />
            <path class="mk-draw" d="M34 55H112" stroke="#e5e5e5" stroke-width="3.4" stroke-linecap="round" />
            <path class="mk-draw" d="M34 65H84" stroke="#8a96a6" stroke-width="2" stroke-linecap="round" />
          </g>
        ) : kind === 'callout' && item.name === 'Comment Bubble' ? (
          <g>
            <rect class="mk-draw" x="30" y="22" width="100" height="44" rx="10" stroke="#4285f4" stroke-width="2" />
            <circle class="mk-draw" cx="56" cy="44" r="3" fill="#e5e5e5" />
            <circle class="mk-draw" cx="80" cy="44" r="3" fill="#e5e5e5" />
            <circle class="mk-draw" cx="104" cy="44" r="3" fill="#e5e5e5" />
          </g>
        ) : kind === 'callout' ? (
          <g>
            <path class="mk-draw" d="M36 24H124V58H62L46 70V58H36Z" stroke="#e5e5e5" stroke-width="2" />
            <path class="mk-draw" d="M48 37H110M48 47H88" stroke="#4285f4" stroke-width="2" stroke-linecap="round" />
          </g>
        ) : null}
      </svg>
    </div>
  )
}

const waveBars = [18, 34, 24, 52, 68, 40, 28, 60, 76, 48, 30, 56, 70, 44, 26, 64, 50, 32, 46, 22]

function AudioPreview({ item, playing, settings }: { item: CatalogItem; playing: boolean; settings: Options }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<SVGLineElement>(null)
  const low = prefs.performance === 'Eco'
  const isBeat = item.source === 'beat'
  const { isFilter, envPath, gains } = useMemo(() => {
    const tracks = channels(settings)
    const values = tracks.volume || tracks.low || tracks.high || tracks.wet
    function level(t: number) {
      if (!values) return 1
      const v = sample(values, t, settings.curve)
      if (tracks.volume) return clamp(10 ** (v / 40))
      if (tracks.high) return clamp(1 - v / 4000)
      return clamp(v / (tracks.low ? 18000 : 100))
    }
    return {
      isFilter: !!(tracks.high || tracks.low),
      envPath: Array.from({length: 41}, (_,i) => (i ? 'L' : 'M') + (10+i*3.5) + ' ' + (74-50*level(i/40))).join(' '),
      gains: waveBars.map((_, i) => level(i / (waveBars.length - 1))),
    }
  }, [settings])

  useLayoutEffect(() => {
    const stage = stageRef.current
    const head = playheadRef.current
    if (!stage || !head) return
    if (!playing || !prefs.previews || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
      head.style.opacity = '0'
      head.style.transform = 'translateX(0px)'
      return
    }
    const t0 = performance.now()
    const totalMs = isBeat ? 1100 / prefs.speed : settings.frames * frameMs()
    let raf = 0
    let last = -Infinity
    let stopped = false
    head.style.opacity = '1'
    function stop() {
      stopped = true
      cancelAnimationFrame(raf)
    }
    function tick(now: number) {
      if (stopped || document.hidden) return
      if (now - last >= (low ? 65 : 16)) {
        const p = ((now - t0) % totalMs) / totalMs
        head!.style.transform = `translateX(${(p * 140).toFixed(1)}px)`
        last = now
      }
      raf = requestAnimationFrame(tick)
    }
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    obs.observe(stage)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    raf = requestAnimationFrame(tick)
    return () => {
      stop()
      obs.disconnect()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [item.id, playing, low, settings.frames])

  return (
    <div ref={stageRef} class="mk-stage mk-stage-audio">
      <svg viewBox="0 0 160 90" width="100%" height="100%" fill="none" aria-hidden="true">
        <line x1="8" y1="45" x2="152" y2="45" stroke="#222" stroke-width="1" />
        {waveBars.map((h, i) => {
          const x = 12 + i * 7
          const bh = Math.max(4, h * 0.68 * gains[i])
          const peak = isBeat && i % 4 === 1
          return (
            <rect
              x={x}
              y={45 - bh / 2}
              width="3.5"
              height={bh}
              rx="1"
              fill={peak ? '#f5a623' : isFilter ? '#5aa2f8' : '#7b8794'}
              opacity={peak ? '1' : '0.78'}
            />
          )
        })}
        {isBeat ? (
          item.beatOp === 'previous' ? (
            <g>
              <line x1="52" y1="14" x2="52" y2="76" stroke="#f5a623" stroke-width="1.6" />
              <path d="M98 34L74 45L98 56Z" fill="#e5e5e5" />
            </g>
          ) : item.beatOp === 'next' ? (
            <g>
              <line x1="108" y1="14" x2="108" y2="76" stroke="#f5a623" stroke-width="1.6" />
              <path d="M62 34L86 45L62 56Z" fill="#e5e5e5" />
            </g>
          ) : item.beatOp === 'clear' ? (
            <g>
              {[34, 78, 122].map((x) => (
                <line x1={x} y1="16" x2={x} y2="74" stroke="#666" stroke-width="1.2" stroke-dasharray="3 3" />
              ))}
              <path d="M68 33L92 57M92 33L68 57" stroke="#ef6b6b" stroke-width="2.4" stroke-linecap="round" />
            </g>
          ) : (
            [19, 47, 75, 103, 131].map((x) => (
              <g>
                <line x1={x} y1="12" x2={x} y2="78" stroke="#f5a623" stroke-width="1.2" stroke-dasharray="2 2" />
                <path d={`M${x - 3} 10H${x + 3}L${x} 16Z`} fill="#f5a623" />
              </g>
            ))
          )
        ) : (
          <path d={envPath} stroke="#4285f4" stroke-width="2" stroke-linecap="round" />
        )}
        <line ref={playheadRef} x1="10" y1="10" x2="10" y2="80" stroke="#e5e5e5" stroke-width="1.5" opacity="0" />
      </svg>
    </div>
  )
}

function GraphPreview({ item, playing }: { item: CatalogItem; playing: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const dotRef = useRef<SVGCircleElement>(null)
  const low = prefs.performance === 'Eco'
  const { curve, mode, pts } = useMemo(() => {
    const saved = item.savedRecipe?.actions[0]?.params
    const c: Curve = saved ? [+saved.X1 || 0.25, +saved.Y1 || 0.1, +saved.X2 || 0.25, +saved.Y2 || 1] : [0.25, 0.1, 0.25, 1]
    const m = saved ? String(saved.ease || 'Custom') : 'Smooth'
    const p = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40
      return `${(16 + t * 128).toFixed(1)},${(74 - ease(t, m, c) * 56).toFixed(1)}`
    }).join(' ')
    return { curve: c, mode: m, pts: p }
  }, [item.id, item.savedRecipe])

  useLayoutEffect(() => {
    const stage = stageRef.current
    const dot = dotRef.current
    if (!stage || !dot) return
    if (!playing || !prefs.previews || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) {
      dot.setAttribute('cx', '16')
      dot.setAttribute('cy', '74')
      return
    }
    const t0 = performance.now()
    const totalMs = 1000 / prefs.speed
    let raf = 0
    let last = -Infinity
    let stopped = false
    function stop() {
      stopped = true
      cancelAnimationFrame(raf)
    }
    function tick(now: number) {
      if (stopped || document.hidden) return
      if (now - last >= (low ? 65 : 16)) {
        const t = ((now - t0) % totalMs) / totalMs
        dot!.setAttribute('cx', (16 + t * 128).toFixed(1))
        dot!.setAttribute('cy', (74 - ease(t, mode, curve) * 56).toFixed(1))
        last = now
      }
      raf = requestAnimationFrame(tick)
    }
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop()
    })
    obs.observe(stage)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    raf = requestAnimationFrame(tick)
    return () => {
      stop()
      obs.disconnect()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [item.id, playing, low])

  return (
    <div ref={stageRef} class="mk-stage mk-stage-graph">
      <svg viewBox="0 0 160 90" width="100%" height="100%" fill="none" aria-hidden="true">
        <path d="M16 18V74H144" stroke="#2a2a2a" stroke-width="1" />
        <line x1="16" y1="74" x2="144" y2="18" stroke="#282828" stroke-dasharray="3 3" />
        <polyline points={pts} stroke="#4285f4" stroke-width="2.2" fill="none" />
        <circle ref={dotRef} cx="16" cy="74" r="3.5" fill="#e5e5e5" />
      </svg>
    </div>
  )
}

export function PresetStage({
  settings: edited,
  item,
  playing,
  durationOverride,
  strengthOverride,
}: {
  item: CatalogItem
  playing: boolean
  durationOverride?: number
  strengthOverride?: number
  settings?: Options
}) {
  playing = playing && prefs.previews
  const base = edited || (item.studioName ? getPresetOptions(item.studioName, item.name === 'Smooth Tracking Exit') : defaults('Smooth Zoom In'))
  const settings = useMemo(()=>durationOverride || strengthOverride ? { ...base, frames: durationOverride ?? base.frames, gain: base.gain * (strengthOverride ?? 100) / 100 } : base,
    [base,durationOverride,strengthOverride])
  if (item.kind === 'shape') return <ShapePreview item={item} playing={playing} frames={durationOverride ?? item.defaultFrames} />
  if (item.kind === 'audio') return <AudioPreview item={item} playing={playing} settings={settings} />
  if (item.kind === 'graph') return <GraphPreview item={item} playing={playing} />
  if (item.kind === 'text')
    return <TextPreview item={item} playing={playing} settings={settings} durationOverride={durationOverride} />
  return (
    <ImagePreview
      item={item}
      playing={playing}
      settings={settings}
    />
  )
}

export function PresetCard({
  item,
  playing,
  selected,
  fav,
  unavailable,
  durationOverride,
  strengthOverride,
  onHover,
  onLeave,
  onApply,
  onEdit,
  onFav,
}: {
  item: CatalogItem
  playing: boolean
  selected: boolean
  fav: boolean
  unavailable: boolean
  durationOverride?: number
  strengthOverride?: number
  onHover: () => void
  onLeave: () => void
  onApply: () => void
  onEdit: () => void
  onFav: () => void
}) {
  return (
    <div
      class={'mk-card' + (selected ? ' is-selected' : '') + (playing ? ' is-playing' : '') + (unavailable ? ' is-unavailable' : '')}
      role="button"
      tabIndex={0}
      data-preset={item.id}
      data-playing={playing ? '1' : '0'}
      aria-label={item.name + (unavailable ? ' (plugin unavailable)' : '')}
      title={item.name === 'Cut Pulse' ? 'Select two touching clips for automatic cut alignment, or one layer for normal placement' : item.name + ' · Click to apply · Right-click to edit'}
      onPointerEnter={onHover}
      onPointerLeave={onLeave}
      onFocus={onHover}
      onBlur={onLeave}
      onClick={onApply}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || e.repeat) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onApply()
        } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault()
          onEdit()
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        onEdit()
      }}
    >
      <PresetStage
        item={item}
        playing={playing}
        durationOverride={durationOverride}
        strengthOverride={strengthOverride}
      />
      <div class="mk-card-foot">
        <TypeGlyph kind={item.kind} />
        <span class="mk-card-title">{item.name}</span>
        {item.provider && (
          <span class="mk-provider" title={item.provider === 'S' ? 'Sapphire plugin' : item.provider === 'BCC' ? 'Continuum plugin' : 'Deep Glow plugin'}>
            {item.provider}
          </span>
        )}
        <button
          type="button"
          class={'mk-star' + (fav ? ' is-fav' : '')}
          aria-label={(fav ? 'Unfavorite ' : 'Favorite ') + item.name}
          aria-pressed={fav}
          title={fav ? 'Remove from Favorites' : 'Add to Favorites'}
          onClick={(e) => {
            e.stopPropagation()
            onFav()
          }}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill={fav ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.35" aria-hidden="true">
            <path d="M8 1.6l1.95 3.95 4.35.63-3.15 3.07.74 4.33L8 11.53 4.11 13.58l.74-4.33L1.7 6.18l4.35-.63Z" />
          </svg>
        </button>
      </div>
    </div>
  )
}
