import test from 'node:test'
import assert from 'node:assert/strict'
import { assetKey, inventory, treatment, applyTreatment } from '../src/treatments.ts'
const effects = ['Mosaic', 'Glo2', 'Geometry2', 'Motion Blur', 'Gaussian Blur 2'].map((name) => ({
  matchName: 'ADBE ' + name,
  version: '1',
}))
const c = {
  host: 'AE',
  fps: 60,
  frames: 200,
  width: 1080,
  height: 1920,
  playhead: 120,
  shots: [{ id: 1, start: 0, end: 200 }],
  effects,
}
const s = {
  kind: 'pixel',
  mode: 'builtin',
  frames: 4,
  placement: 'playhead',
  scope: 'stack',
  seed: 12,
  hz: 4,
  amplitude: 0.02,
  decay: 2,
  x: [1, 0.5],
  y: [0.5, 1],
}
test('typed pins, discovery and guarded pixel application', async () => {
  const pins = new Set(
    JSON.parse(
      JSON.stringify(
        ['effect', 'ffx', 'treatment'].map((kind) => assetKey({ host: 'AE', kind, id: '1', name: 'Punch' })),
      ),
    ),
  )
  pins.delete(assetKey({ host: 'AE', kind: 'effect', id: '1', name: 'renamed' }))
  assert.equal(pins.size, 2)
  assert.deepEqual(await inventory('AE', { effects }), effects)
  assert.equal(
    (await inventory('Pr', { VideoFilterFactory: { getMatchNames: () => ['B'] } }))[0].matchName,
    'B',
  )
  for (const fps of [24000 / 1001, 24, 25, 30000 / 1001, 30, 50, 60000 / 1001, 60]) {
    const [l] = treatment(s, { ...c, fps }).layers
    assert.deepEqual([l.start, l.end], [120, 121])
  }
  assert.equal(treatment({ ...s, kind: 'burst' }, c).layers[0].end, 124)
  assert.throws(() => treatment(s, { ...c, playhead: 200 }))
  assert.throws(() => treatment({ ...s, mode: 'require', provider: 'BCC' }, c))
  assert.ok(treatment({ ...s, mode: 'prefer', provider: 'BCC' }, c).fallback)
  const ctx = { ...c, shots: [...c.shots, { id: 2, start: 0, end: 200 }] }
  assert.throws(() => treatment(s, ctx))
  const preview = treatment({ ...s, scope: 'isolated' }, ctx)
  let selected = [1, 2],
    created = []
  const host = {
    inspect: () => ctx,
    selection: () => selected,
    select: (v) => (selected = v),
    begin() {},
    end() {},
    canAdd: () => true,
    create: (l) => created.push(l),
    add() {},
    setKeys() {},
    read: (id) => ({ layer: created[id - 1], effects: effects.slice(0, 1) }),
  }
  for (const changed of [[], [{ ...effects[0], version: '0' }]])
    assert.throws(() => applyTreatment(preview, { ...host, inspect: () => ({ ...ctx, effects: changed }) }))
  assert.equal(created.length, 0)
  assert.equal(applyTreatment(preview, host).length, 2)
  assert.deepEqual(selected, [1, 2])
  assert.throws(
    () =>
      applyTreatment(preview, {
        ...host,
        add() {
          throw Error('missing')
        },
      }),
    /Undo/,
  )
  assert.deepEqual(selected, [1, 2])
})
test('chronological transitions, visible peaks, placement-independent envelopes', () => {
  const shots = [
    { id: 1, start: 40, end: 100 },
    { id: 2, start: 100, end: 180 },
  ]
  const transition = (kind, selection = shots) =>
    treatment({ ...s, kind, frames: 8 }, { ...c, shots: selection }).layers
  const halves = transition('blur')
  assert.deepEqual(halves, transition('blur', [...shots].reverse()))
  assert.deepEqual(
    halves.map((l) => [l.start, l.end, l.keys[0].blur, l.keys.at(-1).blur]),
    [
      [96, 100, 0, 36],
      [100, 104, 36, 0],
    ],
  )
  for (const start of [99, 101]) assert.throws(() => transition('push', [shots[0], { ...shots[1], start }]))
  assert.equal(new Set(['blur', 'push', 'whip', 'zoom'].map((k) => JSON.stringify(transition(k)))).size, 4)
  const kick = (placement, options = {}, fps = 60) =>
    treatment(
      { ...s, kind: 'kick', frames: 12, placement, ...options },
      { ...c, fps, shots: shots.slice(0, 1), playhead: 65 },
    ).layers[0].keys
  const tracks = ['start', 'playhead', 'end'].map((p) => kick(p))
  assert.deepEqual(
    tracks.map((k) => k[0].frame),
    [40, 65, 88],
  )
  for (const track of tracks) {
    assert.deepEqual(
      track.map((k) => k.x),
      tracks[0].map((k) => k.x),
    )
    assert.equal(track.at(-1).blur, 0)
    assert.ok(track.every((k) => k.scale >= 1 + (2 * Math.abs(k.x)) / 1080 && Number.isFinite(k.angle)))
  }
  for (const change of [{ x: [0, 0] }, { kind: 'handheld' }, { kind: 'recoil' }, { kind: 'glow' }])
    assert.notDeepEqual(kick('start', change), tracks[0])
  assert.notDeepEqual(kick('start', {}, 25), tracks[0])
})

import { saveTreatment, repeatTreatment } from '../src/treatments.ts'
test('saved treatment resolves a fresh target, placement and provider version', () => {
  const preview = treatment(s, c),
    saved = saveTreatment(preview)
  assert.deepEqual(repeatTreatment(saved, c).plan, preview)
  const result = repeatTreatment(saved, {
    ...c,
    playhead: 122,
    effects: [{ ...effects[0], version: '2' }],
    shots: [{ ...c.shots[0], id: 12 }],
  })
  assert.ok(result.changed)
  assert.equal(result.plan.layers[0].start, 122)
  assert.equal(result.plan.layers[0].target, 12)
  assert.throws(() => repeatTreatment('{"version":2}', c))
  assert.throws(() => repeatTreatment(saved, { ...c, effects: [] }))
})
