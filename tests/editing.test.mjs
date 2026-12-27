import test from 'node:test'
import assert from 'node:assert/strict'
import { trimPlan, applyTrim, expansion, selectionLayer, colorPlan, animator } from '../hosts/cep/editing.ts'
const layer = (id, start, a, b) => ({
  id,
  index: id,
  name: 'A',
  source: id + 20,
  start,
  in: a,
  out: b,
  keys: [a + 1],
  references: [],
  hazards: [],
  footageOnly: true,
})
const a = layer(1, 17, 24, 72),
  b = layer(2, 60, 60, 96),
  other = layer(3, 0, 0, 100)
const scene = {
  id: 7,
  width: 1080,
  height: 1920,
  aspect: 1,
  origin: 900,
  fps: 25,
  frames: 100,
  layers: [a, b, other],
  names: [],
}
test('trim preserves source slip and stack and stops after interrupted offset', () => {
  const grouped = trimPlan(scene, [2, 1], 'group')
  assert.deepEqual(grouped, trimPlan(scene, [1, 2], 'group'))
  const [g] = grouped
  assert.deepEqual([g.start, g.end], [24, 96])
  assert.deepEqual(
    g.children.map((l) => [l.in, l.out, l.start, l.keys[0]]),
    [
      [0, 48, -7, 1],
      [36, 72, 36, 37],
    ],
  )
  for (const l of g.children)
    for (const f of [l.in, l.out - 1]) assert.equal(f - l.start, f + 24 - scene.layers[l.id - 1].start)
  const individual = trimPlan(scene, [1, 2], 'individual')
  assert.deepEqual(
    individual.map((l) => [l.start, l.duration]),
    [
      [60, 36],
      [24, 48],
    ],
  )
  assert.notEqual(individual[0].name, individual[1].name)
  for (const change of [{ hazards: ['locked'] }, { hazards: ['matte'] }])
    assert.throws(() => trimPlan({ ...scene, layers: [{ ...a, ...change }, b] }, [1, 2], 'group'))
  assert.throws(
    () => trimPlan({ ...scene, layers: [a, b, { ...other, references: [1] }] }, [1, 2], 'group'),
    /reference/,
  )
  const calls = []
  assert.throws(
    () =>
      applyTrim(() => scene, scene, [1, 2], 'group', {
        begin: () => calls.push('begin'),
        end: () => calls.push('end'),
        nest: () => {},
        offset: (id) => {
          calls.push(id)
          throw Error('stop')
        },
      }),
    /Undo MotionKit Trim once/,
  )
  assert.deepEqual(calls, ['begin', 1, 'end'])
  assert.equal(selectionLayer('adjustment', [b, a]).end, 96)
  assert.equal(selectionLayer('text', [a], 'hello').start, 24)
  const wrapper = { ...layer(8, 24, 24, 96), keys: [], source: 9 }
  const record = {
    wrapper: 8,
    parent: { ...scene, layers: [wrapper, other] },
    child: { ...scene, id: 9, origin: 0, frames: 72, layers: g.children.map((c) => ({ ...a, ...c })) },
    original: g,
    identity: true,
    uses: 1,
  }
  assert.equal(expansion(record, structuredClone(record)).writeEnabled, false)
  for (const mutate of [
    (r) => r.uses++,
    (r) => r.parent.layers[0].in++,
    (r) => (r.identity = false),
    (r) => (r.child.layers[0].footageOnly = false),
    (r) => r.child.layers[0].hazards.push('audio'),
    (r) => r.child.layers.reverse(),
  ]) {
    const copy = structuredClone(record)
    mutate(copy)
    assert.throws(() => expansion(record, copy))
  }
  assert.throws(() => expansion(null, record))
})
test('explicit colors and editable word selectors', () => {
  for (const depth of [8, 16, 32]) {
    const target = { id: 's', kind: 'solid', uses: 2, alpha: 0.7, selected: true }
    const plan = colorPlan('ff0000', [target, { ...target, selected: false }], depth)
    assert.equal(plan.length, 1)
    assert.equal(plan[0].duplicate, true)
    assert.deepEqual(plan[0].rgba, [1, 0, 0, 0.7])
  }
  for (const kind of ['reveal', 'punch']) {
    const x = animator('क्ष 👩‍💻, hello', kind, 'missing', ['fallback'], 100, 300, 120, 0.1)
    assert.deepEqual(
      x.ranges.map((r) => r.word),
      ['क्ष', '👩‍💻,', 'hello'],
    )
    assert.ok(x.overflow && x.fallback)
  }
})

