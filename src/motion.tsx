import { trimPlan } from '../hosts/cep/editing.ts'
import { Figma } from './figma.tsx'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Curve } from './contracts.ts'
import { anchors, commands, named, num } from './core.ts'
import { clamp, curves, curveFamilies,graphPreview, ease, easings, random } from './math.ts'
import { capability } from './capabilities.ts'
import { ownerCandidate, go, toggle, native, draw, open, params, prefs, state as s, update } from './state.ts'
import { B, Fields, NumberBox, Section, Select, Text } from './ui.tsx'
import { Player } from './player.tsx'
import { photo } from './mock.ts'
const keys = ['X1', 'Y1', 'X2', 'Y2']
const miniatures=Object.fromEntries(easings.map(n=>[n,Array.from({length:41},(_,i)=>i+','+(26-ease(i/40,n)*20)).join(' ')]))
let clipboard = ''
function Families({seconds,choose}:{seconds:number;choose:(curve:Curve)=>void}){
  const [query,search]=useState(''),[family,select]=useState('Slow drift')
  const names=[...Object.keys(curveFamilies),'Double hit','Damped settle','Stepped hold'].filter(n=>n.toLowerCase().includes(query.toLowerCase()))
  const name=names.includes(family)?family:names[0]
  const preview=name?graphPreview(name,seconds,1):null
  return <details><summary>Curve families</summary><div class="stack pad">
    <Text label="Find curve family" value={query} on={search}/>
    {preview?<><Select label="Family" items={names} value={name} on={select}/>
      <svg class="samples" viewBox="0 0 160 70" role="img" aria-label={name+' value against time'}>
      <polyline fill="none" stroke="currentColor" stroke-width="2" points={preview.points.map(p=>(4+p.seconds/seconds*152)+','+(56-p.value*44)).join(' ')}/></svg>
      <small>{preview.addedKeys?'Sample plan · '+preview.addedKeys+' interior keys · preview only':'Cubic · 0 additional keys'} · {seconds.toFixed(2)} s</small>
      {curveFamilies[name]&&<B on={()=>choose(curveFamilies[name])}>Use these handles</B>}
    </>:<small>No matching curve families</small>}
  </div></details>
}
export function CurveEditor({ compact = false }: { compact?: boolean }) {
  const p = params('Curve editor'),
    c = keys.map((k) => +p[k]) as Curve
  const mode = String(p.ease),
    procedural = ['Spring', 'Bounce', 'Elastic'].includes(mode)
  const [value, set] = useState(''),
    drag = useRef(-1),frame=useRef(0)
  const track=useRef<SVGSVGElement|null>(null)
  const heldScale=useRef(0)
  const gesture=useRef({id:-1,x:0,y:0,a:0,b:0,width:1,height:1})
  useEffect(()=>{
    function move(e: MouseEvent) {
      const svg=track.current, i=drag.current
      if(!svg || i<0)return
      const g=gesture.current
      if('pointerId' in e && e.pointerId!==g.id)return
      if(e.buttons===0){finish();return}
      // Freeze SVG units on press so a dock redraw cannot shift the grab point.
      const x=clamp(g.a+(e.clientX-g.x)/g.width)
      const y=clamp(g.b-(e.clientY-g.y)/g.height,-1,2)
      p[keys[i]]=+x.toFixed(3)
      p[keys[i+1]]=+y.toFixed(3)
      p.ease='Custom'
      // Keep the moving path independent of host redraws and the preview player.
      if(!frame.current)frame.current=requestAnimationFrame(()=>{
        frame.current=0
        const [a,b,u,v]=keys.map(k=>Number(p[k]))
        const cy=(n:number)=>100+(.5-n)*heldScale.current
        const handle=svg.querySelectorAll('.handle')[i/2]
        const px=20+260*Number(p[keys[i]]),py=cy(Number(p[keys[i+1]]))
        handle.setAttribute('cx',String(px))
        handle.setAttribute('cy',String(py))
        handle.previousElementSibling?.setAttribute('d','M'+(i?280:20)+' '+cy(i?1:0)+'L'+px+' '+py)
        svg.querySelector('.curve-line')?.setAttribute('d',
          'M20 '+cy(0)+'C'+(20+260*a)+' '+cy(b)+' '+(20+260*u)+' '+cy(v)+' 280 '+cy(1))
      })
    }
    function hidden(){if(document.hidden)finish()}
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('pointermove',move,true)
    window.addEventListener('mousemove',move,true)
    window.addEventListener('mouseup',finish,true)
    window.addEventListener('pointerup',finish,true)
    window.addEventListener('pointercancel',finish,true)
    window.addEventListener('blur',finish)
    return ()=>{
      document.removeEventListener('visibilitychange',hidden)
      window.removeEventListener('pointermove',move,true)
      window.removeEventListener('mousemove',move,true)
      window.removeEventListener('mouseup',finish,true)
      window.removeEventListener('pointerup',finish,true)
      window.removeEventListener('pointercancel',finish,true)
      window.removeEventListener('blur',finish)
      cancelAnimationFrame(frame.current)
    }
  },[p])
  const draft=useRef('')
  function persistCurve(){
    const raw=JSON.stringify(p)
    if(draft.current!==raw){
      try{sessionStorage.setItem('motionkit.curve.draft',raw);draft.current=raw}catch{}
    }
  }
  useEffect(()=>{if(drag.current<0)persistCurve()})
  function finish(e?:Event){
    if(e && 'pointerId' in e && e.pointerId!==gesture.current.id)return
    if(drag.current<0)return
    drag.current=-1
    const svg=track.current,id=gesture.current.id
    track.current=null
    if(id>=0 && svg?.hasPointerCapture?.(id))svg.releasePointerCapture(id)
    cancelAnimationFrame(frame.current)
    frame.current=0
    persistCurve()
    draw()
  }
  function put(a: number[], name = 'Custom') {
    keys.forEach((k, i) => (p[k] = +a[i].toFixed(3)))
    p.ease = name
    draw()
  }
  function point(i: number, x: number, y: number) {
    c[i] = clamp(x)
    c[i + 1] = clamp(y, -1, 2)
    put(c)
  }
  const scale = drag.current >= 0 ? heldScale.current : 78 / Math.max(0.5, Math.abs(c[1] - 0.5), Math.abs(c[3] - 0.5))
  const y = (n: number) => 100 + (0.5 - n) * scale
  function at(t: number) {
    return p.reverse === 'On' ? 1 - ease(1 - t, mode, c) : ease(t, mode, c)
  }
  const values = Array.from({length:101},(_,i)=>at(i/100))
  const path = values.map((value,i)=>(i?'L':'M')+(20+i*2.6)+' '+y(value)).join('')
  const speeds = values.slice(1).map((value,i)=>100*(value-values[i]))
  const peak = Math.max(1,...speeds),low = Math.min(0,...speeds)
  const speedY = (v:number)=>6+80*(peak-v)/(peak-low)
  const reversed = p.reverse === 'On'
  function begin(e: MouseEvent & {currentTarget: SVGSVGElement}) {
    if(e.button!==0 || procedural || drag.current>=0)return
    e.preventDefault()
    const svg=e.currentTarget
    const handles=svg.querySelectorAll<SVGCircleElement>('.handle')
    const distance=(el:SVGCircleElement)=>{
      const r=el.getBoundingClientRect()
      return Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)
    }
    const nearest=distance(handles[0])<=distance(handles[1])?0:1
    const matrix=svg.getScreenCTM()
    if(!matrix?.a || !matrix.d)return
    const id='pointerId' in e?Number(e.pointerId):-1
    const grabbed=distance(handles[nearest])<=18
    gesture.current={id,x:e.clientX,y:e.clientY,
      a:grabbed?c[nearest*2]:((e.clientX-matrix.e)/matrix.a-20)/260,
      b:grabbed?c[nearest*2+1]:.5+(100-(e.clientY-matrix.f)/matrix.d)/scale,
      width:260*matrix.a,height:scale*matrix.d}
    track.current=svg
    heldScale.current=scale
    drag.current=nearest*2
    handles[nearest].focus({preventScroll:true})
    // Some CEP builds reject capture. Window mouse events remain the fallback.
    if(id>=0)try{svg.setPointerCapture(id)}catch{}
  }
  const graph = (t: number, pos: number) => (
    <svg
      class="graph"
      viewBox="0 0 300 200"
      preserveAspectRatio="none"
      onPointerDown={begin}
      onMouseDown={begin}
      onLostPointerCapture={finish}
    >
      <g stroke="#343434">
        {Array.from({ length: 11 }, (_, i) => (
          <path d={'M' + (20 + i * 26) + ' 0v200 M20 ' + i * 20 + 'h260'} />
        ))}
      </g>
      <path d={'M20 ' + y(0) + ' L280 ' + y(1)} stroke="#555" stroke-dasharray="4 4" />
      <path
        class="curve-line" d={path}
        stroke="var(--accent)"
        fill="none"
        stroke-width="2.4"
        vector-effect="non-scaling-stroke"
      />
      {[0, 2].map((i) => (
        <g>
          <circle cx={i ? 280 : 20} cy={y(i ? 1 : 0)} r="4" fill="white" />
          {!procedural && (
            <>
              <path
                d={
                  'M' +
                  (i ? 280 : 20) +
                  ' ' +
                  y(i ? 1 : 0) +
                  'L' +
                  (20 + 260 * c[i]) +
                  ' ' +
                  y(c[i + 1])
                }
                stroke="#99b6ea"
                stroke-width="1.5"
              />
              <circle
                class="handle"
                tabindex={0}
                role="slider"
                aria-label={i ? 'End handle' : 'Start handle'}
                aria-valuenow={c[i]}
                aria-valuetext={c.slice(i, i + 2).join(', ')}
                aria-valuemax={1}
                cx={20 + 260 * c[i]}
                cy={y(c[i + 1])}
                r={compact ? 12 : 9}
                fill="#191919"
                stroke="var(--info)"
                stroke-width="3"
                onKeyDown={(e) => {
                  if (e.key.startsWith('Arrow')) {
                    e.preventDefault()
                    const d = e.shiftKey ? 0.1 : 0.01
                    point(
                      i,
                      c[i] + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0),
                      c[i + 1] + (e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0),
                    )
                  }
                }}
              />
            </>
          )}
        </g>
      ))}
      <circle cx={20 + t * 260} cy={y(pos)} r="5" fill="var(--accent)" />
    </svg>
  )
  if (compact) return procedural ? <B on={()=>put(c)}>Edit cubic handles</B> : graph(0, at(0))
  return (
    <div class="split">
      <div class="pad stack">
        <div class="row curve-title">
          <h1>Value · time</h1>
          {procedural && <B on={()=>put(c)}>Edit cubic</B>}
          <B
            i="Reverse"
            active={reversed}
            t="Reverse curve"
            on={() => {
              if (procedural) p.reverse = reversed ? 'Off' : 'On'
              else put([1 - c[2], 1 - c[3], 1 - c[0], 1 - c[1]])
              draw()
            }}
          />
          <B
            i="Reset"
            t="Reset curve"
            on={() => {
              Object.assign(p, named('Curve editor').defaults);s.side='Both'
              draw()
            }}
          />
        </div>
        <Player
          duration={+p.duration}
          scene={(time) => {
            const t = time / +p.duration,
              pos = at(t)
            return (
              <>
                {graph(t, pos)}
                <div class="rail">
                  <i style={{ left: clamp(pos / 3 + 1 / 3) * 100 + '%' }} />
                </div>
              </>
            )
          }}
        />
        <div class="row">
          <small class="grow">{procedural ? 'Procedural · ' + mode : 'Cubic Bézier'}</small>
          <NumberBox
            f={named('Curve editor').fields.duration}
            value={+p.duration}
            on={(v) => {
              p.duration = v
              draw()
            }}
          />
        </div>
      </div>
      <div>
        {native && (
          <>
            <B
              disabled={!native.context.curve}
              on={() => {
                p.reverse = 'Off'
                put(native!.context.curve!)
              }}
            >
              Read selected easing
            </B>
            <small>
              Select two adjacent scalar keys to read. Apply uses selected intervals. Spring, Elastic
              and Bounce insert sampled keys. Zero handles clamp to 0.1%.
            </small>
          </>
        )}
        {s.activeRecipe&&<B on={()=>go('Edit')}>Return to {s.activeRecipe}</B>}
        {!procedural && <details><summary>Speed graph &amp; influence</summary>
          <svg viewBox="0 0 260 92" class="velocity" aria-label="Normalized velocity over time">
            <path d={'M0 '+speedY(0)+'H260'} stroke="var(--sub)"/>
            <polyline fill="none" stroke="var(--accent)" stroke-width="1.8"
              points={speeds.map((v,i)=>i*260/99+','+speedY(v)).join(' ')}/>
          </svg>
          <small>Peak velocity {peak.toFixed(2)}× the interval average</small>
          {[0,2].map(i=>{
            const x=Math.max(.001,i?1-c[2]:c[0]),y=i?1-c[3]:c[1],side=i?'Incoming':'Outgoing'
            return <div class="stack pad">
              <NumberBox f={num(side+' influence (%)',50,.1,100,.1)} value={100*x} on={v=>point(i,i?1-v/100:v/100,c[i+1])}/>
              <NumberBox f={num(side+' velocity',0,-1000,2000,.01)} value={+(y/x).toFixed(3)} on={v=>point(i,i?1-x:x,i?1-v*x:v*x)}/>
            </div>
          })}
          <B on={()=>put([c[0],c[1],1-c[0],1-c[1]])}>Mirror outgoing handle</B>
        </details>}
        <Section title="Easing">
          <Select label="Selected key sides" items={['Both','Incoming','Outgoing']} value={s.side} on={v=>{s.side=v;draw()}}/>
          {s.side!=='Both' && <small>{ownerCandidate?'Owner candidate':'Preview only'} · preserve the opposite key side. The graph approximates value over time.</small>}
          <Families seconds={Number(p.duration)} choose={a=>{p.reverse='Off';put(a)}}/>
          <div class="eases">
            {easings.map((n) => (
              <B
                active={mode === n}
                on={() => {
                  p.reverse = 'Off'
                  put(curves[n] || c, n)
                }}
              >
                <svg viewBox="0 0 40 30">
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    points={miniatures[n]}
                  />
                </svg>
                {n}
              </B>
            ))}
          </div>
          {!procedural && (
            <>
              <Fields
                fields={named('Curve editor').fields}
                p={p}
                skip={['ease', 'duration', 'reverse','side']}
                change={(k, v) => {
                  p[k] = v
                  p.ease = 'Custom'
                }}
              />
              <div class="fields">
                {[0, 2].map((i) => (
                  <NumberBox
                    f={num(i ? 'Out' : 'In', 65, 0, 100, 0.1, '%')}
                    value={+(100 * (i ? 1 - c[i] : c[i])).toFixed(2)}
                    on={(v) => point(i, i ? 1 - v / 100 : v / 100, c[i + 1])}
                  />
                ))}
              </div>
              <Text label="Curve values" placeholder={c.join(', ')} value={value} on={set} />
              <div class="wrap">
                <B
                  i="Copy"
                  on={async () => {
                    clipboard = c.join(', ')
                    set(clipboard)
                    try {
                      await navigator.clipboard.writeText(clipboard)
                      update('Copied curve')
                    } catch {
                      update('Copied inside MotionKit')
                    }
                  }}
                >
                  Copy curve
                </B>
                <B
                  on={() => {
                    const raw = (value || clipboard).split(','),
                      a = raw.map(Number)
                    if (
                      a.length !== 4 ||
                      raw.some(
                        (v, i) =>
                          !v.trim() ||
                          !Number.isFinite(a[i]) ||
                          a[i] !== clamp(a[i], i % 2 ? -1 : 0, i % 2 ? 2 : 1),
                      )
                    )
                      return update('Invalid curve · X 0–1, Y −1–2')
                    put(a)
                    set('')
                    update('Curve pasted')
                  }}
                >
                  Paste curve
                </B>
              </div>
            </>
          )}
          {prefs.saved
            .filter((x) => x.actions.length === 1 && x.actions[0].id === 'curve.curve-editor')
            .sort((a,b)=>Number(prefs.pins.includes(b.name))-Number(prefs.pins.includes(a.name)))
            .map(x=>{
              const saved=x.actions[0].params,mode=String(saved.ease),c=keys.map(k=>Number(saved[k])) as Curve
              const points=Array.from({length:33},(_,i)=>i+','+(24-20*ease(i/32,mode,c))).join(' ')
              return <div class="row"><B on={()=>{Object.assign(p,saved);s.side=String(saved.side||'Both');draw()}}>
                <svg width="36" height="26" viewBox="0 0 32 28"><polyline fill="none" stroke="currentColor" points={points}/></svg>{x.name}</B>
                <B i="Pin" t={'Favorite '+x.name} active={prefs.pins.includes(x.name)} on={()=>toggle(prefs.pins,x.name)}/></div>
            })}
        </Section>
      </div>
    </div>
  )
}
function TrimPreview() {
  const ctx=native?.context
  const spans=native?ctx?.spans||[]:[{id:1,index:1,name:'A',start:24,end:72,offset:17,protectedLayer:false},{id:2,index:2,name:'B',start:60,end:96,offset:60,protectedLayer:false}]
  const layers=spans.map(l=>({...l,source:l.id,in:l.start,out:l.end,start:l.offset,keys:[],references:[],hazards:l.protectedLayer?['protected layer']:[],footageOnly:false}))
  let plans:ReturnType<typeof trimPlan>=[],reason=''
  if(s.trim!=='Legacy'&&s.trim!=='Expand eligibility'){
    try{if(native&&(ctx?.issue||!ctx?.comp))throw Error(ctx?.issue||'Open a composition and refresh')
      plans=trimPlan({id:1,width:ctx?.comp?.width||1080,height:ctx?.comp?.height||1920,aspect:1,origin:0,
        fps:ctx?.comp?.fps||25,frames:ctx?.comp?Math.round(ctx.comp.duration*ctx.comp.fps):100,layers,names:[]},layers.map(l=>l.id),s.trim==='Grouped trim'?'group':'individual')
    }catch(e){reason=e instanceof Error?e.message:'Unavailable timing plan'}
  }
  return <>
    <Select label="Pre-compose mode" items={['Legacy','Grouped trim','Individual trim','Expand eligibility']} value={s.trim} on={v=>{s.trim=v;draw()}}/>
    {s.trim==='Expand eligibility'?<small>{ownerCandidate?'Apply checks the session receipt, source usage and unchanged wrapper before expanding in a duplicate parent.':'Ineligible · no verified wrapper provenance.'}</small>:s.trim!=='Legacy' && <div class="stack">
      <small>{native?'Selected layer timing':'Demo timing'} · end frames exclusive</small>
      {reason && <span>{reason}</span>}
      {plans.map(plan=><div class="stack interval"><strong>{plan.name} [{plan.start}, {plan.end})</strong>
        <span>{plan.duration} frames · stack position {plan.index}</span>
        {plan.children.map(l=>{const original=spans.find(v=>v.id===l.id)!
          return <small>{original.name} [{original.start}, {original.end}) → child [{l.in}, {l.out}) · source offset {l.start}</small>})}
      </div>)}
      <small>{ownerCandidate?'Apply checks dependencies and verifies source offsets.':'Timing plan only. Existing comp names and external dependencies require host preflight.'}</small>
    </div>}
  </>
}
function Quick({ name }: { name: string }) {
  const p = params(name),
    c = named(name)
  return (
    <div class="split">
      <div class="pad stack">
        <h1>{name}</h1>
        <Player
          duration={name === 'Layer stagger' ? +p.duration * 4 : name === 'Trim' ? +p.duration : 3}
          identity={name}
          scene={(t) => (
            <div class="stage">
              {[0, 1, 2, 3].map((i) => {
                let x = 16 + 23 * i,
                  y = 50,
                  r = 0,
                  scale = 1,
                  a = 1,
                  flip = '',
                  filter = '',
                  ax = 50,
                  ay = 50
                const j = anchors.indexOf(String(p.anchor))
                switch (name) {
                  case 'Anchor point':
                    ax = (j % 3) * 50
                    ay = Math.floor(j / 3) * 50
                    r = 30 * Math.sin(t * 3)
                    break
                  case 'Align':
                    x = 17 + (j % 3) * 33 + i * 2
                    y = 24 + Math.floor(j / 3) * 26 + i * 2
                    break
                  case 'Distribute':
                    if (p.axis === 'Vertical') {
                      x = 50
                      y = 15 + i * 23
                      scale = 0.6
                    }
                    break
                  case 'Fit and fill':
                    a = +!i
                    x = 50
                    break
                  case 'Layer stagger':
                    a = clamp(t / +p.duration - i)
                    y += 30 * (1 - a)
                    break
                  case 'Reverse order':
                    if (p.order === 'Descending') x = 85 - 23 * i
                    break
                  case 'Randomise':
                    r = (random(+p.seed, i) - 0.5) * +p.amount
                    y += r * 0.7
                    break
                  case 'Rotation':
                    r = +p.angle
                    break
                  case 'Flip':
                    flip = p.axis === 'Vertical' ? 'scaleY(-1)' : 'scaleX(-1)'
                    break
                  case 'Null controller':
                    x += +p.x - 50
                    y = +p.y
                    break
                  case 'Precompose':
                    scale = 0.8
                    break
                  case 'Freeze frame':
                    y += Math.sin(+p.frame / 15) * 22
                    break
                  case 'Trim':
                    y += Math.sin((t + +p.start) * 3) * 22
                    break
                  case 'Loop':
                    y += Math.sin((t / 3) * Math.PI * 2 * +p.count) * 22
                    break
                  case 'Motion blur':
                    filter = 'blur(' + Number(p.amount) / 18 + 'px)'
                    break
                  case 'Match transform':
                    x = +p.x + i * 3
                    y = +p.y + i * 3
                    break
                  case 'Keyframe utilities':
                    y = 75 - 50 * (p.mode === 'Hold' ? Math.floor(t * 2) / 6 : ease(t / 3, String(p.mode)))
                }
                return (
                  <div
                    class="layer"
                    style={{
                      ...(name === 'Fit and fill' ? { width: '100%', height: '100%' } : {}),
                      left: x + '%',
                      top: y + '%',
                      opacity: a,
                      filter,
                      transformOrigin: ax + '% ' + ay + '%',
                      transform: 'translate(-50%,-50%) rotate(' + r + 'deg) scale(' + scale + ') ' + flip,
                    }}
                  >
                    <img
                      src={photo(i)}
                      alt=""
                      style={{ objectFit: p.fit === 'Fit' ? 'contain' : 'cover' }}
                    />
                    <span>{i + 1}</span>
                    {j >= 0 && <i style={{ left: ax + '%', top: ay + '%' }} />}
                  </div>
                )
              })}
              {p.name && <strong>{p.name}</strong>}
            </div>
          )}
        />
      </div>
      <Section title="Parameters">
        {name==='Precompose' && <TrimPreview/>}
        {name === 'Anchor point' ? (
          <div class="anchors">
            {anchors.map((n) => (
              <B
                t={n}
                active={p.anchor === n}
                on={() => {
                  p.anchor = n
                  draw()
                }}
              >
                •
              </B>
            ))}
          </div>
        ) : (
          <Fields fields={c.fields} p={p} />
        )}
        <small>{native ? capability(c, 'AE').limit : c.effects}</small>
      </Section>
    </div>
  )
}
export function Motion() {
  return (
    <>
      <div class="pad stack studio">
        {s.studio === 'Motion' && (
          <Select
            label="Motion tool"
            items={commands.filter((c) => ['Motion', 'Curve'].includes(c.category)).map((c) => c.name)}
            value={s.motion}
            on={open}
          />
        )}
      </div>
      {s.studio === 'Figma' ? (
        <Figma />
      ) : s.motion === 'Curve editor' ? (
        <CurveEditor />
      ) : (
        <Quick name={s.motion} />
      )}
    </>
  )
}
