import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { dispatcher } from '../hosts/cep/build.mjs'
import { AfterEffects,packet } from '../src/bridge.ts'
import { recipes,treatment,treatmentPacket,saveTreatment,repeatTreatment } from '../src/treatments.ts'

const effects=['Geometry2','Mosaic','Motion Blur','Gaussian Blur 2','Glo2','Invert','Offset','Optics Compensation','Turbulent Displace']
  .map(n=>({matchName:'ADBE '+n,version:'1'}))
const base={mode:'builtin',frames:12,placement:'playhead',scope:'stack',seed:24,hz:4,amplitude:.04,decay:2,x:[1,.65,0],y:[.6,1,0]}
const context={host:'AE',fps:60,width:1080,height:1920,frames:200,playhead:65,shots:[{id:1,start:40,end:100}],effects}
const transitions={...context,shots:[...context.shots,{id:2,start:100,end:180}]}
const standard=await dispatcher(),candidate=await dispatcher(true)
function engine(source,cut=false){
  const box=vm.createContext({inventory:effects})
  const run=code=>vm.runInContext(code,box)
  run(`var $={global:this}, calls=[], hits=[], groups=[],keyCalls=[];
  function FootageItem(){} function CompItem(){} function AVLayer(){}
  var PropertyType={PROPERTY:1},PropertyValueType={OneD:1,TwoD:2,TwoD_SPATIAL:3},KeyframeInterpolationType={LINEAR:1,HOLD:2};
  function channel(name,vector){var times=[],values=[];return {canVaryOverTime:true,propertyValueType:vector?2:1,
    setValue:function(v){this.value=v},setValueAtTime:function(t,v){times.push(t);values.push(v);keyCalls.push([name,t,v])},
    nearestKeyIndex:function(t){return times.indexOf(t)+1},keyValue:function(k){return values[k-1]},keyTime:function(k){return times[k-1]},setInterpolationTypeAtKey:function(){}}}
  function parade(){var items=[];return {canAddProperty:function(n){return inventory.some(function(e){return e.matchName===n})},
    addProperty:function(n){var props={};var e={propertyIndex:items.length+1,matchName:n,property:function(p){
      var vector=(p==='ADBE Geometry2-0002'||p==='ADBE Offset-0001');
      return props[p]||(props[p]=channel(p,vector))}};items.push(e);return e},property:function(i){return items[i-1]}}}
  function anchor(id,start,end){return Object.assign(new AVLayer(),{id:id,name:'Shot '+id,index:id+3,startTime:0,inPoint:start/60,outPoint:end/60,enabled:true,selected:true,stretch:100,selectedProperties:[],property:function(){return parade()}})}
  var a=anchor(1,40,100),b=anchor(2,100,180),comp=Object.assign(new CompItem(),{id:4,name:'Test',time:65/60,frameRate:60,
    frameDuration:1/60,duration:200/60,width:1080,height:1920,pixelAspect:1,selectedLayers:${cut?'[b,a]':'[a]'},
    layers:{addSolid:function(color,name){var group=parade(),opacity=channel('Opacity');
      var l={name:name,moveBefore:function(target){this.index=target.index-1},property:function(n){return n==='ADBE Effect Parade'?group:{property:function(){return opacity}}}};
      hits.push(l);return l}}});
  var app={effects:inventory,version:'26.5.0',project:{revision:1,activeItem:comp,selection:[]},beginUndoGroup:function(){groups.push('begin')},endUndoGroup:function(){groups.push('end')}};`)
  run('(function(){'+source+'})()')
  const host=new AfterEffects({getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',evalScript:(s,cb)=>cb(run(s))},()=>{})
  return {host,box,run}
}
test('each recipe routes through the owner dispatcher and reads editable property keys back',async()=>{
  const unique=new Set()
  for(const [category,names] of Object.entries(recipes))for(const kind of Object.values(names)){
    const cut=category==='Transitions',ctx=cut?transitions:context
    const intent={...base,kind,frames:kind==='burst'?4:cut?8:12}
    const plan=treatment(intent,ctx),saved=saveTreatment(plan)
    assert.deepEqual(repeatTreatment(saved,ctx).plan,plan,kind)
    const {host,box}=engine(candidate,cut)
    await host.run();await host.service('treatment',treatmentPacket(plan))
    assert.deepEqual([...box.groups],['begin','end'],kind)
    assert.equal(box.hits.length,plan.layers.length,kind)
    assert.ok(box.keyCalls.length>0)
    for(let i=0;i<plan.layers.length;i++){
      assert.equal(Math.round(box.hits[i].inPoint*60),plan.layers[i].start)
      assert.equal(Math.round(box.hits[i].outPoint*60),plan.layers[i].end)
    }
    const signature=JSON.stringify([box.hits.map(h=>h.adjustmentLayer),box.keyCalls])
    // White and dark solids use different base colors on otherwise identical opacity tracks.
    if(kind!=='white'){assert.ok(!unique.has(signature),kind);unique.add(signature)}
    if(kind==='squeezeY'||kind==='squeezeX'){
      const axis=kind==='squeezeY'?'0003':'0004'
      const values=box.keyCalls.filter(k=>k[0]==='ADBE Geometry2-'+axis).map(k=>k[2])
      assert.equal(values.at(-1),100);assert.ok(values.some(v=>v<100))
    }
  }
})
test('candidate writes reject stale targets, bad samples, changed inventory and normal-build dispatch',async()=>{
  const plan=treatment({...base,kind:'squeezeY'},context),encoded=treatmentPacket(plan)
  for(const [script,mutate,body] of [[standard,'',encoded],[candidate,'app.project.revision++',encoded],
    [candidate,'app.effects=[]',encoded],[candidate,'',encoded.replace('1:65:hit','1:95:hit')],
    [candidate,'',encoded.replace('1:65:hit','1:65:bad')]]){
    const {host,run,box}=engine(script);await host.run();run(mutate)
    await assert.rejects(host.service('treatment',body));assert.equal(box.hits.length,0);assert.equal(box.groups.length,0)
  }
  const {host,box,run}=engine(candidate);await host.run()
  const raw=packet(['1-2-3-4','treatment',host.context.token,encoded])
  assert.equal(JSON.parse(run(raw)).status,'ok');assert.equal(JSON.parse(run(raw)).status,'error')
  assert.equal(box.hits.length,1)
})
test('frame placement, one-sided cuts and signed negative offsets',()=>{
  for(const [placement,at] of [['start',40],['playhead',65],['end',88]]){
    const l=treatment({...base,kind:'squeezeY',placement},context).layers[0]
    assert.deepEqual([l.start,l.end],[at,at+12])
  }
  for(const [side,start,end] of [['Incoming',100,104],['Outgoing',96,100]]){
    const plan=treatment({...base,kind:'push',side,frames:8},transitions)
    assert.equal(plan.layers.length,1);assert.deepEqual([plan.layers[0].start,plan.layers[0].end],[start,end])
  }
  const hit=treatment({...base,kind:'invert',offsetFrames:-2},context).layers[0]
  assert.deepEqual([hit.start,hit.end],[63,64])
})

function trimEngine(){
  const env=engine(candidate),{run}=env
  run(`
  var BlendingMode={NORMAL:1}, objects=[],nextId=10;
  function makeLayer(parent,source,name,start,first,end){
    var t=start,low=first,high=end,l=Object.assign(new AVLayer(),{id:nextId++,name:name,source:source,enabled:true,locked:false,
      blendingMode:1,stretch:100,selectedProperties:[],numProperties:0,parent:null,selected:false,
      property:function(){return {active:false,numProperties:0}},copyToComp:function(dest){
        var copy=makeLayer(dest,source,name,t,low,high);dest.stack.pop();dest.stack.unshift(copy);
      },moveBefore:function(w){parent.stack.splice(parent.stack.indexOf(this),1);parent.stack.splice(parent.stack.indexOf(w),0,this)},
      remove:function(){parent.stack.splice(parent.stack.indexOf(this),1)}});
    Object.defineProperties(l,{index:{get:function(){return parent.stack.indexOf(l)+1}},startTime:{get:function(){return t},set:function(v){low+=v-t;high+=v-t;t=v}},
      inPoint:{get:function(){return low},set:function(v){low=v}},outPoint:{get:function(){return high},set:function(v){high=v}}});
    parent.stack.push(l);return l;
  }
  function scene(name){
    var c=Object.assign(new CompItem(),{id:nextId++,name:name,time:0,frameDuration:.04,frameRate:25,width:1920,height:1080,
      displayStartTime:0,pixelAspect:1,duration:4,stack:[],layer:function(i){return this.stack[i-1]},
      duplicate:function(){var copy=scene(name+' copy');this.stack.forEach(function(l){makeLayer(copy,l.source,l.name,l.startTime,l.inPoint,l.outPoint)});return copy}});
    Object.defineProperties(c,{numLayers:{get:function(){return this.stack.length}},selectedLayers:{get:function(){return this.stack.filter(function(l){return l.selected})}}});
    c.layers={precompose:function(indices,name){
      var child=scene(name),group=indices.map(function(i){return c.layer(i)}),top=indices[0]-1;
      group.forEach(function(l){makeLayer(child,l.source,l.name,l.startTime,l.inPoint,l.outPoint);l.remove()});
      var w=makeLayer(c,child,name,0,0,c.duration);c.stack.pop();c.stack.splice(top,0,w);w.selected=true;child.usedIn=[c];return child;
    }};
    objects.push(c);return c;
  }
  comp=scene('Parent');var srcA=Object.assign(new FootageItem(),{id:1}),srcB=Object.assign(new FootageItem(),{id:2});
  makeLayer(comp,srcA,'A',17/25,24/25,72/25).selected=true;makeLayer(comp,srcB,'B',60/25,60/25,96/25).selected=true;
  app.project.activeItem=comp;app.project.item=function(i){return objects[i-1]};
  Object.defineProperty(app.project,'numItems',{get:function(){return objects.length}});
  function spans(c){return c.stack.map(function(l){return [l.source.id,l.startTime,l.inPoint,l.outPoint].map(function(v,i){return i?Math.round(v*25):v})})}
  `)
  return env
}
test('owner grouped trim, slip and duplicate-parent expansion preserve source frames',async()=>{
  const {host,run,box}=trimEngine()
  const original=run('JSON.stringify(spans(comp))')
  await host.run();await host.service('trimGroup')
  assert.equal(run('Math.round(comp.stack[0].source.duration*25)'),72)
  assert.equal(run('JSON.stringify(spans(comp.stack[0].source))'),'[[1,-7,0,48],[2,36,36,72]]')
  await host.run();await host.service('unpack')
  assert.equal(run('JSON.stringify(spans(objects[objects.length-1]))'),original)
  assert.equal(run('comp.numLayers'),1)
  run('comp.layer(1).outPoint-=.04')
  await host.run();await assert.rejects(host.service('unpack'),/changed/)
  assert.deepEqual([...box.groups],['begin','end','begin','end'])
  const individual=trimEngine()
  await individual.host.run();await individual.host.service('trimEach')
  assert.equal(individual.run('JSON.stringify(comp.stack.map(l=>[Math.round(l.startTime*25),Math.round(l.source.duration*25)]))'),'[[24,48],[60,36]]')
})
test('owner palette retains alpha and refuses animated color properties before Undo opens',async()=>{
  const {host,run,box}=engine(candidate)
  run('PropertyValueType.COLOR=8;var paint={propertyType:1,propertyDepth:0,selectedKeys:[],propertyValueType:8,value:[1,1,1,.42],numKeys:0,setValue(v){this.value=v}};a.selectedProperties=[paint]')
  await host.run();await host.service('palette','props:#ff0000')
  assert.deepEqual([...box.paint.value],[1,0,0,.42])
  run('paint.numKeys=2');await host.run();await assert.rejects(host.service('palette','props:#000000'))
  assert.equal(box.groups.length,2)
})

test('direct Move All and Decompose restore supported order, offsets and source comp',async()=>{
  const {host,run}=trimEngine()
  const original=run('JSON.stringify(spans(comp))')
  await host.run()
  await host.service('structure','move|0')
  assert.equal(run('comp.numLayers'),1)
  assert.deepEqual(JSON.parse(run('JSON.stringify([comp.layer(1).startTime,comp.layer(1).inPoint,comp.layer(1).outPoint,comp.layer(1).source.duration].map(v=>Math.round(v*25)))')),[24,24,96,72])
  assert.equal(run('JSON.stringify(spans(comp.layer(1).source))'),'[[1,-7,0,48],[2,36,36,72]]')
  await host.service('structure','restore|0')
  assert.equal(run('JSON.stringify(spans(comp))'),original)
  assert.equal(run('objects[1].numLayers'),2)
  const single=trimEngine()
  single.run('comp.duration=25;comp.stack.length=0;makeLayer(comp,srcA,"Clip",2,5,10).selected=true')
  await single.host.run()
  await single.host.service('structure','move|0')
  assert.deepEqual(JSON.parse(single.run('JSON.stringify([comp.layer(1).startTime,comp.layer(1).inPoint,comp.layer(1).outPoint,comp.layer(1).source.duration])')),[5,5,10,5])
  assert.deepEqual(JSON.parse(single.run('JSON.stringify([comp.layer(1).source.layer(1).startTime,comp.layer(1).source.layer(1).inPoint,comp.layer(1).source.layer(1).outPoint])')),[-3,0,5])
  await single.host.service('structure','restore|0')
  assert.deepEqual(JSON.parse(single.run('JSON.stringify([comp.layer(1).startTime,comp.layer(1).inPoint,comp.layer(1).outPoint])')),[2,5,10])
  const changed=trimEngine()
  await changed.host.run()
  await changed.host.service('structure','move|0')
  changed.run('comp.layer(1).timeRemapEnabled=true')
  await assert.rejects(changed.host.service('structure','restore|0'),/retiming/)
  assert.equal(changed.run('comp.numLayers'),1)
})

test('Move All handles fractional frame rates, subframe bounds, negative start times and single undo',async()=>{
  for(const [fps,fd] of [[23.976,1001/24000],[29.97,1001/30000],[59.94,1001/60000]]){
    const {host,run,box}=trimEngine()
    const inF=120,outF=240,startF=72
    run(`comp.frameRate=${fps};comp.frameDuration=${fd};comp.duration=${500*fd};comp.stack.length=0;
      makeLayer(comp,srcA,'Fractional',${startF*fd},${inF*fd},${outF*fd}).selected=true`)
    await host.run()
    await host.service('structure','move|0')
    assert.ok(Math.abs(run('comp.layer(1).startTime')-inF*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).inPoint')-inF*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).outPoint')-outF*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).source.duration')-(outF-inF)*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).source.layer(1).startTime')-(startF-inF)*fd)<1e-9)
    assert.deepEqual([...box.groups],['begin','end'])
    await host.service('structure','restore|0')
    assert.ok(Math.abs(run('comp.layer(1).startTime')-startF*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).inPoint')-inF*fd)<1e-9)
    assert.ok(Math.abs(run('comp.layer(1).outPoint')-outF*fd)<1e-9)
  }
  const sub=trimEngine()
  sub.run('comp.frameRate=24;comp.frameDuration=1/24;comp.duration=25;comp.stack.length=0;makeLayer(comp,srcA,"Subframe",4.5,5.01,10.02).selected=true')
  await sub.host.run()
  await sub.host.service('structure','move|0')
  assert.ok(Math.abs(sub.run('comp.layer(1).inPoint')-5.01)<1e-6)
  assert.ok(Math.abs(sub.run('comp.layer(1).outPoint')-10.02)<1e-6)
  assert.equal(sub.run('Math.round(comp.layer(1).source.duration*24)'),121)
  const neg=trimEngine()
  neg.run('comp.duration=25;comp.stack.length=0;makeLayer(comp,srcA,"Neg",-3,-2,5).selected=true')
  await neg.host.run()
  await neg.host.service('structure','move|0')
  assert.deepEqual(JSON.parse(neg.run('JSON.stringify([comp.layer(1).startTime,comp.layer(1).inPoint,comp.layer(1).outPoint,comp.layer(1).source.duration])')),[-2,-2,5,7])
  assert.deepEqual(JSON.parse(neg.run('JSON.stringify([comp.layer(1).source.layer(1).startTime,comp.layer(1).source.layer(1).inPoint,comp.layer(1).source.layer(1).outPoint])')),[-1,0,7])
  await neg.host.service('structure','restore|0')
  assert.deepEqual(JSON.parse(neg.run('JSON.stringify([comp.layer(1).startTime,comp.layer(1).inPoint,comp.layer(1).outPoint])')),[-3,-2,5])
})