import { trimAdapter } from '../hosts/cep/editing.ts'
test('native-shaped trim reacquires layers, shifts animated keys and verifies wrapper', () => {
  const native = (l) => ({
    id: l.id,
    index: l.index,
    source: { id: l.source },
    numProperties: 1,
    startTime: l.start / 25,
    get inPoint() {
      return this.startTime + (l.in - l.start) / 25
    },
    get outPoint() {
      return this.startTime + (l.out - l.start) / 25
    },
    property() {
      return { numKeys: 1, keyTime: () => this.inPoint + 0.04 }
    },
  })
  const stack = scene.layers.map(native)
  const comp = {
    frameDuration: 0.04,
    numLayers: 3,
    layer: (i) => stack[i - 1],
    layers: {
      precompose(indices, name) {
        const children = stack.splice(indices[0] - 1, indices.length)
        const child = { id: 15, name, numLayers: children.length, layer: (i) => children[i - 1] }
        stack.unshift({ index: 1, source: child })
        return child
      },
    },
  }
  const app = { project: { activeItem: comp }, beginUndoGroup() {}, endUndoGroup() {} }
  applyTrim(() => scene, scene, [2, 1], 'group', trimAdapter(app, comp))
  assert.equal(stack[1].id, 3)
  assert.equal(stack[0].source.layer(1).startTime, -7 / 25)
})

import { palettes, palette } from '../hosts/cep/editing.ts'
test('named sRGB swatches and contrast use the selected background', () => {
  for (const [name, colors] of Object.entries(palettes)) {
    const p = palette(name, colors)
    assert.equal(p.swatches[1].role, 'text')
    assert.ok(p.swatches[1].contrast > 4.5)
  }
  assert.throws(() => palette('bad', ['no']))
})

test('refuse ambiguous source identity before nesting', () => {
  assert.throws(() => trimPlan({ ...scene, layers: [a, a] }, [1, 2], 'group'), /ambiguous/)
  assert.throws(
    () => trimPlan({ ...scene, layers: [a, b, { ...other, hazards: ['expression'] }] }, [1, 2], 'group'),
    /Unsafe/,
  )
})

import { createSelectionLayer } from '../hosts/cep/editing.ts'
test('selection-length adjustment restores selection and refuses stale placement before undo', () => {
  const target = { id: 1, index: 1, inPoint: 0.96, outPoint: 2.88 }
  const created = {
    id: 12,
    moveBefore: (l) => {
      l.index = 2
    },
  }
  const comp = {
    frameDuration: 0.04,
    duration: 5,
    selectedLayers: [target, { id: 2, index: 2, inPoint: 2.4, outPoint: 3.84 }],
    layer: () => target,
    layers: { addSolid: () => ({ ...created, index: 1 }) },
  }
  let calls = 0
  const app = { project: { activeItem: comp }, beginUndoGroup: () => calls++, endUndoGroup: () => calls++ }
  const plan = selectionLayer('adjustment', [a, b])
  assert.equal(createSelectionLayer(app, comp, plan), 12)
  assert.equal(target.selected, true)
  assert.throws(() => createSelectionLayer(app, comp, plan), /Refresh/)
  assert.equal(calls, 2)
})
