import {useEffect,useRef,useState} from 'preact/hooks'
import {num} from './core.ts'
import {curves,clamp} from './math.ts'
import {channels,defaults,placement,sample,pluginId,studio,studioPacket,type Options} from './studio.ts'
import {native,ownerCandidate,state,prefs,params,go,update,draw,syncContext} from './state.ts'
import {B,NumberBox,Select,Text} from './ui.tsx'
import {request,running,type FileEntry} from './companion.ts'
import {beatSamples} from './rhythm.ts'
import {sampleStills as images} from './mock.ts'

const groups=[...new Set(Object.values(studio).map(r=>r.group))]
const options=new Map<string,Options>()
function option(name:string,exit=false){
  const key=name+(exit?'/out':'')
  if(!options.has(key))options.set(key,defaults(name))
  return options.get(key)!
}
export function collection(group:string){
  state.collection=group
  state.activeRecipe='';state.editExit=false
  go('Studio')
}
function gate(requireComp=true){
  return !native||!ownerCandidate?'Preview only · Apply requires the AE owner build':
    native.writing?'Working…':
    native.state==='Unsupported version'||native.state==='Host unavailable'?native.message||native.state:
    requireComp&&(!native.context.token||!native.context.comp)?'Open a composition in After Effects':''
}
function field(label:string,value:number,on:(n:number)=>void,min=0,max=100,step=1){
  return <NumberBox f={num(label,value,min,max,step)} value={value} on={on}/>
}
export function LayerTools(){
  const [center,setCenter]=useState('Selection'),[start,setStart]=useState('Layer In'),[duration,setDuration]=useState(0)
  const [message,note]=useState('')
  const disabled=gate(false)
  function action(title:string,op:string){
    const needs=op!=='adjust'&&op!=='cursor'
    return <B disabled={!!disabled} t={disabled||title} on={async()=>{
      if(!(await syncContext(true))){note(native!.message||native!.state);return}
      const g=gate(true)
      if(g){note(g);return}
      if(needs&&!native!.context.selection.layers){note('Select layer(s) in After Effects');return}
      try{note(await native!.service('structure',op+'|'+duration,true))}catch(e){note(String(e))}
    }}>{title}</B>
  }
  return <div class="stack">
    <div class="directGrid">
      {action('Auto Null',center==='Selection'?'selection':'center')}
      {action('Adjustment Layer',start==='Layer In'?'adjust':'cursor')}
      {action('Precompose · Move All','move')}{action('Precompose · Leave Attributes','leave')}
      {action('Decompose','restore')}
    </div>
    <details><summary>Layer options</summary>
      <Select label="Null center" value={center} items={['Selection','Comp center']} on={setCenter}/>
      <Select label="Adjustment start" value={start} items={['Layer In','Playhead Start']} on={setStart}/>
      {field('Frames · 0 matches selection',duration,setDuration,0,3600)}
      <small>Decompose restores unchanged Move All footage wrappers from this session. The source comp stays in the project.</small>
    </details>
    {(disabled||message)&&<small role="status">{message||disabled}</small>}
  </div>
}
function Preview({name,playing,settings}:{name:string;playing:boolean;settings:Options}){
  const box=useRef<HTMLDivElement>(null),[notice,note]=useState('')
  const low=prefs.performance==='Eco'
  useEffect(()=>{
    const el=box.current!,shot=el.querySelector('img')!,tracks=channels({...settings,reverse:false},name)
    const {curve,frames,reverse}=settings
    const duration=1000*frames/(native?.context.comp?.fps||30)/prefs.speed
    const start=performance.now()
    let id=0,last=-Infinity,stopped=false
    function paint(t:number){
      const at=(key:string)=>tracks[key]?sample(tracks[key],reverse?1-t:t,curve,studio[name].times):0
      const index=t<.5?0:1
      if(shot.getAttribute('src')!==images[index])shot.src=images[index]
      const z=1+(at('z')+at('distance')+at('lens')*.4+at('chroma')*19)/100
      const angle=at('turn')+at('rotate')+at('twirl')*.42+settings.rotation*(reverse?1-t:t)
      const shake=at('wave')+at('warp')+at('shake')*24*Math.sin(t*at('frequency')*2)
      shot.style.transform='translate('+((at('x')+at('shift'))/9.6)+'%,'+at('y')/5.4+'%) rotate('+angle+'deg) scale('+
        (z+at('sx')/100)+','+(z+at('sy')/100)+') skewX('+shake*.23+'deg)'
      shot.style.filter='brightness('+Math.max(0,2**at('exposure')+at('glow')*.48+at('bccGlow')/95+at('light')*.4+at('rays')*.4+at('brightness')*.45+at('flicker')*Math.sin(t*34)-at('black')/100)+')'+
        (low?'':' blur('+Math.min(12,(at('blur')+at('bccBlur')+at('radial')+at('spin')+at('red')*.3+at('softness')*94+Number(settings.motionBlur)*32*Math.sin(t*Math.PI)*settings.blur)/6)+'px) hue-rotate('+(at('red')*2+at('rgb')*64+at('chroma')*40)+'deg)')
      shot.style.opacity=String(1-at('white')/100)
    }
    paint(playing?0:.34)
    if(!playing||prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden)return
    function stop(){stopped=true;cancelAnimationFrame(id)}
    function tick(now:number){
      if(stopped||document.hidden)return
      if(now-last>=(low?65:32)){
        const t=clamp((now-start)/duration)
        paint(t);last=now
        if(t===1)return
      }
      id=requestAnimationFrame(tick)
    }
    const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stop()})
    observer.observe(el)
    window.addEventListener('blur',stop)
    document.addEventListener('visibilitychange',stop)
    id=requestAnimationFrame(tick)
    return ()=>{stop();observer.disconnect();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)}
  },[name,playing,settings,low])
  async function replace(file:File|undefined,i:number){
    if(!file)return
    try{
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>8000000)throw Error()
      const bitmap=await createImageBitmap(file,{resizeWidth:640,resizeHeight:360})
      const canvas=document.createElement('canvas')
      canvas.width=640;canvas.height=360
      canvas.getContext('2d')!.drawImage(bitmap,0,0)
      bitmap.close()
      images[i]=canvas.toDataURL('image/jpeg',.85)
      note('Local still replaced for this session')
      draw()
    }catch{note('Choose a PNG, JPEG or WebP under 8 MB')}
  }
  return <div class="previewPair">
    <div ref={box} class="pairStage"><img src={images[0]} alt="Outgoing to incoming shot"/></div>
    <small>{name} · A → B · approximation</small>
    <details><summary>Replace local stills</summary>
      {['A','B'].map((v,i)=><label>{v}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>replace(e.currentTarget.files?.[0],i)}/></label>)}
      {notice}
    </details>
  </div>
}
function Beats(){
  const [s,set]=useState({scope:'Layer',area:'Entire layer',sensitivity:75,spacing:110,mode:'All detected beats',bass:false,offset:0,label:9,prefix:'Beat'})
  const [message,note]=useState(''),[progress,report]=useState(-1),cancel=useRef(false)
  useEffect(()=>()=>{cancel.current=true},[])
  const busy=progress>=0
  async function run(op:string){
    if(!native||busy)return
    let packet=op+'|'+s.scope
    try{
      if(!(await syncContext(true)))throw Error(native.message||native.state)
      if(gate(true))throw Error(gate(true))
      if(op==='detect'){
        const {token,audioPath}=native.context
        if(!audioPath)throw Error('Select one original, unstretched audio file in After Effects')
        cancel.current=false;report(0);note('Finding selected file…')
        const files=(await request<{assets:FileEntry[]}>('list')).assets
        const file=files.find(f=>f.path===audioPath)
        if(!file)throw Error('Choose the selected file’s folder in Media')
        if(cancel.current)return
        const response=await request('queue',{task:'Music',roles:'auto',ids:file.id})
        let job=response.ledger.jobs.at(-1)!
        if(job.source!==file.id||job.task!=='Music')throw Error('Job identity mismatch')
        const id=job.id
        while(running(job)){
          if(cancel.current){await request('cancel',{id});note('Cancelled');return}
          note('Detecting beats…');report(job.progress)
          await new Promise(resolve=>setTimeout(resolve,450))
          job=(await request('status')).ledger.jobs.find(j=>j.id===id)!
          if(!job||job.source!==file.id)throw Error('Job missing or source changed')
        }
        if(cancel.current){note('Cancelled');return}
        if(token!==native.context.token)throw Error('Selection changed during beat analysis')
        if(job.state!=='Completed')throw Error(job.detail||job.state)
        const beats=beatSamples(job,s.sensitivity,s.spacing,s.mode==='Strong beats only',s.bass)
        if(!beats.length){note('No beats at this sensitivity');return}
        packet+='|'+[s.area==='Work area'?'work':'all',s.label,s.offset,s.prefix.replace(/[|\r\n]/g,''),encodeURIComponent(audioPath),beats.join(',')].join('|')
      }
      note(await native.service('beats',packet,op!=='detect'))
    }catch(e){note(String(e))}finally{report(-1)}
  }
  return <div class="stack">
    <small>Pair the local companion in Media and choose the source folder. Select one music layer in After Effects.</small>
    <Select label="Markers" items={['Layer','Composition']} value={s.scope} on={scope=>set({...s,scope})}/>
    <Select label="Analyze" items={['Entire layer','Work area']} value={s.area} on={area=>set({...s,area})}/>
    <Select label="Peaks" items={['All detected beats','Strong beats only']} value={s.mode} on={mode=>set({...s,mode})}/>
    <label><input type="checkbox" checked={s.bass} onChange={()=>set({...s,bass:!s.bass})}/>Bass-focused</label>
    {field('Sensitivity',s.sensitivity,sensitivity=>set({...s,sensitivity}))}
    {field('Minimum spacing (ms)',s.spacing,spacing=>set({...s,spacing}),50,2000)}
    {field('Offset (ms)',s.offset,offset=>set({...s,offset}),-2000,2000)}
    {field('AE label color',s.label,label=>set({...s,label}),0,16)}
    <Text label="Marker prefix" value={s.prefix} max={40} on={prefix=>set({...s,prefix})}/>
    {busy?<><progress value={progress} max={100}/><B on={()=>{cancel.current=true}}>Cancel detection</B></>:
      <div class="directGrid">{['Detect Beats','Previous beat','Next beat','Clear MotionKit markers'].map((v,i)=>
        <B primary={!i} disabled={!!gate(false)} on={()=>run(['detect','previous','next','clear'][i])}>{v}</B>)}</div>}
    <small role="status">{message}</small>
  </div>
}

