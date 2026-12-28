import {placement as studioPlacement} from './studio.ts'
import {sampleStills} from './mock.ts'
import {collection} from './studio-panel.tsx'
import {useState,useRef} from 'preact/hooks'
import {num} from './core.ts'
import {native,ownerCandidate,prefs,state as s,draw,update,go,recent,syncContext} from './state.ts'
import {recipes,treatmentPacket,assetKey,treatment,saveTreatment,repeatTreatment} from './treatments.ts'
import {B,NumberBox,Section,Select,Tabs,Text} from './ui.tsx'
const kinds={...recipes.Shakes,...recipes.Effects,...recipes.Transitions}
export const effectLabels=Object.keys(kinds) as (keyof typeof kinds)[]
const labels=effectLabels
const builtins=['Mosaic','Glo2','Geometry2','Gaussian Blur 2','Motion Blur'].map(n=>({matchName:'ADBE '+n,version:'demo'}))
type Intent=Parameters<typeof treatment>[0]
const placement=studioPlacement.slice(0,5)
const anchors:Intent['placement'][]=['playhead','finish','center','start','end']
const defaults:Intent={kind:'pixel',mode:'builtin',placement:'playhead',scope:'stack',seed:24,frames:12,hz:4,amplitude:.04,decay:2,x:[1,.65,0],y:[.6,1,0]}
type Name=keyof typeof kinds
type Category=keyof typeof recipes|'Presets'|'Assets'
let category:Category='Effects', recall=''
const memory=new Map<Name,Intent>()
let storeTimer:ReturnType<typeof setTimeout>|undefined
function storeValues(name:Name,value:Intent){
 memory.set(name,value);prefs.recipeValues[name]=JSON.stringify(value)
 clearTimeout(storeTimer);storeTimer=setTimeout(()=>update(),250)
}
const categoryOf=(name:Name)=> (Object.keys(recipes) as (keyof typeof recipes)[]).find(c=>Object.hasOwn(recipes[c],name))!
function initial(name:Name):Intent{
 return {...defaults,placement:anchors[placement.indexOf(prefs.placement)]||defaults.placement,kind:kinds[name],frames:name==='Burst'?4:categoryOf(name)==='Transitions'?8:12}
}
export function showEffect(name:string,pinned=false){
 if(!Object.hasOwn(kinds,name))return
 category=categoryOf(name as Name);s.effect=name;recall=pinned?prefs.effectPins[key(name)]||'':'';go('Effects')
}
const key=(name:string)=>assetKey({id:name,name,kind:'treatment',host:'AE'})
export function PinnedEffects({query}:{query:string}){
 const pinned=labels.filter(n=>prefs.effectPins[key(n)] && n.toLowerCase().includes(query.toLowerCase()))
 const assets=prefs.assetPins.filter(a=>a.name.toLowerCase().includes(query.toLowerCase()))
 return <>{assets.length>0&&<Section title="Pinned assets">{assets.map(a=><div class="row interval">
   <span class="grow">{a.name}<br/><small>{a.kind==='ffx'?'FFX · reselect to identify':((native?.context.effects??(!native?builtins:[])).some(e=>e.matchName===a.id&&e.version===a.version)?'Installed effect · '+a.version:'Effect missing or changed · refresh')}</small></span>
   <B i="Pin" t={'Unpin '+a.name+' '+a.kind} active on={()=>{prefs.assetPins.splice(prefs.assetPins.indexOf(a),1);update()}}/>
 </div>)}</Section>}
 {pinned.length>0&&<Section title="Pinned treatments">{pinned.map(n=><B on={()=>showEffect(n,true)}>{n}</B>)}</Section>}</>
}
type AssetPin=typeof prefs.assetPins[number]
function Inventory(){
 const [query,search]=useState(''),[note,notice]=useState('')
 const items=native?native.context.effects??[]:builtins
 function togglePin(a:AssetPin){
   const index=prefs.assetPins.findIndex(p=>assetKey(a)===assetKey(p))
   if(index<0){if(prefs.assetPins.length>=512)return notice('Favorite limit reached');prefs.assetPins.push(a)}
   else prefs.assetPins.splice(index,1)
   update();notice(index<0?'Pinned in Library':'Unpinned')
 }
 const list=items.filter(e=>(e.matchName+' '+('displayName' in e?e.displayName:'')).toLowerCase().includes(query.toLowerCase()))
 return <details><summary>Effect inventory &amp; local FFX</summary><div class="stack pad">
   {native&&<B disabled={native.busy} on={()=>void native?.run()}>Refresh AE inventory</B>}
   <Text label="Find installed effect" value={query} on={search}/>
   <small>{native?'AE inventory':'Demo inventory'} · {list.length} matches · showing up to 24. Effect insertion is unavailable.</small>
   {list.slice(0,24).map(e=>{
      const a:AssetPin={host:'AE',kind:'effect',id:e.matchName,name:'displayName' in e&&typeof e.displayName==='string'?e.displayName:e.matchName,version:e.version}
      return <div class="row"><span class="grow">{a.name} · {a.version}</span><B i="Pin" t={'Pin effect '+a.name} active={prefs.assetPins.some(p=>assetKey(p)===assetKey(a))} on={()=>togglePin(a)}/></div>
   })}
   <label>Identify and pin local FFX<input type="file" accept=".ffx" onChange={async e=>{
      const file=e.currentTarget.files?.[0];e.currentTarget.value=''
      if(!file)return
      if(!/\.ffx$/i.test(file.name)||!file.size||file.size>4000000||file.name.length>160)return notice('Choose a nonempty FFX under 4 MB with a shorter name')
      try{const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))
        const a:AssetPin={id:Array.from(hash,n=>n.toString(16).padStart(2,'0')).join(''),kind:'ffx',host:'AE',name:file.name.slice(0,-4),version:''}
        if(prefs.assetPins.some(p=>assetKey(p)===assetKey(a)))notice('Matches pinned FFX · preview and execution unavailable')
        else togglePin(a)
      }catch{notice('Unable to identify local FFX')}
   }}/></label>
   <small role="status">{note||'File identity only. FFX execution unavailable.'}</small>
 </div></details>
}
import {Player} from './player.tsx'
type Plan=ReturnType<typeof treatment>
function sourceContext(name:Name,sample:boolean){
 const ctx=native?.context, comp=sample?undefined:ctx?.comp
 const cut=categoryOf(name)==='Transitions'
 return {host:native?'AE' as const:prefs.host,fps:comp?.fps??60,width:comp?.width??1080,height:comp?.height??1920,
  frames:comp?Math.round(comp.duration*comp.fps):180,playhead:comp?(ctx?.time||0)*comp.fps:cut?100:65,
  shots:sample?(cut?[{id:1,start:40,end:100,name:'A'},{id:2,start:100,end:160,name:'B'}]:[{id:1,start:40,end:100,name:'A'}]):ctx?.spans||[],
  effects:sample?[...builtins,...['Invert','Offset','Turbulent Displace','Optics Compensation'].map(n=>({matchName:'ADBE '+n,version:'demo'}))]:ctx?.effects||[]}
}
for(const n of labels){
 try{if(prefs.recipeValues[n]){
   const value=JSON.parse(prefs.recipeValues[n]);if(value.kind===kinds[n]){
     const safe={...value,mode:'builtin',scope:'stack',placement:'start',offsetFrames:0}
     treatment(safe,{...sourceContext(n,true),host:'AE'})
     memory.set(n,value)
   }
 }}catch{/* A damaged draft leaves the stored preset intact. */}
}
function Sample({plan,name}:{plan:Plan;name:Name}){
 const sequence=plan.layers.flatMap(l=>l.keys),fps=plan.context.fps
 return <Player fps={fps} identity={'fx/'+name} duration={sequence.length/fps} scene={t=>{
  const i=Math.min(sequence.length-1,Math.floor(t*fps)), k=sequence[i],context=plan.context
  const next=plan.layers.some(l=>l.name==='Incoming'&&k.frame>=l.start)
  return <div class="fxStage" style={{aspectRatio:context.width+'/'+context.height}}>
   <canvas ref={el=>{if(el)paint(el,k,plan,name,next)}} width={240} height={Math.max(60,Math.min(480,Math.round(240*context.height/context.width)))}/>
   <span>{i+1} / {sequence.length}f</span>
  </div>
 }}/>
}
const photos:HTMLImageElement[]=[]
function paint(el:HTMLCanvasElement,k:Plan['layers'][number]['keys'][number],plan:Plan,name:Name,next:boolean){
 const index=Number(next)
 let photo=photos[index]
 if(!photo){photo=new Image();photos[index]=photo;photo.src=sampleStills[index]}
 if(!photo.complete){photo.onload=()=>{if(el.isConnected)paint(el,k,plan,name,next)};return}
 if(!photo.naturalWidth)return
 const c=el.getContext('2d');if(!c)return
 const w=el.width,h=el.height,iw=photo.naturalWidth,ih=photo.naturalHeight
 c.save();c.fillStyle='#121415';c.fillRect(0,0,w,h)
 c.translate(w/2+k.x*w/plan.context.width,h/2+k.y*h/plan.context.height);c.scale(k.sx,k.sy)
 const fit=plan.context.height>plan.context.width?Math.max(w/iw,h/ih):Math.min(w/iw,h/ih),dw=iw*fit,dh=ih*fit
 c.filter='invert('+k.invert+'%) brightness('+(1+k.glow*.65)+') blur('+Math.min(8,k.blur*w/plan.context.width)+'px)'
 if(k.blocks){
  const bx=Math.max(1,Math.round(k.blocks)),by=Math.max(1,Math.round(bx*ih/iw))
  const tmp=el.ownerDocument.createElement('canvas');tmp.width=bx;tmp.height=by;tmp.getContext('2d')?.drawImage(photo,0,0,bx,by)
  c.imageSmoothingEnabled=false;c.drawImage(tmp,-dw/2,-dh/2,dw,dh)
 }else if(k.distort||k.lens){
  for(let j=0;j<32;j++){const offset=k.distort*.2*Math.sin(j/3), zoom=1+k.lens*.01*Math.sin(Math.PI*j/32)
   c.drawImage(photo,0,ih*j/32,iw,ih/32,-dw*zoom/2+offset,-dh/2+dh*j/32,dw*zoom,dh/32+1)}
 }else c.drawImage(photo,-dw/2,-dh/2,dw,dh)
 c.restore()
 if(k.exposure||k.flash){c.fillStyle=name==='Dark flicker'?'black':'white';c.globalAlpha=Math.max(k.exposure,k.flash)/100;c.fillRect(0,0,w,h);c.globalAlpha=1}
}
function Envelope({axis,values,change}:{axis:'x'|'y';values:number[];change:(values:number[])=>void}){
 const drag=useRef(-1)
 function move(e:PointerEvent){
   if(drag.current<0)return
   const rect=(e.currentTarget as SVGSVGElement).getBoundingClientRect()
   const next=values.slice();next[drag.current]=Math.round(100*Math.max(-1,Math.min(1,1-2*(e.clientY-rect.top)/rect.height)))/100
   change(next)
 }
 return <div class="stack"><small>{axis.toUpperCase()} envelope</small>
 <svg class="fxEnvelope" viewBox="0 0 100 36" preserveAspectRatio="none" aria-label={axis.toUpperCase()+' amplitude envelope'}
 onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();drag.current=Math.max(0,Math.min(values.length-1,Math.round((e.clientX-rect.left)/rect.width*(values.length-1))))
 e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={move} onLostPointerCapture={()=>{drag.current=-1}}>
 <path d="M0 18H100" stroke="#555"/><polyline points={values.map((v,i)=>i*100/(values.length-1)+','+(18-v*16)).join(' ')} fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/>
 {values.map((v,i)=><circle cx={2+i*96/(values.length-1)} cy={18-v*16} r="1.5" fill="currentColor"/>)}</svg>
 <div class="fields">{values.map((v,i)=><NumberBox f={num(axis.toUpperCase()+' '+(i+1),defaults[axis][i]??0,-1,1,.05)} value={v} on={v=>change(values.map((old,j)=>i===j?v:old))}/>)}</div></div>
}
export function Effects(){
 const [hover,hovered]=useState<Name|null>(null),[notice,note]=useState(''),[custom,customize]=useState(false),
  [query,search]=useState(''),[savedName,rename]=useState(''),[expanded,expand]=useState(()=>window.innerWidth>=330)
 const holder=useRef<HTMLDivElement>(null), positions=useRef(new Map<Category,number>())
 const name=s.effect as Name,group=categoryOf(name), shake=group==='Shakes',cut=group==='Transitions',
   ctx=native?.context, sample=!ctx?.token||!ctx.comp||!ctx.spans?.length, context=sourceContext(name,sample)
 let settings=memory.get(name)||initial(name),error='',plan:Plan|undefined
 function change(p:Partial<Intent>){storeValues(name,{...settings,...p});note('');draw()}
 function preview(n:Name,settings:Intent,local:boolean){
  return treatment({...settings,kind:kinds[n]},sourceContext(n,local))
 }
 try{
   if(recall){const saved=recall;recall='';const restored=repeatTreatment(saved,context)
     if(restored.changed && !sample)error='Effect version changed · review settings'
     if(restored.plan.intent.kind!==kinds[name])throw Error('Saved recipe mismatch')
     settings=restored.plan.intent;memory.set(name,settings)}
   plan=preview(name,settings,sample)
 }catch(e){error=e instanceof Error?e.message:'Invalid treatment'}
 const pinned=!!prefs.effectPins[key(name)]
 function select(n:Name){void syncContext(false);s.effect=n;recent(prefs.recentTreatments,n);recall='';hovered(null);note('');draw()}
 function switchTo(c:Category){
   const main=holder.current?.querySelector('.fxColumns')
   if(main)positions.current.set(category,main.scrollTop)
   category=c;search('');hovered(null)
   if(c!=='Assets'&&c!=='Presets'&&categoryOf(name)!==c)select(c==='Shakes'?'Kick':Object.keys(recipes[c])[0] as Name)
   draw();requestAnimationFrame(()=>{if(main)main.scrollTop=positions.current.get(c)||0})
 }
 function restore(n:Name,saved:string){select(n);recall=saved;category=categoryOf(n);draw()}
 const geometry=['kick','handheld','recoil','basic','quick','wave','wave2','squeezeX','squeezeY','bounceIn','bounceOut','push','whip','zoom'].includes(kinds[name])
 const chosen=settings.provider||'BCC'
 const vendorEffects=(ctx?.effects||[]).filter(e=>({BCC:/bcc|continuum/i,Sapphire:/sapphire|^s_/i,'Deep Glow':/deep.?glow/i}[chosen]||/^$/).test(e.matchName+' '+(e.displayName||'')))
 const target=ctx?.spans?.map(l=>l.name).join(', ')||(native?'Select layers in AE':'Local sample')
 const gate=!ownerCandidate?'Owner test build required':sample?target:ctx?.issue||(!plan?error:
   ctx?.selection.layers!==ctx?.spans?.length?'Refresh selection':settings.scope!=='stack'?'Isolated scope unavailable':native?.writing?'AE busy':'')
 async function apply(){
   if(gate||!native||!plan)return
   try{
     if(!await syncContext(true))throw Error(native.message||native.state)
     if(native.context.issue||!native.context.spans?.length||native.context.spans.length!==native.context.selection.layers)
       throw Error(native.context.issue||'Select editable layers in AE')
     const fresh=preview(name,settings,false)
     const saved=saveTreatment(fresh)
     await native.service('treatment',treatmentPacket(fresh))
     prefs.lastTreatment=saved;note(native.message);update()
   }catch(e){note(String(e))}
 }
 let view=plan
 const viewName=hover||name
 if(hover&&hover!==name){try{view=preview(hover,memory.get(hover)||initial(hover),true)}catch{view=undefined}}
 const options=category==='Presets'?labels:category==='Assets'?[]:Object.keys(recipes[category]) as Name[]
 return <div class="fxWorkspace" ref={holder}>
 <button onClick={()=>collection(category==='Effects'?'One Framers':'Smooth Zooms')}>Apply directly on selected layers</button>
 <div class="fxNarrow"><Select label="Effects category" value={category} items={['Presets','Effects','Shakes','Transitions','Assets']} on={v=>switchTo(v as Category)}/></div>
 <div class="fxTabs" aria-label="Effects categories">{(['Presets','Effects','Shakes','Transitions','Assets'] as Category[]).map(c=><B active={category===c} on={()=>switchTo(c)}>{c}</B>)}</div>
 {category==='Assets'?<div class="pad"><Inventory/><PinnedEffects query=""/></div>:<>
 <div class="fxColumns"><div class="stack fxEditor">
 <div class="row"><strong class="grow">{name}</strong><B i="Pin" t={pinned?'Unpin treatment':'Pin treatment'} active={pinned} disabled={!pinned&&!plan} on={()=>{
 if(pinned)delete prefs.effectPins[key(name)];else if(plan)prefs.effectPins[key(name)]=saveTreatment(plan);update()
 }}/></div>
 <Tabs items={['Presets','Custom']} value={custom?'Custom':'Presets'} on={v=>customize(v==='Custom')}/>
 {category==='Presets'&&<><Text label="Find treatment" value={query} on={search}/>
 {prefs.lastTreatment&&<B disabled={native?.busy} on={async()=>{try{if(native)await native.run();const parsed=JSON.parse(prefs.lastTreatment),n=labels.find(n=>kinds[n]===parsed.intent.kind);if(n)restore(n,prefs.lastTreatment)}catch{note('Recent preset unreadable')}}}>Repeat last · review target</B>}
 {prefs.recentTreatments.length>0&&!query&&<details><summary>Recent treatments</summary><div class="wrap">{prefs.recentTreatments.filter(n=>Object.hasOwn(kinds,n)).map(n=><B on={()=>{category=categoryOf(n as Name);select(n as Name)}}>{n}</B>)}</div></details>}
 {prefs.customTreatments.filter(a=>a.name.toLowerCase().includes(query.toLowerCase())).map(a=><B on={()=>restore(a.recipe as Name,a.saved)}>{a.name} · Custom</B>)}</>}
 {!custom&&<div class="fxGrid">{options.filter(n=>n.toLowerCase().includes(query.toLowerCase())).map(n=>
 <button type="button" aria-pressed={n===name} class={n===name?'active':''} onFocus={()=>hovered(n)} onBlur={()=>hovered(null)}
 onKeyDown={e=>{
 const delta:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}
 if(!(e.key in delta))return
 e.preventDefault();const cells=Array.from(e.currentTarget.parentElement!.querySelectorAll('button'))
 cells[Math.max(0,Math.min(cells.length-1,cells.indexOf(e.currentTarget)+delta[e.key]))].focus()
 }} onPointerEnter={()=>hovered(n)} onPointerLeave={()=>hovered(null)} onClick={()=>select(n)}>{n}</button>)}</div>}
 <div class="fields fxEssential">
 <NumberBox f={num('Strength',shake?4:100,1,shake?100:200,1,'%')} value={shake?settings.amplitude*100:(settings.gain??1)*100} on={v=>change(shake?{amplitude:v/100}:{gain:v/100})}/>
 {shake&&<NumberBox f={num('Speed',1,.25,4,.25,'×')} value={settings.speed??1} on={speed=>change({speed})}/>}
 </div>
 {cut?<Select label="Transition side" items={['Both','Incoming','Outgoing']} value={settings.side||'Both'} on={v=>change({side:v as Intent['side']})}/>:
 <Select label="Stack placement" items={placement} value={placement[anchors.indexOf(settings.placement)]} on={v=>{prefs.placement=v;change({placement:anchors[placement.indexOf(v)]})}}/>}
 <details open={custom}><summary>Recipe settings</summary><div class="stack pad">
 {kinds[name]==='burst'?<Tabs items={['2','4','6']} value={String(settings.frames)} on={v=>change({frames:+v})}/>:!['pixel','invert','flash'].includes(kinds[name])&&<NumberBox f={num('Frames',12,cut?4:3,128)} value={settings.frames} on={frames=>change({frames})}/>}
 {name==='Invert offset'&&settings.placement==='playhead'&&<NumberBox f={num('Frame offset',0,-128,128)} value={settings.offsetFrames??0} on={offsetFrames=>change({offsetFrames})}/>}
 {(shake||['Burst','One frame'].includes(name))&&<NumberBox f={num('Seed',24,0,99999)} value={settings.seed} on={seed=>change({seed})}/>}
 {shake&&<><NumberBox f={num('Frequency',4,.1,60,.1,'Hz')} value={settings.hz} on={hz=>change({hz})}/>
 <NumberBox f={num('Decay',2,0,10,.1)} value={settings.decay} on={decay=>change({decay})}/>
 {(['x','y'] as const).map(axis=><Envelope axis={axis} values={settings[axis]} change={values=>change({[axis]:values})}/>)}</>}
 {(geometry||name==='Invert offset')&&<Select label="Direction" items={['Forward','Reverse']} value={settings.direction===-1?'Reverse':'Forward'} on={v=>change({direction:v==='Reverse'?-1:1})}/>}
 {(geometry||name==='Cut blur')&&<NumberBox f={num('Blur',1,0,2,.1)} value={settings.blurAmount??1} on={blurAmount=>change({blurAmount})}/>}
 {geometry&&<B active={settings.edges!==false} on={()=>change({edges:settings.edges===false})}>Cover edges</B>}
 {!['One frame','Flash','Invert offset'].includes(name)&&<B active={!!settings.flash} on={()=>change({flash:!settings.flash})}>Add flash</B>}
 <Select label="Scope" items={['stack','isolated']} value={settings.scope} on={v=>change({scope:v as Intent['scope']})}/>
 <Select label="Provider mode" items={['Built-in only','Prefer installed','Require chosen']} value={settings.mode==='builtin'?'Built-in only':settings.mode==='prefer'?'Prefer installed':'Require chosen'} on={v=>change({mode:v.startsWith('Built')?'builtin':v.startsWith('Prefer')?'prefer':'require',provider:shake?'Sapphire':name==='Glow'?'Deep Glow':'BCC'})}/>
 {settings.mode!=='builtin'&&<><Select label="Chosen provider" items={['BCC','Sapphire','Deep Glow']} value={chosen} on={provider=>change({provider})}/>
 <small>{!ctx?.token?'Inventory requires AE':vendorEffects.length?vendorEffects.length+' installed matches · parameter mapping unverified':'No matching installed effect'} · {chosen}</small></>}
 <B on={()=>{storeValues(name,initial(name));note('');draw()}}>Reset treatment</B></div></details>
 {custom&&<><Text label="Custom preset name" value={savedName} on={rename}/><B disabled={!plan||!savedName.trim()||savedName.trim().length>64||prefs.customTreatments.length>=128} on={()=>{
 if(plan){const title=savedName.trim();if(prefs.customTreatments.some(a=>a.name===title))return note('Choose a new preset name')
 prefs.customTreatments.push({name:title,recipe:name,saved:saveTreatment(plan)});update();note('Saved '+title)}
 }}>Save As</B></>}
 </div><div class="fxPreview stack"><button aria-expanded={expanded} onClick={()=>expand(!expanded)}>Sample preview · {hover||name}</button>
 {expanded&&view&&<Sample plan={view} name={viewName}/>}
 <small>Local still · simulated at {context.fps.toFixed(2)} fps</small>
 {ctx?.comp&&<small>AE · frame {Math.round((ctx.time||0)*ctx.comp.fps)} · {ctx.comp.fps.toFixed(2)} fps</small>}
 {plan?.layers.map(l=><small>{l.name} · {context.shots.find(a=>a.id===l.target)?.name} [{l.start}, {l.end})</small>)}
 </div></div>
 <div class="fxApply"><div><strong>{target}</strong><small>{plan?.fallback?'Fallback · ':''}{error||plan?.effects.map(e=>e.matchName.replace('ADBE ','')).join(' + ')||'Solid'} · stack below anchor</small></div>
 <button class="primary" disabled={!!gate} title={gate||'Apply editable treatment'} onClick={apply}>Apply</button>
 <small role="status">{notice||error||gate}</small></div></>}
 </div>
}
