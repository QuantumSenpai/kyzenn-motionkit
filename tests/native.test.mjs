import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { dispatcher, samples as tables } from '../hosts/cep/build.mjs'
import { capability, gate } from '../src/capabilities.ts'
import { action, commands, named, parsePreset, recipe, sample, validate } from '../src/core.ts'
import { curves, ease, splitText } from '../src/math.ts'
import { AfterEffects, detect, packet } from '../src/bridge.ts'
import { candidate } from '../src/ae-version.ts'
import { inspect, assemble, transaction, addMarker } from '../hosts/uxp/premiere.ts'

const script = await dispatcher()
const output = { width: 1080, height: 1920, photos: [], quality: 'Balanced', units: [] }
function fixture() {
  const box = vm.createContext()
  const run = (s) => vm.runInContext(s, box)
  run(`
    var $={global:this};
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
    '(function(){' + script.replace(
      /return \{\s*dispatch:\s*dispatch\s*\}/,
      'this.testApi={compile:compile,vector:vector,temporal:temporal,readCurve:readCurve,keysWork:keysWork,beatMarkers:beatMarkers,pixelStack:pixelStack};return {dispatch:dispatch}',
    ) + '})()',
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
  const markers = {
    getMarkers: () => actions,
    createAddMarkerAction: (name, type, at) => ({ type, at, getStart: () => at, getName: () => name }),
  }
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
  api.Markers.getMarkers = async () => {
    project.getActiveSequence = () => ({ ...seq, guid: 'other' })
    return markers
  }
  await assert.rejects(addMarker(api, s), /sequence changed/)
  api.Markers.getMarkers = () => markers
  project.getActiveSequence = () => ({ ...seq, getPlayerPosition: () => ({ ticks: '254270016001' }) })
  await assert.rejects(addMarker(api, s), /Playhead changed/)
  assert.equal(actions.length, 0)
  project.getActiveSequence = () => seq
  await addMarker(api, s)
  await assert.rejects(addMarker(api, s), /already/)
  assert.equal(actions.length, 1)
  const original = actions.pop()
  markers.createAddMarkerAction = () => ({ ...original, getName: () => 'wrong' })
  await assert.rejects(addMarker(api, s), /unconfirmed/)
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
test('AE environment and packaged dispatcher enforce the manifest minor range', async () => {
  for (const version of ['26.4', '26.5.0', '26.9', '26.10', '26.50', '26.5x', '26.5.', '26.5.foo', '27.0']) {
    const { host, box, cep } = fixture()
    const ok = version === '26.5.0' || version === '26.9'
    box.app.version = version
    await host.run()
    assert.equal(host.state === 'Connected', ok, version)
    cep.getHostEnvironment = () => JSON.stringify({ appId: 'AEFT', appVersion: version })
    assert.equal(detect(cep) === 'Connected', ok, version)
  }
})

test('one signed segment per property, preserved sides and stable repeated samples', () => {
  const { keysWork, readCurve, box } = fixture()
  const input = [0, 100, 25, 75],
    inside = {},
    outside = {},
    types = {}
  let writes = 0
  const p = {
    propertyType: 1,
    propertyValueType: 1,
    numKeys: 4,
    selectedKeys: [2, 3],
    keyValue: (k) => input[k - 1],
    keyTime: (k) => (k - 1) * 0.4,
    isInterpolationTypeValid: () => true,
    keyInInterpolationType: (k) => types[k]?.[0] ?? 1,
    keyOutInterpolationType: (k) => types[k]?.[1] ?? 1,
    keyTemporalContinuous: () => false,
    keyTemporalAutoBezier: () => false,
    keyInTemporalEase: (k) => inside[k] ?? [{ speed: 12, influence: 35 }],
    keyOutTemporalEase: (k) => outside[k] ?? [{ speed: 42, influence: 45 }],
    setInterpolationTypeAtKey: (k, a, b) => (types[k] = [a, b]),
    setTemporalEaseAtKey: (k, a, b) => {
      writes++
      inside[k] = a
      outside[k] = b
    },
  }
  const apply = (side) =>
    keysWork({ c: { name: 'Curve editor' }, p: { mode: 'Smooth', side } }, box.comp, [
      { selectedProperties: [p, p] },
    ])()
  for (let i = 1; i <= 2; i++) {
    apply()
    assert.equal(writes, 2 * i)
    assert.deepEqual(types, { 2: [1, 2], 3: [2, 1] })
    assert.equal(inside[2][0].speed, 12)
    assert.equal(outside[3][0].speed, 42)
    const rebuilt = readCurve(p, [2, 3])
    for (const x of [0.2, 0.5, 0.8])
      assert.equal(100 - 75 * ease(x, 'Custom', rebuilt), 100 - 75 * ease(x, 'Smooth'))
  }
  input[2] = 100
  apply('Incoming')
  assert.equal(writes, 5)
  assert.equal(inside[3][0].speed, 0)
  types[2][1] = 3
  assert.throws(() => apply(), /Hold/)
  p.selectedKeys = [1, 3]
  assert.throws(() => apply(), /adjacent/)
})

import { beatMarkers } from '../hosts/uxp/premiere.ts'
test('Premiere beat ownership, repeats, changed markers and removal', async () => {
  const rows = []
  const marker = (ticks, name, owner) => ({
    getStart: () => ({ ticks }),
    getName: () => name,
    getComments: () => owner,
    getDuration: () => ({ ticks: '0' }),
    getType: () => 1,
    getColorIndex: () => 1,
  })
  const markers = {
    getMarkers: () => rows,
    createAddMarkerAction: (label, type, t, d, owner) => () => rows.push(marker(t.ticks, label, owner)),
    createRemoveMarkerAction: (m) => () => rows.splice(rows.indexOf(m), 1),
  }
  const seq = { guid: 'a', getEndTime: () => ({ ticks: '101' }), getPlayerPosition: () => ({ ticks: '0' }) }
  const project = {
    guid: 'p',
    getActiveSequence: () => seq,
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
  const api = {
    Project: { getActiveProject: () => project },
    Markers: { getMarkers: () => markers },
    Marker: {},
    TickTime: { createWithTicks: (ticks) => ({ ticks }) },
  }
  const session = { project, sequence: seq, sequenceId: 'a', ticks: '0', playhead: { ticks: '0' } }
  rows.push(marker('50', 'editor', ''), marker('75', 'renamed', 'MotionKit/a'))
  const apply = (remove) => beatMarkers(api, session, ['50', '75', '100', '100'], 'a', remove)
  const receipt = await apply()
  assert.equal(receipt.size, 1)
  assert.equal((await apply()).size, 0)
  assert.equal(rows.length, 3)
  rows[2].getColorIndex = () => 2
  await apply(receipt)
  assert.equal(rows.length, 3)
  rows[2].getColorIndex = () => 1
  await apply(receipt)
  assert.equal(rows.length, 2)
})
test('AE beats skip collisions, preserve changed markers and skip empty undo groups', () => {
  const { run, box, beatMarkers } = fixture()
  run(`var MarkerValue=function(comment){this.comment=comment;this.getParameters=function(){return {}}}
 var rows=[[50/30,new MarkerValue('editor')],[75/30,new MarkerValue('renamed')]]
 comp.markerProperty={get numKeys(){return rows.length},nearestKeyIndex:t=>rows.findIndex(r=>r[0]===t)+1||1,
 keyTime:k=>rows[k-1][0],keyValue:k=>rows[k-1][1],removeKey:k=>rows.splice(k-1,1),setValueAtTime:(t,v)=>rows.push([t,v])}`)
  const apply = (remove) => beatMarkers(box.comp, [50, 75, 100, 100], 'a', remove)
  const receipt = apply()
  apply()
  assert.equal(box.rows.length, 3)
  assert.equal(box.calls.length, 2)
  box.rows[2][1].comment = 'edited'
  apply(receipt)
  assert.equal(box.rows.length, 3)
  box.rows[2][1].comment = 'MotionKit Beat'
  apply(receipt)
  assert.equal(box.rows.length, 2)
})

import { treatment } from '../src/treatments.ts'
test('private Mosaic stack adapter reads editable parameter values and placement', () => {
  const { box, run, pixelStack } = fixture()
  run(`app.effects=[{matchName:'ADBE Mosaic',version:'1'}]
 comp.frameRate=60;comp.frameDuration=1/60;comp.time=2
 var props={},group={canAddProperty:()=>true,addProperty:()=>({propertyIndex:1}),property:()=>({
 matchName:'ADBE Mosaic',property:n=>props[n]={propertyValueType:1,setValue:v=>props[n].value=v,valueAtTime:()=>props[n].value}
 })}
 layer.property=()=>group
 var hit={id:8,index:1,property:()=>group,moveBefore:t=>t.index=2}
 comp.layers={addSolid:()=>hit}`)
  const plan = treatment(
    {
      kind: 'pixel',
      mode: 'builtin',
      placement: 'playhead',
      scope: 'stack',
      seed: 1,
      hz: 2,
      amplitude: 0.1,
      decay: 2,
      x: [1, 1],
      y: [1, 1],
    },
    {
      host: 'AE',
      fps: 60,
      width: 1920,
      height: 1080,
      frames: 180,
      playhead: 120,
      effects: box.app.effects,
      shots: [{ id: 1, start: 0, end: 180 }],
    },
  )
  const result = pixelStack(box.comp, plan)
  assert.equal(result.end, 121)
  assert.equal(box.hit.inPoint, 2)
  assert.equal(box.hit.selected, false)
  assert.equal(box.props['ADBE Mosaic-0001'].value, plan.layers[0].keys[0].blocks)
  run('app.effects=[]')
  assert.throws(() => pixelStack(box.comp, plan), /version/)
  assert.deepEqual([...box.calls], ['begin', 'end'])
})

test('invalid returned context and unregistered rehearsal commands never reach writes', async () => {
  const { host, cep, run, box } = fixture()
  const invoke = cep.evalScript
  cep.evalScript = (source, cb) =>
    invoke(source, (raw) => {
      const reply = JSON.parse(raw)
      reply.context.version = '26.50'
      cb(JSON.stringify(reply))
    })
  await host.run()
  assert.match(host.message, /Invalid After Effects context/)
  for (const command of ['pixelStack', 'beatMarkers', 'expansion', 'trimPlan']) {
    const raw = run(packet(['1-2-3-4', command, 'token']))
    assert.equal(JSON.parse(raw).status, 'error')
  }
  assert.equal(box.calls.length, 0)
})
test('timed-out write cannot replay, and late or malformed replies cannot restore context', async t => {
  const {host,cep,box,run}=fixture()
  await host.run()
  const cmd=action(named('Rotation'))
  let late, sends=0
  t.mock.timers.enable({apis:['setTimeout']})
  cep.evalScript=(source,reply)=>{sends++; const raw=run(source);late=()=>reply(raw)}
  const write=host.run([cmd],()=>output)
  t.mock.timers.tick(30001)
  await write
  assert.match(host.message,/Adobe may still be working/)
  late()
  await host.run([cmd],()=>output)
  assert.equal(sends,1)
  assert.equal(host.context.token,'')
  assert.deepEqual([...box.calls],['begin',45,'end'])
  cep.evalScript=(_,reply)=>reply('bad JSON')
  await host.run()
  assert.match(host.message,/Unreadable host response/)
  cep.evalScript=(source,reply)=>reply(run(source))
  await host.run()
  assert.equal(host.state,'Connected')
})

test('read-only startup identifies scoped JSX registration and each bridge fault', async t => {
  const {host, run, cep, box} = fixture()
  const evaluate = cep.evalScript
  for (const [setup,reason] of [
    ['var saved = KyzennMotionKit; delete this.KyzennMotionKit', /namespace missing/],
    ['this.KyzennMotionKit={}', /without dispatch/],
    ['this.KyzennMotionKit.dispatch=function(){}', /versions differ/],
    ['this.KyzennMotionKit.version="0.3.0";this.KyzennMotionKit.build=' + JSON.stringify(candidate) + ';this.KyzennMotionKit.dispatch=function(){throw Error("private path")}', /dispatcher threw/],
  ]) {
    run(setup)
    await host.run()
    assert.match(host.message,reason)
    assert.doesNotMatch(host.message,/private path|undo/i)
  }
  for (const [raw,reason] of [['',/Empty evalScript/],['EvalScript error.',/could not evaluate/],['null',/Unexpected host reply/],['bad',/Unreadable/]]) {
    cep.evalScript=(_,cb)=>cb(raw)
    await host.run()
    assert.match(host.message,reason)
    assert.equal(host.context.token,'')
    assert.doesNotMatch(host.message,/undo/i)
  }
  t.mock.timers.enable({apis:['setTimeout']})
  let late
  cep.evalScript=(_,cb)=>{late=cb}
  const pending=host.run()
  assert.equal(host.state,'Initialising')
  t.mock.timers.tick(5001)
  await pending
  late('{}')
  assert.match(host.message,/No inspection reply/)
  cep.evalScript=evaluate
  run('this.KyzennMotionKit=saved;app.project.activeItem=null')
  await host.run()
  assert.equal(host.state,'No active composition')
  run('app.project.activeItem=comp; comp.selectedLayers=[]')
  await host.run()
  assert.equal(host.state,'Connected')
  assert.equal(host.context.selection.layers,0)
  assert.deepEqual([...box.calls],[])
})

test('both CEP scripts avoid the line 14315 ExtendScript hazard and validate plain names', async () => {
  for (const source of [script, await dispatcher(true)]) {
    assert.equal(source.includes(String.raw`/[\\/:\r\n]/`), false)
    const box = vm.createContext()
    vm.runInContext('var $={global:this};' + source.replace('return { dispatch: dispatch };',
      'this.validName = validName; return { dispatch: dispatch };'), box)
    assert.equal(typeof box.KyzennMotionKit.dispatch, 'function')
    for (const name of ['', ' \t ', '\u00a0', 'a/b', 'a\\b', 'a:b', 'a\rb', 'a\nb'])
      assert.equal(box.validName(name), false, JSON.stringify(name))
    for (const name of [' Scene 1 ', '影像', 'clip.mov']) assert.equal(box.validName(name), true)
  }
})

test('AE runtime versions retain diagnostics even when compatibility blocks writes',async()=>{
  for(const [version,normalized] of [[' 26.5.0x89 ','26.5.0'],['26.5.0.89','26.5.0.89'],['26.9.1 (Build 12)','26.9.1'],['26.5 Build 89','26.5'],['26.4.0x1','26.4.0'],['26.10','26.10'],['26.5x',''],['26.5 trailing',''],['26.5..9','']]){
    const {host,box,cep}=fixture()
    box.app.version=version
    box.app.buildNumber=89
    cep.getHostEnvironment=()=>JSON.stringify({appId:'AEFT',appVersion:version})
    await host.run()
    assert.equal(host.runtime.raw,version)
    assert.equal(host.runtime.normalized,normalized)
    assert.equal(host.build,'89')
    assert.equal(host.state,/^26\.[59]/.test(normalized)?'Connected':'Unsupported version',version)
    assert.equal(box.calls.length,0)
  }
})

test('Precompose trims the created precomp and wrapper to the selected layer span', async () => {
  const { host, run } = fixture()
  run(`
    comp.duration = 25;
    var t = 2, low = 5, high = 10;
    Object.defineProperties(layer, {
      startTime: { get: function(){ return t }, set: function(v){ low += v - t; high += v - t; t = v } },
      inPoint: { get: function(){ return low }, set: function(v){ low = v } },
      outPoint: { get: function(){ return high }, set: function(v){ high = v } }
    });
    var sub, wrap, child;
    comp.layers = {
      precompose: function(indices, name, move) {
        if (!move || indices.join(',') !== '1') throw Error('bad precompose');
        var st = t, lo = low, hi = high;
        sub = Object.assign(new AVLayer(), { id: 2, index: 1 });
        Object.defineProperties(sub, {
          startTime: { get: function(){ return st }, set: function(v){ lo += v - st; hi += v - st; st = v } },
          inPoint: { get: function(){ return lo }, set: function(v){ lo = v } },
          outPoint: { get: function(){ return hi }, set: function(v){ hi = v } }
        });
        child = Object.assign(new CompItem(), { id: 8, name: name, duration: comp.duration, numLayers: 1, layer: function(){ return sub } });
        var wt = 0, wlo = 0, whi = comp.duration;
        wrap = Object.assign(new AVLayer(), { id: 9, index: 1, source: child, selectedProperties: [] });
        Object.defineProperties(wrap, {
          startTime: { get: function(){ return wt }, set: function(v){ wlo += v - wt; whi += v - wt; wt = v } },
          inPoint: { get: function(){ return wlo }, set: function(v){ wlo = v } },
          outPoint: { get: function(){ return whi }, set: function(v){ whi = v } }
        });
        comp.layer = function(i){ return i === 1 ? wrap : null };
        comp.selectedLayers = [wrap];
        return child;
      }
    };
  `)
  await host.run()
  const cmd = action(named('Precompose'))
  await host.run([cmd], () => output)
  assert.deepEqual(JSON.parse(run('JSON.stringify([wrap.startTime, wrap.inPoint, wrap.outPoint, child.duration])')), [5, 5, 10, 5])
  assert.deepEqual(JSON.parse(run('JSON.stringify([sub.startTime, sub.inPoint, sub.outPoint])')), [-3, 0, 5])
})

test('Precompose preserves internal comp time for layers with enabled expressions while trimming wrapper bounds', async () => {
  const { host, run } = fixture()
  run(`
    comp.duration = 25;
    var t = 2, low = 5, high = 10;
    Object.defineProperties(layer, {
      startTime: { get: function(){ return t }, set: function(v){ low += v - t; high += v - t; t = v } },
      inPoint: { get: function(){ return low }, set: function(v){ low = v } },
      outPoint: { get: function(){ return high }, set: function(v){ high = v } }
    });
    layer.numProperties = 1;
    layer.property = function(){ return { propertyType: 1, expressionEnabled: true } };
    var sub, wrap, child;
    comp.layers = {
      precompose: function(indices, name, move) {
        var st = t, lo = low, hi = high;
        sub = Object.assign(new AVLayer(), { id: 2, index: 1 });
        Object.defineProperties(sub, {
          startTime: { get: function(){ return st }, set: function(v){ lo += v - st; hi += v - st; st = v } },
          inPoint: { get: function(){ return lo }, set: function(v){ lo = v } },
          outPoint: { get: function(){ return hi }, set: function(v){ hi = v } }
        });
        child = Object.assign(new CompItem(), { id: 8, name: name, duration: comp.duration, numLayers: 1, layer: function(){ return sub } });
        var wt = 0, wlo = 0, whi = comp.duration;
        wrap = Object.assign(new AVLayer(), { id: 9, index: 1, source: child, selectedProperties: [] });
        Object.defineProperties(wrap, {
          startTime: { get: function(){ return wt }, set: function(v){ wlo += v - wt; whi += v - wt; wt = v } },
          inPoint: { get: function(){ return wlo }, set: function(v){ wlo = v } },
          outPoint: { get: function(){ return whi }, set: function(v){ whi = v } }
        });
        comp.layer = function(i){ return i === 1 ? wrap : null };
        comp.selectedLayers = [wrap];
        return child;
      }
    };
  `)
  await host.run()
  await host.run([action(named('Precompose'))], () => output)
  assert.deepEqual(JSON.parse(run('JSON.stringify([wrap.startTime, wrap.inPoint, wrap.outPoint, child.duration])')), [0, 5, 10, 25])
  assert.deepEqual(JSON.parse(run('JSON.stringify([sub.startTime, sub.inPoint, sub.outPoint])')), [2, 5, 10])
})

test('AfterEffects.sync coalesces concurrent calls and respects cooldown without extra host requests', async () => {
  const { host, cep, run } = fixture()
  let inspectCalls = 0
  const baseEval = cep.evalScript
  cep.evalScript = (source, cb) => {
    if (source.includes('|inspect|')) inspectCalls++
    baseEval(source, cb)
  }
  await host.run()
  assert.equal(inspectCalls, 1)
  assert.equal(await host.sync(300), true)
  assert.equal(inspectCalls, 1)
  run('comp.time=2')
  const [a, b] = await Promise.all([host.sync(0), host.sync(0)])
  assert.equal(a, true)
  assert.equal(b, true)
  assert.equal(inspectCalls, 2)
  assert.equal(host.context.time, 2)
})