test('automatic sync resolves newly selected layer without manual refresh and rejects mid-flight drift',async()=>{
  const {host,run,box}=trimEngine()
  run('comp.duration=25;comp.stack.length=0;var a=makeLayer(comp,srcA,"A",0,1,4),b=makeLayer(comp,srcB,"B",2,5,10);a.selected=true')
  await host.run()
  assert.equal(host.context.selection.layers,1)
  // User switches selection in AE without clicking Refresh
  run('comp.layer(1).selected=false;comp.layer(2).selected=true')
  const [ok1,ok2]=await Promise.all([host.sync(0),host.sync(0)])
  assert.equal(ok1,true);assert.equal(ok2,true)
  await host.service('structure','move|0',true)
  assert.deepEqual(JSON.parse(run('JSON.stringify([comp.layer(2).startTime,comp.layer(2).inPoint,comp.layer(2).outPoint,comp.layer(2).source.duration])')),[5,5,10,5])
  assert.deepEqual([...box.groups],['begin','end'])
  // Mid-flight drift after sync is rejected by JSX before Undo without retry
  await host.sync(0)
  run('comp.layer(1).selected=true')
  await assert.rejects(host.service('structure','move|0',true),/changed/)
  assert.deepEqual([...box.groups],['begin','end'])
})

test('individual precomps retain each source and range in a single Undo',async()=>{
  const {host,run,box}=trimEngine()
  await host.run()
  await host.service('structure','each|move|0')
  assert.deepEqual(JSON.parse(run('JSON.stringify(comp.stack.map(w=>[w.source.numLayers,w.source.layer(1).source.id,w.inPoint*25,w.outPoint*25]))')),[[1,1,24,72],[1,2,60,96]])
  assert.deepEqual([...box.groups],['begin','end'])
})

test('individual Move All accepts a source-less layer and footage with effects',async()=>{
  const {host,run}=trimEngine()
  run(`comp.layer(1).source=null
    comp.layer(2).property=function(n){return {active:false,numProperties:n==='ADBE Effect Parade'?1:0}}`)
  await host.run()
  await host.service('structure','each|move|0')
  assert.equal(run('comp.layer(1).source.layer(1).source'),null)
  assert.equal(run('comp.layer(2).source.layer(1).source.id'),2)
})