const labels:Record<string,string>={z:'Zoom Δ %',sx:'Width Δ %',sy:'Height Δ %',volume:'Level Δ dB',turn:'Rotation °',
  decay:'Reverb Decay',low:'Low pass Hz',high:'High pass Hz',distance:'Zoom Δ %',shutter:'Shutter frames',light:'Exposure',soft:'Text blur'}
export function Studio(){
  const group=state.collection,names=Object.keys(studio).filter(n=>studio[n].group===group)
  const [selected,select]=useState(state.activeRecipe),[exit,setExit]=useState(state.editExit),[hover,focus]=useState(''),[message,note]=useState('')
  const audio=group==='Audio',hit=group==='One Framers',text=group.endsWith('Typography')||group==='Subtitle Animation',plugin=group==='Plugins'
  const name=names.includes(selected)?selected:names[0],settings=option(name,text&&exit),view=hover||name
  const inspector=useRef<HTMLDivElement>(null)
  function edit(n:string){
    select(n)
    if(innerWidth<590)requestAnimationFrame(()=>inspector.current?.scrollIntoView({block:'start'}))
  }
  const anchor=placement.includes(prefs.placement)?prefs.placement:placement[0]
  const inventory=native?.context.effects||[]
  const disabled=gate(false)
  function change(p:Partial<Options>){
    options.set(name+(text&&exit?'/out':''),{...settings,...p})
    draw()
  }
  function available(n:string){
    return !plugin||inventory.filter(item=>item.matchName===pluginId(n)&&item.version).length===1
  }
  async function apply(n:string,reverse=option(n).reverse){
    select(n)
    if(text)setExit(reverse)
    if(disabled||!native){note(disabled||'Preview only');return}
    if(!(await syncContext(true))){note(native.message||native.state);return}
    const g=gate(true)||(!native.context.selection.layers?'Select a layer in After Effects':'')
    if(g||!available(n)){note(g||'Plugin not detected');return}
    try{
      const o={...option(n,text&&reverse),reverse}
      const comp=native.context.comp!
      note(await native.service('studio',studioPacket(n,o,anchor,comp.width/comp.height),true))
    }catch(e){note(String(e))}
  }
  function editCurve(){
    const p=params('Curve editor')
    if(['Spring','Elastic','Bounce'].includes(String(p.ease))){note('Choose cubic handles. Sampled curves require selected keys.');return}
    change({curve:[+p.X1,+p.Y1,+p.X2,+p.Y2]})
    note('Graph handles copied')
  }
  const variant=Object.keys(curves).find(k=>curves[k]===settings.curve)||'Custom'
  return <div class="pad stack direct">
    <div class="row"><h1>On selected layers</h1><B on={()=>go('Main')}>Main</B></div>
    <Select label="Collection" items={groups} value={group} on={v=>{
      state.collection=v;setExit(false);select(Object.keys(studio).find(k=>studio[k].group===v)!);focus('');note('');draw()
    }}/>
    {!hit&&<Select label="Placement" items={placement} value={anchor} on={v=>{prefs.placement=v;update()}}/>}
    {hit&&<small>Use one visual layer or a manually trimmed one-frame adjustment.</small>}
    {plugin&&<small>Requires an installed, licensed effect and compatible English parameters. No native substitution. Choose Smooth Zooms or AMV Transitions for built-ins.</small>}
    <small role="status">{message||disabled||'Click a preset to apply · Edit to customize'}</small>
    <div class="studioColumns">
      <div class="stack">
        {!text&&!hit&&!audio&&prefs.previews&&<Preview name={view} playing={!!hover} settings={option(view)}/>}
        <div class="directGrid">{names.map(n=>
          <div class={'recipe'+(n===name?' chosen':'')} onPointerEnter={()=>focus(n)} onPointerLeave={()=>focus('')}
            onFocusIn={()=>focus(n)} onFocusOut={()=>focus('')}>
            {text?<><strong>{n}</strong><div class="row">{['Animate In','Animate Out'].map((v,i)=>
              <B disabled={!!disabled} on={()=>apply(n,!!i)}>{v}</B>)}<B i="Edit" t={'Edit '+n} on={()=>edit(n)}/></div></>:
            <div class="row"><button class="grow" disabled={!!native&&(!!disabled||!available(n))} onClick={()=>apply(n)}>
              {n}{plugin&&!available(n)&&' · unavailable'}</button>
              <B i="Edit" t={'Edit '+n} on={()=>edit(n)}/></div>}
          </div>)}</div>
        {audio&&<details><summary>Beat markers</summary><Beats/></details>}
      </div>
      <div class="stack" ref={inspector}>
        <strong>{name}</strong>
        {text&&<Select label="Edit animation" items={['Animate In','Animate Out']} value={exit?'Animate Out':'Animate In'} on={v=>setExit(v==='Animate Out')}/>}
        {['RGB Split','Channel Shift','Chromatic Aberration','RGB Impact','Chromatic Shake'].includes(name)&&<small>Native channel blur approximation. Channels are softened independently.</small>}
        {name==='Smooth Twixtor-style Motion Accent'&&<small>Zoom and blur accent only. Source speed stays unchanged.</small>}
        {!hit&&<>
          {field('Duration (frames)',settings.frames,frames=>change({frames}),1,600)}
          {!text&&!audio&&<Select label="Variant" items={['Animate In','Animate Out']} value={settings.reverse?'Animate Out':'Animate In'} on={v=>change({reverse:v==='Animate Out'})}/>}
          <Select label={audio?'Fade curve':'Easing'} items={[...Object.keys(curves),'Custom']} value={variant}
            on={v=>v==='Custom'?editCurve():change({curve:curves[v]})}/>
          <div class="row"><B on={()=>{state.activeRecipe=name;state.editExit=text&&exit;go('Curves')}}>Edit graph</B><B on={editCurve}>Use graph handles</B></div>
          {field('Overshoot · Y2',settings.curve[3],v=>change({curve:[settings.curve[0],settings.curve[1],settings.curve[2],v]}),-1,2,.01)}
        </>}
        {Object.keys(settings.tracks).some(k=>!['opacity','dry','decay','low','high','poster','mosaic','stretch','invert'].includes(k))&&
          field('Intensity',settings.gain,gain=>change({gain}),.1,2,.05)}
        {!text&&!hit&&!audio&&field('Rotation offset °',settings.rotation,rotation=>change({rotation}),-360,360)}
        {Object.keys(settings.tracks).some(k=>/^(x|y|shift|turn|rotate|angle|slide|rise|twirl)$/.test(k))&&
          <Select label="Direction" items={['Forward','Reverse']} value={settings.direction===1?'Forward':'Reverse'} on={v=>change({direction:v==='Forward'?1:-1})}/>}
        {!hit&&!audio&&!text&&!plugin&&<label><input type="checkbox" checked={settings.motionBlur} onChange={()=>change({motionBlur:!settings.motionBlur})}/>Motion blur</label>}
        {(settings.motionBlur||Object.keys(settings.tracks).some(k=>/^(blur|bccBlur|spin|radial|soft|shutter|softness)$/.test(k)))&&
          field('Blur intensity',settings.blur,blur=>change({blur}),0,3,.05)}
        {Object.entries(settings.tracks).filter(([k])=>k!=='invert').map(([k,list])=>
          <div class="stack">{list.map((a,i)=>field((labels[k]||k)+(list.length===1?'':i===0?' · start':i===list.length-1?' · end':' · '+i),a,v=>{
            const next=list.slice();next[i]=v;change({tracks:{...settings.tracks,[k]:next}})
          },k==='volume'?-96:['low','high','decay','poster','mosaic','stretch'].includes(k)?1:-360,
          k==='volume'?0:20000,.1))}</div>)}
        <B primary disabled={!!disabled||!available(name)} on={()=>apply(name,text?exit:settings.reverse)}>{text?(exit?'Apply exit':'Apply entrance'):'Apply '+name}</B>
        <B on={()=>change(defaults(name))}>Reset recipe</B>
        {audio&&<small>Levels are relative to the existing stereo pair. Tails must fit inside the layer.</small>}
        {plugin&&<details><summary>Plugin availability</summary>{['S_BlurMoCurves','S_Shake','S_Glow','S_DistortRGB','S_WarpChroma','S_Flicker','S_Blur','S_Rays','PEDG','BCC_DIRECTIONALBLUR','BCC_GLOW'].map(k=>
          <p>{k} · {inventory.find(e=>e.matchName===k||e.displayName===k)?.version||'unconfirmed'}</p>)}</details>}
      </div>
    </div>
  </div>
}
