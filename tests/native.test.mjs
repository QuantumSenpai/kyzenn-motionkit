import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { dispatcher, samples as tables } from '../hosts/cep/build.mjs'
import { capability, gate } from '../src/capabilities.ts'
import { action, commands, named, parsePreset, recipe, sample, validate } from '../src/core.ts'
import { curves, ease, splitText } from '../src/math.ts'
import { AfterEffects, detect, packet } from '../src/bridge.ts'
import { inspect, assemble, transaction, addMarker } from '../hosts/uxp/premiere.ts'

const script = await dispatcher()
const output = { width: 1080, height: 1920, photos: [], quality: 'Balanced', units: [] }
function fixture() {
  const box = vm.createContext()
  const run = (s) => vm.runInContext(s, box)
  run(`
    var calls=[], AutoOrientType={NO_AUTO_ORIENT:0},PropertyType={PROPERTY:1},
      KeyframeInterpolationType={LINEAR:1,BEZIER:2,HOLD:3},PropertyValueType={OneD:1,TwoD:2};
    function KeyframeEase(speed,influence){this.speed=speed;this.influence=influence}
    function AVLayer(){}
    function CompItem(){}
    function FootageItem(){}
    var comp=new CompItem(), layer=new AVLayer(), rotation={value:0,setValue:function(v){this.value=v;calls.push(v)}};
    Object.assign(layer,{id:1,index:1,enabled:true,selectedProperties:[],inPoint:0,outPoint:3,startTime:0,
      property:function(){return {property:function(){return rotation}}}})
    Object.assign(comp,{width:1920,height:1080,id:7,name:'Test',time:0,frameRate:30,frameDuration:1/30,duration:120,selectedLayers:[layer]})
    var app={version:'26.5.0',project:{activeItem:comp,selection:[],revision:1},
      beginUndoGroup:function(){calls.push('begin')},endUndoGroup:function(){calls.push('end')}}
  `)
  run(
    script.replace(
      /return \{\s*dispatch:\s*dispatch\s*\}/,
      'this.testApi={compile:compile,vector:vector,temporal:temporal,readCurve:readCurve};return {dispatch:dispatch}',
    ),
  )
  const cep = {
    getHostEnvironment: () => JSON.stringify({ appId: 'AEFT', appVersion: '26.5.0' }),
    evalScript: (source, cb) => cb(run(source)),
  }
  const host = new AfterEffects(cep, () => {})
  return { run, box, cep, host, ...box.testApi }
}
test('explicit preview, no fallback for missing or incompatible CEP', () => {
  assert.equal(detect(), 'Preview')
  assert.equal(detect(undefined, true), 'Host unavailable')
  const { cep } = fixture()
  assert.equal(detect(cep), 'Connected')
  cep.getHostEnvironment = () => '{"appId":"AEFT","appVersion":"25.2"}'
  assert.equal(detect(cep), 'Unsupported version')
  cep.getHostEnvironment = () => 'bad'
  assert.equal(detect(cep), 'Disconnected')
})
test('all command contracts, gates, migration and invalid text', () => {
  assert.equal(commands.length, 79)
  for (const c of commands)
    for (const host of ['AE', 'Pr']) {
      const rule = capability(c, host)
      assert.equal(rule.minimumVerified, null)
      assert.ok(rule.limit && rule.output && rule.permission && rule.cost && rule.api)
      assert.ok(gate(c, host, { name: '', selection: {} }))
    }
  const old = action(named('Layer stagger'))
  delete old.params.frames
  assert.equal(parsePreset(JSON.stringify(recipe('old', [old]))).actions[0].params.frames, 5)
  assert.ok(validate(named('Precompose'), { name: '../invalid' }).length)
})
test('fixed dispatch, identity, duplicate protection, injection, cleanup on interrupted write', async () => {
  const { host, run, box } = fixture()
  await host.run()
  assert.equal(host.state, 'Connected')
  const cmd = action(named('Rotation'))
  const encoded = packet(['1-2-3-4', cmd.id, host.context.token, 90, 1080, 1920, 'Lite', 0, 0])
  const forged = encoded.replace('|90|', '|999|')
  assert.equal(JSON.parse(run(forged)).status, 'error')
  assert.equal(JSON.parse(run(encoded)).status, 'ok')
  assert.equal(JSON.parse(run(encoded)).status, 'error')
  assert.deepEqual([...box.calls], ['begin', 90, 'end'])
  assert.doesNotMatch(packet(['");alert(2);//\nবাংলা']), /alert\(/)
  run('comp.time=1')
  await host.run([cmd], () => output)
  assert.match(host.message, /changed/)
  await host.run()
  run('rotation.setValue=function(){throw Error("Interrupted")}')
  await host.run([cmd], () => output)
  assert.match(host.message, /Interrupted/)
  assert.deepEqual([...box.calls].slice(-2), ['begin', 'end'])
  assert.equal(host.busy, false)
})
test('selection gate, preflight all steps, no overlapping dispatch, cancellable between steps', async () => {
  const { host, box, run, cep } = fixture(),
    cmd = action(named('Rotation'))
  run('layer.locked=true')
  await host.run()
  assert.match(host.reason(named('Rotation')), /unlocked/)
  run('layer.locked=false')
  await host.run()
  await host.run([cmd, { id: 'macro', params: {} }], () => output)
  assert.equal(box.calls.length, 0)
  await host.run()
  let resume
  cep.evalScript = (s, cb) => {
    resume = () => cb(run(s))
  }
  const task = host.run([cmd, cmd], () => output)
  await host.run([cmd], () => output)
  host.cancel = true
  resume()
  await task
  assert.deepEqual([...box.calls], ['begin', 45, 'end'])
  assert.match(host.message, /Stopped/)
})
test('rotated scaled anchor delta preserves screen coordinates', () => {
  const { vector } = fixture()
  for (const a of [-81, 0, 90, 180])
    for (const s of [
      [50, 200],
      [-100, 30],
    ]) {
      const before = vector(120, -35, s, a),
        delta = vector(70, 5, s, a),
        after = vector(50, -40, s, a)
      for (let i = 0; i < 2; i++) assert.ok(Math.abs(delta[i] + after[i] - before[i]) < 1e-8)
    }
})
const rates = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60]
test('native ease reconstruction over both signs and zero, subframe dt, all target rates', () => {
  const { temporal } = fixture()
  for (const fps of rates)
    for (const dt of [1 / fps, 0.00001])
      for (const [name, c] of Object.entries(curves)) {
        if (name === 'Linear') continue
        const delta = [-31, 0, 14],
          a = temporal(c, delta, dt, false),
          b = temporal(c, delta, dt, true)
        for (let i = 0; i < 3; i++) {
          const x = a[i].influence / 100,
            y = b[i].influence / 100
          if (!delta[i]) {
            assert.equal(a[i].speed, 0)
            continue
          }
          const rebuilt = [x, (x * a[i].speed * dt) / delta[i], 1 - y, 1 - (y * b[i].speed * dt) / delta[i]]
          for (let j = 0; j <= 100; j++)
            assert.ok(Math.abs(ease(j / 100, name, c) - ease(j / 100, name, rebuilt)) < 0.002, name)
        }
      }
})
test('dispatcher writes selected scalar intervals only and reads back cubic values', async () => {
  const { host, run } = fixture()
  run(`var p={propertyType:1,propertyValueType:1,selectedKeys:[1,2],numKeys:2,
    keyValue:k=>k===1?100:20,keyTime:k=>k/30,isInterpolationTypeValid:()=>true,
    incoming:{},outgoing:{},keyInInterpolationType:()=>2,keyOutInterpolationType:()=>2,
    keyInTemporalEase:k=>p.incoming[k]||[new KeyframeEase(0,33)],keyOutTemporalEase:k=>p.outgoing[k]||[new KeyframeEase(0,33)],
    keyTemporalAutoBezier:()=>false,keyTemporalContinuous:()=>false,setInterpolationTypeAtKey:()=>{},
    setTemporalEaseAtKey:(k,a,b)=>{p.incoming[k]=a;p.outgoing[k]=b}}
    layer.selectedProperties=[p]`)
  await host.run()
  const cmd = action(named('Curve editor'))
  await host.run([cmd], () => output)
  assert.deepEqual(host.context.curve, curves.Smooth)
  run('p.keyTime=()=>0')
  await host.run()
  await host.run([cmd], () => output)
  assert.match(host.message, /too short/)
})
test('all supported generator descriptions deterministic, finite, bounded and Unicode safe', () => {
  const { compile, box } = fixture()
  const photos = [
    { id: 1, width: 800, height: 1600, name: 'a' },
    { id: 2, width: 2400, height: 1080, name: 'b' },
  ]
  let count = 0
  for (const def of commands.filter(
    (c) => ['Shape', 'Typography', 'Figma', 'Reels'].includes(c.category) && capability(c, 'AE').supported,
  )) {
    const p = def.defaults
    const r = {
      ...output,
      p,
      command: def.id,
      c: { ...def, index: commands.filter((c) => c.category === def.category).indexOf(def) },
      photos: photos.map((v) => ({ ...v, duration: 2, x: 35, y: 70 })),
      units: splitText(sample + '\n\nবাংলা हिन्दी', 'Paragraph').map((s) => splitText(s, 'Character')),
    }
    for (const fps of rates) {
      const ctx = { photos, comp: { fps } }
      const data = compile(r, box.comp, ctx)
      assert.ok(data.layers.length && data.layers.length <= 96)
      assert.deepEqual(data, compile(r, box.comp, ctx))
      for (const layer of data.layers) assert.ok(layer.pos.every(Number.isFinite) && layer.to > layer.from)
    }
    count++
  }
  assert.equal(count, 53)
})
test('Premiere inspection, native tick identity, transactions and stale project rejection', async () => {
  const actions = [],
    ticks = { seconds: 1.001, ticks: '254270016000' }
  const markers = { getMarkers: () => actions, createAddMarkerAction: (_, type, at) => ({ type, at }) }
  const seq = {
    guid: 'seq',
    name: 'Synthetic',
    getFrameSize: () => ({ width: 1920, height: 1080 }),
    getSettings: () => ({ getVideoFrameRate: () => ({ value: 29.97 }) }),
    getSelection: () => ({ getTrackItems: () => [] }),
    getPlayerPosition: () => ticks,
  }
  const project = {
    guid: 'project',
    name: 'Disposable',
    getActiveSequence: () => seq,
    lockedAccess: (f) => f(),
    executeTransaction: (f) => {
      f({ addAction: (a) => actions.push(a) })
      return true
    },
  }
  const api = {
    Project: { getActiveProject: () => project },
    ProjectUtils: { getSelection: () => ({ getItems: () => [] }) },
    Markers: { getMarkers: () => markers },
    Marker: { MARKER_TYPE_COMMENT: 'Comment' },
    TickTime: {},
  }
  const s = await inspect(api)
  assert.ok(s.lines.join().includes('29.970'))
  await addMarker(api, s)
  assert.equal(actions[0].at, ticks)
  assert.throws(
    () => transaction({ ...project, executeTransaction: () => false }, 'failed', () => []),
    /failed/,
  )
  await assert.rejects(assemble(api, s, 'reels.photo-stack', 'Rotate', 10, 12), /Select/)
  api.Project.getActiveProject = () => null
  await assert.rejects(addMarker(api, s), /changed/)
})
test('frame stagger preserves duration for all rates, Indic conjuncts stay intact', async () => {
  assert.deepEqual(splitText('क्षক্ষ', 'Character'), ['क्ष', 'ক্ষ'])
  for (const fps of rates) {
    const { host, run, box } = fixture()
    run(`comp.frameDuration=1/${fps};comp.frameRate=${fps};
      var second=Object.assign(new AVLayer(),layer,{index:2,id:2});comp.selectedLayers.push(second)`)
    await host.run()
    const a = action(named('Layer stagger'))
    Object.assign(a.params, { unit: 'Frames', frames: 17 })
    await host.run([a], () => output)
    assert.ok(Math.abs(box.second.startTime - 17 / fps) < 1e-9)
    assert.equal(box.second.outPoint - box.second.inPoint, 3)
  }
})
test('Premiere rotation is confined to a newly created sequence with readback', async () => {
  let value = 0
  const param = {
    displayName: 'Rotation',
    isTimeVarying: () => false,
    getStartValue: () => ({ value: { value } }),
    createKeyframe: (x) => x,
    createSetValueAction: (x) => () => {
      value = x
    },
  }
  const component = { getMatchName: () => 'AE.ADBE Motion', getParamCount: () => 1, getParam: () => param }
  const clip = {
    getStartTime: () => 0,
    getEndTime: () => 1,
    getComponentChain: () => ({ getComponentCount: () => 1, getComponentAtIndex: () => component }),
  }
  const seq = {
    guid: 'new',
    getVideoTrack: () => ({ getTrackItems: () => [clip] }),
    getSettings: () => ({ getVideoFrameRate: () => ({ value: 30 }) }),
  }
  const project = {
    guid: 'p',
    createSequenceFromMedia: () => seq,
    lockedAccess: (f) => f(),
    executeTransaction: (f) => {
      f({
        addAction: (a) => {
          a()
          return true
        },
      })
      return true
    },
  }
  const api = { Project: { getActiveProject: () => project }, Constants: { TrackItemType: { CLIP: 1 } } }
  const s = { project, stills: [{}], sequence: { guid: 'old' } }
  await assemble(api, s, 'reels.photo-stack', 'Rotate', -45, 12)
  assert.equal(value, -45)
  await assert.rejects(
    assemble(api, { ...s, sequence: seq }, 'reels.photo-stack', 'Rotate', 90, 12),
    /not confirmed/,
  )
  assert.equal(value, -45)
})
test('procedural linear samples bound normalized deviation', () => {
  for (const name of ['Spring', 'Bounce', 'Elastic']) {
    const samples = tables[name],
      size = 100 * (samples.length - 1)
    let error = 0
    for (let i = 0; i < size; i++) {
      const a = Math.floor(i / 100),
        t = (i % 100) / 100
      error = Math.max(error, Math.abs(samples[a] * (1 - t) + samples[a + 1] * t - ease(i / size, name)))
    }
    assert.ok(error < 0.02, name + ' ' + error)
  }
})
test('speaker filename checks are read-only and protect existing mattes', async () => {
  const { host, run, box } = fixture()
  run(`var TrackMatteType={ALPHA:1}
  function still(name){return Object.assign(new FootageItem(),{file:{name},mainSource:{isStill:true,hasAlpha:true}})}
  layer.index=2;layer.source=still('portrait.jpg')
  var matte=Object.assign(new AVLayer(),{enabled:false,source:still('matte.png')})
  comp.layer=index=>index===1?matte:null
  layer.setTrackMatte=m=>{layer.trackMatteLayer=m;layer.hasTrackMatte=true}`)
  await host.run()
  await host.run([action(named('Select portrait'))], () => output)
  assert.match(host.message, /Portrait matched/)
  assert.equal(box.calls.length, 0)
  const a = action(named('Add subject matte'))
  await host.run([a], () => output)
  assert.equal(box.layer.trackMatteLayer, box.matte)
  await host.run([a], () => output)
  assert.match(host.message, /protected/)
  assert.deepEqual([...box.calls], ['begin', 'end'])
})
test('CEP service routes recheck markers, local paths and stale project context', async () => {
  const { host, run, box } = fixture()
  run(`comp.selectedProperties=[];app.project.numItems=0
 var MarkerValue=function(comment){this.comment=comment}
 comp.markerProperty={numKeys:0,nearestKeyIndex:()=>1,keyTime:()=>comp.time,keyValue:()=>({comment:'MotionKit'}),setValueAtTime(){this.numKeys++}}
 var File=function(path){this.exists=true;this.length=123;this.fsName=path}
 var ImportOptions=function(file){this.file=file;this.canImportAs=()=>true}
 var ImportAsType={FOOTAGE:1}
 app.project.importFile=o=>({name:'Test',file:o.file})
 `)
  await host.run()
  assert.match(await host.service('doctor'), /0 findings/)
  assert.equal(box.calls.length, 0)
  assert.match(await host.service('marker'), /read back/)
  await assert.rejects(host.service('marker'), /already/)
  await host.run()
  await assert.rejects(host.service('import', '/tmp/../example.mov'), /Invalid/)
  await host.run()
  assert.match(await host.service('import', '/tmp/ছবি #1.mov'), /Imported/)
  run('comp.time=2')
  await assert.rejects(host.service('marker'), /changed/)
  assert.deepEqual([...box.calls], ['begin', 'end', 'begin', 'end'])
})
test('Premiere output import confirms project identity and readback', async () => {
  const { importVerified } = await import('../hosts/uxp/premiere.ts')
  const items = [],
    root = { getItems: () => items },
    path = '/tmp/ফাইল #1.mov'
  const project = { guid: 'scratch', getRootItem: () => root, importFiles: () => true }
  const api = {
    Project: { getActiveProject: () => project },
    ProjectItem: { cast: (x) => x },
    ClipProjectItem: { cast: (x) => x },
  }
  await assert.rejects(importVerified(api, { project }, [path]), /unconfirmed/)
  project.importFiles = () => {
    items.push({ name: path.split('/').pop(), isOffline: () => false, getMediaFilePath: () => path })
    return true
  }
  assert.match(await importVerified(api, { project }, [path]), /Confirmed/)
  assert.match(await importVerified(api, { project }, [path]), /Already/)
  assert.equal(items.length, 1)
})
