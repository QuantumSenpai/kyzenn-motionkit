import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {dispatcher} from '../hosts/cep/build.mjs'
import {AfterEffects} from '../src/bridge.ts'
import {studio,defaults,placement,studioPacket,channels,sample} from '../src/studio.ts'
import {beatSamples} from '../src/rhythm.ts'

const source=await dispatcher(true)
async function engine(){
  const box=vm.createContext({})
  const run=code=>vm.runInContext(code,box)
  run(`var $={global:this},groups=[],scans=0,effects=[],animators=[],KeyframeInterpolationType={HOLD:1},PropertyType={PROPERTY:1};
    function KeyframeEase(speed,influence){this.speed=speed;this.influence=influence}
    function Shape(){} function CompItem(){} function FootageItem(){} function AVLayer(){}
    function MarkerValue(comment){this.comment=comment;this.getParameters=()=>this.params||{};this.setParameters=params=>this.params=params}
    function channel(value,name){
      return {value,name,matchName:name,canVaryOverTime:true,numKeys:0,times:[],values:[],ease:[],
        valueAtTime(){return this.value},setValue(v){this.value=v},setValueAtTime(t,v){this.times.push(t);this.values.push(v);this.numKeys++},
        keyTime(k){return this.times[k-1]},keyValue(k){return this.values[k-1]},
        removeKey(k){this.times.splice(k-1,1);this.values.splice(k-1,1);this.numKeys--},
        nearestKeyIndex(t){return this.times.reduce((k,a,i)=>Math.abs(a-t)<Math.abs(this.times[k]-t)?i:k,0)+1},
        setInterpolationTypeAtKey(){},keyInTemporalEase(){return []},keyOutTemporalEase(){return []},
        easeWrites:0,setTemporalEaseAtKey(k,a,b){this.easeWrites++;this.ease[k-1]=[a,b]}}
    }
    const parameters={S_HalfTone:{'Dots Frequency':51},S_HalfToneColor:{'Dots Frequency':51},S_HalfToneRings:{'Rings Frequency':51},
      PEDG:{Radius:1,Exposure:2},BCC_GLOW:{'Mix with Original':16},S_Shake:{Amplitude:50,Frequency:51},S_Glow:{Brightness:50,'Glow Width':54},
      S_BlurMoCurves:{'Z Dist':51,Rotate:52,'Shift X':53,'Shutter Duration':55},
      S_DistortRGB:{Amount:50,'Warp Red':53,'Warp Blue':55},S_WarpChroma:{'Warp Amount':100,'To Z Dist':56}}
    function group(){
      const items={}
      return {items,canAddProperty(){return true},property(n){
          const id=parameters[this.matchName]?.[n]
          if(id&&!items[n])items[n]={...channel(0,n),matchName:this.matchName+'-'+String(id).padStart(4,'0')}
          return items[n]??=channel((n==='Color'||/^Map (Black|White) To$/.test(n))?[0,0,0,1]:/ADBE Scale|Levels|Point|Position|Text Blur|Text Scale/.test(n)?[100,100]:0,n)},
        addProperty(n){
          const node=group();node.matchName=n
          if(n==='BCC_GLOW')Object.assign(node.property('Mix with Original'),{hasMin:true,minValue:0,hasMax:true,maxValue:100})
          if(n==='ADBE Text Animator'){animators.push(node);node.items['ADBE Text Animator Properties']=group();node.items['ADBE Text Selectors']=group()}
          else if(n==='ADBE Text Selector'){animators.at(-1).selector=node;node.items['ADBE Text Range Advanced']=group()}
          else if(n==='ADBE Mask Atom'){this.numProperties=1;this.items[1]=node;node.property=()=>({setValue(){}})}
          else if(n.startsWith('ADBE Text'))return this.property(n)
          else effects.push(node)
          return node
        }}
    }
    function layer(id){
      const g=group(),text=group();text.items['ADBE Text Animators']=group();text.property('ADBE Text Document').value={text:'Two words'}
      return Object.assign(new AVLayer(),{id,index:id,name:'Layer',startTime:-.25,selectedProperties:[],enabled:true,
        stretch:100,inPoint:-.2,outPoint:3,parent:null,source:Object.assign(new FootageItem(),{id,file:{fsName:'/stem.wav'}}),
        width:640,height:360,sourceRectAtTime(){return {left:0,top:0,width:150,height:50}},moveBefore(l){this.index=l.index-1},setParentWithJump(l){this.parent=l},
        property(n){return n==='ADBE Text Properties'?text:n==='ADBE Marker'?g.property(n):g},g})
    }
    var l=layer(1),comp=Object.assign(new CompItem(),{id:44,name:'Test',frameRate:24,frameDuration:1/24,time:45/24,
      duration:4,width:640,height:360,selectedLayers:[l],markerProperty:channel(null),workAreaStart:1,workAreaDuration:1,
      layers:{addNull(){return layer(99)},addSolid(){return layer(100)}}})
    var app={version:'26.5.0',project:{revision:1,activeItem:comp,selection:[]},
      get effects(){scans++;return ['S_HalfTone','S_HalfToneColor','S_HalfToneRings','S_BlurMoCurves','S_Glow','S_Shake','S_Rays','S_DistortRGB','S_WarpChroma','S_Flicker','S_Blur','PEDG','BCC_DIRECTIONALBLUR','BCC_GLOW'].map(matchName=>({matchName,version:'fixture'}))},
      beginUndoGroup(){groups.push('begin')},endUndoGroup(){groups.push('end')}}
  `)
  run(source)
  const host=new AfterEffects({getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',evalScript:(code,cb)=>cb(run(code))},()=>{})
  await host.run()
  const apply=(name,mode=0,reverse=false)=>host.service('studio',studioPacket(name,{...defaults(name),reverse},placement[mode]))
  return {host,run,box,apply}
}
test('catalog tracks have finite previews and complete endpoints',()=>{
  assert.equal(Object.keys(studio).length,241)
  assert.equal(new Set(Object.values(studio).map(r=>JSON.stringify(r))).size,241)
  for(const [name,r] of Object.entries(studio)){
    const o=defaults(name)
    for(const a of Object.values(channels(o,name))){
      assert.equal(sample(a,0,o.curve),a[0])
      assert.equal(sample(a,1,o.curve),a.at(-1))
      assert.ok(Number.isFinite(sample(a,.43,o.curve)),name)
      if(r.frames===1)assert.equal(a.length,1)
    }
  }
})
test('native direct scale placement, exact current time and no repeated inventory scan',async()=>{
  for(const [mode,start] of [45,33,39,5,60].entries()){
    const {apply,run,box,host}=await engine()
    const inventory=host.context.effects
    run('l.nullLayer=true;l.inPoint=5/24')
    await apply('Smooth Zoom In',mode)
    const p=run('l.g.items["ADBE Scale"]')
    assert.deepEqual(Array.from(p.times,v=>Math.round(v*24)),[start,start+12])
    assert.equal(p.values[1][0],128)
    assert.equal(p.ease[0][1][0].influence,65)
    assert.equal(box.scans,1)
    assert.equal(host.context.effects,inventory)
    assert.equal(box.comp.time,45/24)
    assert.deepEqual(Array.from(box.groups),['begin','end'])
  }
  const {apply,run}=await engine()
  run('comp.time=45.375/24')
  await apply('Smooth Zoom In')
  assert.equal(run('l.g.items["ADBE Scale"].times[0]'),45.375/24)
  await assert.rejects(apply('Smooth Zoom In'),/Existing keys/)
})
test('malformed or duplicate property channels never reach the undo group',async()=>{
  const {host,box}=await engine()
  const valid=studioPacket('Smooth Zoom In',defaults('Smooth Zoom In'),placement[0])
  for(const bad of [valid+'|z=0,70',valid.replace('z=','turn='),valid.replace('z=0,28','z=0,NaN')]){
    await assert.rejects(host.service('studio',bad),/recipe/)
    assert.equal(box.groups.length,0)
    await host.run()
  }
})
test('insufficient duration, changed selection and overlapping automation fail before undo',async()=>{
  for(const [setup,error] of [['comp.time=2.9',/Insufficient/],['comp.selectedLayers=[layer(2)]',/selection changed/],
    ['l.g.property("ADBE Scale").setValueAtTime(2,[80,90])',/Existing keys/]]){
    const {apply,run,box}=await engine();run(setup)
    await assert.rejects(apply('Smooth Zoom In'),error)
    assert.equal(box.groups.length,0)
  }
})
test('manual hit, adjustment plugin and separate text entrances and exits',async()=>{
  const {apply,run,box}=await engine()
  run('l.adjustmentLayer=true;l.inPoint=1;l.outPoint=1+1/24')
  await apply('Glitch')
  assert.equal(box.effects.length,3)
  assert.equal(box.l.outPoint,1+1/24)
  for(const e of box.effects)for(const p of Object.values(e.items))assert.equal(p.numKeys,0)
  run('l.outPoint=4')
  await apply('S_BlurMoCurves')
  assert.equal(box.effects.at(-1).items['Z Dist'].numKeys,2)
  run('l.adjustmentLayer=false;comp.time=1')
  await apply('Smooth Character Reveal')
  run('comp.time=2')
  await apply('Smooth Character Reveal',0,true)
  assert.equal(box.animators.length,2)
  for(const [i,a] of box.animators.entries()){
    const p=a.selector.items['ADBE Text Percent Start']
    assert.equal(p.times[0],1+i)
    assert.equal(p.values[0],100*i)
  }
})
test('identity controller only reparents hierarchy roots',async()=>{
  const {host,run,box}=await engine()
  run('var child=layer(2),other=layer(3);child.parent=l;comp.selectedLayers=[l,child,other]')
  await host.run()
  await host.service('structure','selection|0')
  assert.equal(box.child.parent,box.l)
  assert.equal(box.l.parent,box.other.parent)
  assert.equal(box.l.parent.id,99)
  assert.equal(box.l.parent.inPoint,-.2)
})
test('stereo fade preserves channel difference',async()=>{
  const {host,run,apply}=await engine()
  run('l.hasAudio=l.audioEnabled=true;l.g.property("ADBE Audio Levels").value=[-1,-4]')
  await host.run()
  await apply('Smooth Fade In')
  const p=run('l.g.items["ADBE Audio Levels"]')
  assert.equal(p.times[0],45/24)
  assert.deepEqual(Array.from(p.values,a=>a[0]-a[1]),[3,3,3])
})
test('local peaks, trimmed offset mapping, manual collision, repeat, navigation and scoped clear',async()=>{
  const job={task:'Music',state:'Completed',result:{mode:'onsets',rate:'16000',samples:'64000',
    hits:'[[100,900,0],[20000,5000,0],[21000,4000,0],[28000,9000,0],[40000,7000,0]]'}}
  const samples=beatSamples(job,50,125,false,true)
  assert.deepEqual(samples,[20000,28000,40000])
  const {host,run,box}=await engine()
  run('l.hasAudio=true;comp.markerProperty.setValueAtTime(1,new MarkerValue("Manual"))')
  await host.run()
  const detect=()=>host.service('beats','detect|Composition|work|7|0|Pulse|%2Fstem.wav|'+samples)
  await detect();await detect()
  assert.equal(box.comp.markerProperty.numKeys,2)
  assert.equal(box.comp.markerProperty.values[1].label,7)
  await host.service('beats','previous|Composition')
  assert.equal(box.comp.time,1.5)
  await host.service('beats','clear|Composition')
  assert.equal(box.comp.markerProperty.numKeys,1)
  assert.equal(box.comp.markerProperty.values[0].comment,'Manual')
})

test('all direct profiles compile against synthetic property groups without creating layers',async()=>{
  for(const [name,recipe] of Object.entries(studio)){
    const {host,run,apply,box}=await engine()
    run('comp.time=0;l.inPoint=0;l.outPoint=4')
    if(recipe.group==='One Framers')run('l.adjustmentLayer=true;l.outPoint=comp.frameDuration')
    if(recipe.group==='Audio')run('l.hasAudio=l.audioEnabled=true;l.g.property("ADBE Audio Levels").value=[0,0]')
    if(name==='Beat-Synced Word Reveal'||name==='Beat-Synced Words')run('var beat=new MarkerValue("Beat");beat.setParameters({motionKitBeat:"v1"});comp.markerProperty.setValueAtTime(.5,beat)')
    await host.run()
    assert.match(await apply(name),/static hits|editable animations/,name)
    const properties=[...Object.values(box.l.g.items), ...box.effects.flatMap(e=>Object.values(e.items)),
      ...box.animators.flatMap(a=>[...Object.values(a.items['ADBE Text Animator Properties'].items),a.selector.items['ADBE Text Percent Start']])]
    const animated=properties.filter(p=>p.numKeys>0)
    if(recipe.frames===1){
      assert.ok(box.effects.length>0,name)
      assert.equal(animated.length,0,name)
    }else{
      assert.ok(animated.length>0,name)
      assert.equal(Math.min(...animated.map(p=>p.times[0])),0,name)
      assert.ok(Math.abs(Math.max(...animated.map(p=>p.times.at(-1)))-recipe.frames/24)<1e-6,name)
      for(const p of animated)assert.ok(p.times.every((t,i)=>!i||t>p.times[i-1]),name)
      for(const p of animated){
        if(recipe.typography){
          assert.ok(p.times[0]>=0 && p.times.at(-1)<=recipe.frames/24+1e-6,name)
          continue
        }
        assert.equal(p.times[0],0,name)
        assert.ok(Math.abs(p.times.at(-1)-recipe.frames/24)<1e-6,name)
        assert.ok(p.times.every((t,i)=>!i || t>p.times[i-1]),name)
      }
    }
    assert.equal(box.comp.selectedLayers.length,1)
    assert.equal(box.comp.time,0)
    assert.deepEqual([...box.groups],['begin','end'])
  }
})
test('adjustment uses effect scale, multi-null uses real scale, malformed one-framer is rejected',async()=>{
  const {apply,run,box,host}=await engine()
  run('l.adjustmentLayer=true')
  await apply('Smooth Zoom In')
  assert.equal(box.effects[0].matchName,'ADBE Geometry2')
  assert.equal(box.effects[0].items['Scale Width'].values[1],128)
  assert.equal(box.l.g.items['ADBE Scale'],undefined)
  await assert.rejects(apply('Glitch'),/manually trimmed/)
  run('l.adjustmentLayer=false;l.nullLayer=true;l.enabled=false;comp.selectedLayers.push(layer(2))')
  await host.run()
  await apply('Smooth Zoom In')
  for(const layer of box.comp.selectedLayers)assert.equal(layer.g.items['ADBE Scale'].times[0],45/24)
})

test('camera, native shape trim paths, remove animation and non-empty folder tree',async()=>{
  const {folderTree,folderItems}=await import('../src/browser-catalog.ts')
  for(const node of folderTree){
    if(node.children){
      assert.ok(node.children.length>0,node.id)
      for(const child of node.children){
        assert.ok(folderItems(child.id,[],[],[],'',false).length>0,'empty folder '+child.id)
      }
    }
  }
  const {host,run,box}=await engine()
  run(`comp.layers.addCamera=(name)=>{const cam=layer(200);cam.name=name;boxCam=cam;return cam};
    comp.layers.addShape=()=>{const sh=layer(201),root=group(),vg=group();vg.items['ADBE Vectors Group']=group();root.addProperty=()=>vg;sh.property=n=>n==='ADBE Root Vectors Group'?root:sh.g;boxShape=sh;return sh};
    l.g.numProperties=1;l.g.items[1]={name:'MK · Smooth Zoom In',remove(){removedFx=true}};
    var boxCam=null,boxShape=null,removedFx=false;`)
  await host.run()
  assert.match(await host.service('structure','camera|0'),/Camera created/)
  assert.ok(box.boxCam)
  assert.match(await host.service('structure','shape|14|circle'),/MK · circle/)
  assert.ok(box.boxShape)
  for(const kind of ['eclipse','scope','ascent','returnArrow','streak','pulse'])
    assert.match(await host.service('structure','shape|16|'+kind),new RegExp(kind))
  assert.match(await host.service('structure','remove|0'),/Removed 1/)
  assert.equal(box.removedFx,true)
})

test('playhead hits create exactly one frame, filters and reverb use separate native controls',async()=>{
  for(const [name,id,label,values] of [
    ['Low Pass In','ADBE Aud HiLo','Cutoff Frequency',[420,18000]],
    ['High Pass In','ADBE Aud HiLo','Cutoff Frequency',[3500,30]],
    ['Reverb In','ADBE Aud Reverb','Wet Out',[0,55]],
    ['BCC+ Directional Blur','BCC_DIRECTIONALBLUR','Blur',[0,32,0]],
    ['BCC+ Glow','BCC_GLOW','Mix with Original',[100,15,100]],
    ['Directional Blur','ADBE Motion Blur','Blur Length',[0,76*(360/1080),0]],
    ['S_Shake','S_Shake','Amplitude',[0,1.2,.35,0]],
    ['Deep Glow','PEDG','Exposure',[0,2,0]]
  ]){
    const {box,run,apply,host}=await engine()
    run('l.hasAudio=l.audioEnabled=true;comp.time=0')
    await host.run()
    await apply(name)
    const fx=box.effects[0]
    assert.equal(fx.matchName,id)
    assert.deepEqual([...fx.items[label].values],values)
    if(name.includes('Pass'))assert.equal(fx.items['Filter Options'].value,name.startsWith('High')?1:2)
    if(name==='Reverb In')assert.equal(fx.items.Decay.value,70)
  }
  const {box,run,apply}=await engine()
  run('var hit;comp.layers.addSolid=()=>hit=layer(100)')
  await apply('Invert')
  assert.equal(box.hit.adjustmentLayer,true)
  assert.equal(box.hit.inPoint,45/24)
  assert.equal(box.hit.outPoint,46/24)
  assert.equal(box.effects[0].items['Blend With Original'].value,0)
  assert.deepEqual([...box.groups],['begin','end'])
})

test('adjustment, Move All and scoped restore preserve spans and reject edited wrappers',async()=>{
  const {box,run,host}=await engine()
  run('var adj;comp.layers.addSolid=()=>adj=layer(100)')
  await host.service('structure','adjust|0')
  assert.ok(box.adj.adjustmentLayer)
  assert.equal(box.adj.inPoint,box.l.inPoint)
  assert.equal(box.adj.outPoint,box.l.outPoint)
  run(`
    var BlendingMode={NORMAL:1},wrapper=layer(101),child=new CompItem(),copy,removed=false;
    var normalize=a=>{
      a.blendingMode=1;a.numProperties=0;a.g.numProperties=0;
      var t=a.startTime,lo=a.inPoint,hi=a.outPoint;
      Object.defineProperties(a,{
        startTime:{get(){return t},set(v){lo+=v-t;hi+=v-t;t=v}},
        inPoint:{get(){return lo},set(v){lo=v}},
        outPoint:{get(){return hi},set(v){hi=v}}
      });
      return a;
    }
    normalize(l); normalize(wrapper);wrapper.index=1;wrapper.source=child
    child.id=71;child.numLayers=1;child.layer=()=>l
    comp.numLayers=1;comp.layer=()=>copy||wrapper
    comp.layers.precompose=(indices,title,move)=>{
      if(!move||indices.join(',')!=='1')throw Error('Wrong precompose arguments')
      wrapper.startTime=0;wrapper.inPoint=0;wrapper.outPoint=comp.duration;child.duration=comp.duration
      comp.selectedLayers=[wrapper];return child
    }
    l.copyToComp=()=>{copy=normalize(layer(99));copy.source=l.source;copy.startTime=l.startTime;copy.inPoint=l.inPoint;copy.outPoint=l.outPoint;wrapper.index=2}
    wrapper.remove=()=>{removed=true;comp.selectedLayers=[copy]}
  `)
  await host.run()
  await assert.rejects(host.service('structure','restore|0'),/precomposition/)
  await host.run()
  assert.match(await host.service('structure','move|0'),/Move All/)
  assert.equal(box.wrapper.startTime,-0.2)
  assert.equal(box.wrapper.inPoint,-0.2)
  assert.equal(box.wrapper.outPoint,3)
  run('wrapper.inPoint=.3')
  await host.run()
  await assert.rejects(host.service('structure','restore|0'),/unchanged/)
  assert.equal(box.removed,false)
  run('wrapper.inPoint=-0.2')
  await host.run()
  assert.match(await host.service('structure','restore|0'),/Restored 1/)
  assert.ok(box.removed)
  assert.equal(box.copy.source,box.l.source)
  assert.ok(Math.abs(box.copy.startTime-(-0.25))<1e-6 && Math.abs(box.copy.inPoint-(-0.2))<1e-6 && Math.abs(box.copy.outPoint-3)<1e-6)
  assert.deepEqual([...box.groups],['begin','end','begin','end','begin','end'])
})

test('parameter report reads existing property metadata without opening Undo',async()=>{
  const {run,box,host}=await engine()
  run(`l.g.numProperties=1;l.g.items[1]={matchName:'BCC_VIDEOGLITCH',numProperties:1,property:()=>({
    name:'Glitch Intensity',matchName:'fixture-id',propertyType:1,propertyValueType:2,canVaryOverTime:true,
    get value(){throw Error('must not access values')}
  })};var PropertyValueType={NO_VALUE:0}`)
  assert.match(await host.service('parameters'),/BCC_VIDEOGLITCH.*\n1 Glitch Intensity · fixture-id · type 2 · keyable/)
  assert.equal(box.groups.length,0)
})

test('seeded motion has distinct axes, exact rest and bounded impulse recovery',()=>{
  const signatures=new Set()
  for(const [name,r] of Object.entries(studio)){
    if(!r.shake)continue
    const o=defaults(name), a=channels(o,name)
    assert.deepEqual(a,channels(o,name))
    assert.notDeepEqual(a.x,channels({...o,seed:181},name).x)
    for(const k of ['x','y','turn','z']){
      assert.ok(a[k][0]===0 && a[k].at(-1)===0,name+' '+k)
      assert.ok(a[k].every(Number.isFinite))
    }
    assert.ok(a.x.some((v,i)=>Math.abs(v-a.y[i])>1),name)
    signatures.add(JSON.stringify(a.x))
  }
  assert.ok(signatures.size>=18)
  const a=channels(defaults('Hard Impact'),'Hard Impact')
  assert.ok(Math.hypot(a.x[1],a.y[1])>5*Math.hypot(a.x.at(-2),a.y.at(-2)))
})
test('relative shake placement scales by short side across frame rates, durations and orientations',async()=>{
  for(const [width,height,fps,frames] of [[1280,720,23.976,13],[1920,1080,24,18],[2560,1440,30,21],[3840,2160,60,32],[1080,1920,25,16]]){
    const {host,box,run}=await engine()
    Object.assign(box.comp,{width,height,frameRate:fps,frameDuration:1/fps,time:.25})
    run('l.g.property("ADBE Position").isSpatial=true')
    await host.run()
    const name='Heavy AMV Shake',o={...defaults(name),frames}
    await host.service('studio',studioPacket(name,o,placement[0],width/height))
    const p=box.l.g.items['ADBE Position']
    assert.equal(p.times[0],.25)
    assert.ok(Math.abs(p.times.at(-1)-.25-frames/fps)<1e-10)
    assert.equal(p.ease[0][1].length,1)
    assert.ok(Math.abs(p.values[1][0]-100-channels(o,name).x[1]*Math.min(width,height)/1080)<.00001)
    assert.deepEqual(Array.from(p.values.at(-1)),[100,100])
    assert.deepEqual(Array.from(box.l.g.items['ADBE Scale'].values.at(-1)),[100,100])
    assert.equal(box.l.g.items['ADBE Rotate Z'].values.at(-1),0)
  }
})
test('elastic animator overshoots, rebounds and exits independently without rewriting Unicode text',async()=>{
  const {host,box,run,apply}=await engine()
  run('comp.time=.25;var doc=l.property("ADBE Text Properties").property("ADBE Text Document");doc.value.text="風!\\rGo"')
  await host.run()
  await apply('Elastic Character Bounce')
  const keys=(i,k)=>box.animators[i].items['ADBE Text Animator Properties'].items['ADBE Text '+k]
  assert.equal(box.animators.length,4)
  const scale=keys(0,'Scale 3D')
  assert.deepEqual(Array.from(scale.values,v=>v[0]),[48,128,87,106,98,100])
  assert.equal(scale.times[0],.25)
  assert.ok(keys(1,'Opacity').times[0]>.25)
  run('comp.time=1.5')
  await host.run()
  await apply('Elastic Character Bounce',0,true)
  assert.equal(box.animators.length,8)
  assert.equal(keys(7,'Opacity').times[0],1.5)
  assert.equal(keys(4,'Opacity').values.at(-1),0)
  assert.equal(keys(0,'Opacity').values.at(-1),100)
  assert.equal(box.doc.value.text,'風!\rGo')
})
test('adjacent whip straddles the selected edit with continuous direction and a clean endpoint',async()=>{
  const {host,box,run,apply}=await engine()
  run('comp.time=1;l.inPoint=0;l.outPoint=1;var next=layer(2);next.inPoint=1;comp.selectedLayers=[next,l]')
  await host.run()
  await assert.rejects(apply('Directional Whip'),/Center on Playhead/)
  assert.equal(box.groups.length,0)
  await host.run()
  await apply('Directional Whip',2)
  const a=box.l.g.items['ADBE Position'],b=box.next.g.items['ADBE Position']
  assert.deepEqual([a.times[0],a.times.at(-1),b.times[0],b.times.at(-1)],[.75,1,1,1.25])
  assert.ok(a.values.at(-1)[0]<a.values.at(-2)[0] && b.values[0][0]>b.values[1][0])
  assert.equal(b.values.at(-1)[0],100)
  const before=a.ease.at(-1)[0][0].speed,after=b.ease[0][1][0].speed
  assert.ok(before<0 && Math.abs(before-after)<1e-6)
  assert.deepEqual(Array.from(box.groups),['begin','end'])
})

test('camera accents land on the first impulse and respect the selected blur axis',async()=>{
  for(const name of ['Directional Shake','Heavy AMV Shake','Vertical Hit']){
    const {host,box,run}=await engine()
    run('comp.time=0')
    const o={...defaults(name),axis:76,motionBlur:true}
    await host.service('studio',studioPacket(name,o,placement[0]))
    const fx=box.effects.find(e=>e.matchName==='ADBE Motion Blur')
    assert.equal(fx.items.Direction.value,166)
    const length=fx.items['Blur Length']
    assert.equal(length.times[1],box.l.g.items['ADBE Position'].times[1])
    assert.ok(length.values[1]>0 && length.values.at(-1)===0)
    if(name==='Heavy AMV Shake'){
      const flash=box.effects.find(e=>e.matchName==='ADBE Exposure2').items.Exposure
      assert.equal(flash.times[1],length.times[1])
      assert.deepEqual([...flash.values.slice(0,3)],[0,1.2,0])
    }
  }
})
test('dissolve requires overlapping footage and keys only the top layer',async()=>{
  const {host,box,run,apply}=await engine()
  run('comp.time=1;l.outPoint=1;var next=layer(2);next.inPoint=1;comp.selectedLayers=[next,l];l.g.property("ADBE Opacity").value=78')
  await host.run()
  await assert.rejects(apply('Cinematic Dissolve'),/Overlap/)
  assert.equal(box.groups.length,0)
  run('l.outPoint=2.5')
  await host.run()
  await apply('Cinematic Dissolve')
  assert.deepEqual([...box.l.g.items['ADBE Opacity'].values],[78,0])
  assert.ok(!box.next.g.items['ADBE Opacity'])
})
test('provider inventory drift and unsupported controls fail without substituting effects',async()=>{
  const {box,run,host,apply}=await engine()
  run('var installed=app.effects;Object.defineProperty(app,"effects",{value:installed});installed.find(e=>e.matchName==="S_Glow").version="changed"')
  await assert.rejects(apply('S_Glow'),/inventory changed/)
  assert.equal(box.groups.length,0)
  await host.run()
  run(`var removed=[];
    l.g.addProperty=function(name){
      var fx=group();fx.matchName=name;fx.remove=function(){removed.push(name)};
      if(name==='PEDG')fx.property('Radius').name='Unknown';
      if(name==='BCC_GLOW')Object.assign(fx.property('Mix with Original'),{hasMin:true,minValue:0,hasMax:true,maxValue:1});
      return fx;
    }`)
  await assert.rejects(apply('Deep Glow'),/Unverified parameter/)
  await host.run()
  await assert.rejects(apply('BCC+ Glow'),/Unverified BCC mix range/)
  assert.deepEqual([...box.removed],['PEDG','BCC_GLOW'])
  assert.deepEqual([...box.groups],['begin','end','begin','end'])
})
test('word ranges are disjoint and each rebound key receives both temporal handles once',async()=>{
  const {box,run,host,apply}=await engine()
  run('l.property("ADBE Text Properties").property("ADBE Text Document").value.text="One two three";comp.time=.5')
  await host.run()
  await apply('Word-by-Word Pop')
  assert.equal(box.animators.length,3)
  for(const [i,a] of box.animators.entries()){
    const sel=a.selector.items
    assert.equal(sel['ADBE Text Range Advanced'].items['ADBE Text Range Type2'].value,3)
    assert.equal(sel['ADBE Text Percent Start'].value,100*i/3)
    assert.equal(sel['ADBE Text Percent End'].value,100*(i+1)/3)
    const scale=a.items['ADBE Text Animator Properties'].items['ADBE Text Scale 3D']
    assert.deepEqual(Array.from(scale.values,v=>v[0]),[42,128,91,103,100])
    assert.equal(scale.easeWrites,scale.numKeys)
    assert.equal(scale.ease[1][0].length,2)
    assert.ok(scale.ease[1][1][0].speed<0)
  }
})

test('individual tools validate before Undo and use separate layer spans',async()=>{
  for(const op of ['selection','adjust','camera']){
    const {host,run,box}=await engine()
    run(`var b=layer(2),created=[];l.inPoint=0;b.inPoint=1;b.outPoint=2;comp.selectedLayers=[l,b];
      comp.layers.addCamera=comp.layers.addNull=comp.layers.addSolid=function(){
        var a=layer(90+created.length);created.push(a);return a
      }`)
    await host.run()
    await host.service('structure','each|'+op+'|0')
    assert.deepEqual(Array.from(box.created,a=>[a.inPoint,a.outPoint]),[[1,2],[0,3]])
    if(op==='selection')assert.notEqual(box.l.parent,box.b.parent)
    assert.deepEqual([...box.groups],['begin','end'])
  }
  const {host,run,box}=await engine()
  run('l.locked=true;comp.selectedLayers=[l,layer(2)]')
  await host.run()
  await assert.rejects(host.service('structure','each|adjust|0'))
  assert.equal(box.groups.length,0)
})
test('quiet offbeats survive loud neighbors and spacing prefers the stronger transient',()=>{
  const job={task:'Music',state:'Completed',result:{mode:'onsets',rate:'16000',samples:'16000',
    hits:'[[0,9000,0],[2000,0,500],[4000,600,0],[4320,9900,0],[8000,0,240]]'}}
  assert.deepEqual(beatSamples(job,75,110,false,false),[0,2000,4320])
  assert.deepEqual(beatSamples(job,75,110,true,false),[0,4320])
  assert.deepEqual(beatSamples(job,75,110,false,true),[0,4320])
})

test('native velocity ramp preserves slip and last visible sample, eases both sides, refuses repeat',async()=>{
  for(const fps of [23.976,30,60]){
    const {run,host,box}=await engine()
    run(`comp.frameDuration=1/${fps};comp.frameRate=${fps}
      var FrameBlendingType={PIXEL_MOTION:2}
      l.canSetTimeRemapEnabled=true;l.source.duration=6;l.inPoint=.5;l.outPoint=2.5
      var remap=channel(0),old=l.property
      l.property=n=>n==='ADBE Time Remapping'?remap:old(n)
      remap.setValueAtTime=function(t,v){
        const i=this.times.filter(x=>x<t).length
        this.times.splice(i,0,t);this.values.splice(i,0,v);this.numKeys++
      }
      remap.setValueAtTime(-.25,0);remap.setValueAtTime(5.75,6)`)
    await host.run()
    await host.service('structure','velocity|1|1')
    const times=[.5,.5+(2-1/fps)/2,2.5-1/fps]
    assert.equal(box.remap.numKeys,3)
    assert.ok(times.every((t,i)=>Math.abs(t-box.remap.times[i])<1e-9))
    assert.deepEqual(Array.from(box.remap.values),Array.from(box.remap.times,t=>t+.25))
    assert.deepEqual(Array.from(box.remap.ease,e=>e[1][0].speed),[6,.4,6])
    assert.equal(box.l.frameBlendingType,2)
    assert.equal(box.comp.frameBlending,true)
    assert.equal(box.l.outPoint,2.5)
    assert.ok(Math.abs(box.l.g.items['ADBE Scale'].values[1][0]-1000/7)<.001)
    await assert.rejects(host.service('structure','velocity|1|1'),/remapping/)
    assert.deepEqual([...box.groups],['begin','end'])
  }
})
test('Cut Pulse splits at the touching edit and leaves clip Scale available for velocity',async()=>{
  const {run,host,box,apply}=await engine()
  run('var b=layer(2);b.inPoint=l.outPoint=1.5;comp.selectedLayers=[b,l];comp.time=.25')
  await host.run()
  await apply('Cut Pulse')
  const amounts=box.effects.filter(e=>e.matchName==='ADBE Radial Blur').map(e=>e.items.Amount)
  assert.equal(amounts.length,2)
  assert.equal(amounts[0].times.at(-1),1.5)
  assert.equal(amounts[1].times[0],1.5)
  assert.equal(amounts[1].values[0],15)
  assert.equal(box.l.g.items['ADBE Scale'],undefined)
})

test('AMV.6 transients survive opposite-phase stereo and alternating dynamics',async()=>{
  const {waveform}=await import('../src/selected-audio.ts')
  const data=new Float32Array(64000)
  const expected=Array.from({length:8},(_,i)=>4000+i*8000)
  expected.forEach((start,i)=>{
    for(let k=0;k<2080;k++){
      const t=k/16000
      data[start+k]=(i%2?.052:.61)*Math.exp(-36*t)*Math.sin(2*Math.PI*t*(i%2?2400:85))
    }
  })
  const inverse=data.map(x=>-x)
  const job=await waveform({length:data.length,numberOfChannels:2,getChannelData:i=>i?inverse:data},()=>{},()=>false)
  assert.deepEqual(beatSamples(job,75,110,false,false),expected)
})

test('nested trimmed audio maps to composition time and rejects overlapping stems',async()=>{
  const {host,run,box}=await engine()
  run(`var inner=layer(3);inner.hasAudio=inner.audioEnabled=true;inner.startTime=-.5;inner.inPoint=0;
    l.hasAudio=l.audioEnabled=true;l.startTime=.5;l.inPoint=.5;l.stretch=150;
    l.source=Object.assign(new CompItem(),{numLayers:1,layer(){return inner}})`)
  await host.run()
  assert.equal(host.context.audioPath,'/stem.wav')
  await host.service('beats','detect|Composition|all|9|0|Beat|%2Fstem.wav|4000,12000,20000')
  assert.deepEqual([...box.comp.markerProperty.times],[.875,1.625])
  run('l.source.numLayers=2')
  await host.run()
  assert.match(host.context.audioIssue,/Multiple audio/)
})

test('nearest beat stacks honor comp frames, effect order, and stack ownership',async()=>{
  for(const fps of [23.976,30,60])for(const frames of [1,2,3]){
    const {host,run,box}=await engine()
    run(`comp.frameRate=${fps};comp.frameDuration=1/comp.frameRate;var hit;
      comp.layers.addSolid=()=>hit=layer(80);
      var mark=new MarkerValue("Hit");mark.setParameters({motionKitBeat:"v1"});comp.markerProperty.setValueAtTime(24*comp.frameDuration,mark)`)
    await host.run()
    const name='Halftone Invert + Deep Glow'
    const path=studioPacket(name,{...defaults(name),frames},'Nearest Beat')
    await host.service('studio',path)
    assert.ok(Math.abs(box.hit.inPoint*fps-24)<1e-6)
    assert.ok(Math.abs(box.hit.outPoint*fps-24-frames)<1e-6)
    assert.deepEqual([...box.effects].map(e=>e.matchName),['S_HalfTone','ADBE Invert','PEDG'])
    assert.match(box.hit.comment,/MotionKit:PEDG/)
    run('comp.selectedLayers=[hit];hit.g.numProperties=3;effects.forEach((fx,i)=>hit.g.items[i+1]=fx)')
    await host.run()
    await host.service('studio','replace|'+path.replace('dots=84','dots=75'))
    assert.equal(box.effects[0].items['Dots Frequency'].value,75)
    assert.equal(box.effects.length,3)
    run('effects[0].items["Dots Frequency"].expression="value"')
    await host.run()
    await assert.rejects(host.service('studio','replace|'+path),/Unverified parameter/)
  }
})
