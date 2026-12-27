import test from 'node:test'
import assert from 'node:assert/strict'
import { action, availability, commands, parsePreset, plan, recipe, validate, fuzzy } from '../src/core.ts'
import { curves, easings, ease, indexAt, random, splitText, timeline } from '../src/math.ts'
import { eventAssets, mock } from '../src/mock.ts'
import { advance, urlError } from '../src/jobs.ts'
import { suggest } from '../src/planner.ts'
const cmd = commands[0],
  a = action(cmd),
  r = recipe('Test', [a])
test('unique command metadata, valid defaults and parameter shape', () => {
  assert.equal(new Set(commands.map((c) => c.id)).size, commands.length)
  for (const c of commands) {
    assert.ok(
      c.name && c.category && c.hosts.length && c.effects && c.availability && c.performance && !c.undo,
    )
    assert.deepEqual(validate(c, c.defaults), [])
    assert.ok(validate(c, { ...c.defaults, unknown: 0 }).length)
  }
  for (const n of [NaN, Infinity, -1, 1.2, '0.5']) assert.ok(validate(cmd, { ...cmd.defaults, X1: n }).length)
})
test('versioned recipes round trip', () => {
  for (const c of commands) {
    const p = recipe(c.name, [action(c)])
    assert.deepEqual(parsePreset(JSON.stringify(p)), p)
  }
})
test('reject unknown actions, expression strings, oversized and malformed inputs', () => {
  for (const v of [
    { ...r, version: 2 },
    { ...r, actions: [] },
    { ...r, actions: [{ id: 'macro', params: {} }] },
    { ...r, js: 'alert(1)' },
    { ...r, actions: [{ ...a, params: { ...a.params, duration: 'eval(0)' } }] },
  ])
    assert.throws(() => parsePreset(JSON.stringify(v)))
  assert.throws(() => parsePreset('{'))
  assert.throws(() => parsePreset(' '.repeat(200001)))
})
test('mock host gating, macro recursion, limits and empty selection', () => {
  const h = mock('AE')
  assert.equal(h.review(plan([a], h)).status, 'simulated')
  assert.equal(plan([a], mock('Pr')).validation.valid, false)
  assert.ok(availability(cmd, mock('Pr')))
  h.context.selection.keys = 0
  assert.equal(h.review(plan([a], h)).status, 'blocked')
  for (const x of [[], [r], Array(65).fill(a), [null]]) assert.equal(plan(x, h).validation.valid, false)
})
test('Bezier inversion, overshoot and procedural endpoints', () => {
  for (const n of easings) {
    assert.equal(ease(0, n), 0)
    assert.equal(ease(1, n), 1)
  }
  for (const t of [0.01, 0.1, 0.5, 0.8, 0.98]) assert.ok(Math.abs(ease(t, 'Linear') - t) < 0.00001)
  assert.ok(ease(0.7, 'Overshoot') > 1)
  assert.ok(Math.abs(ease(0.5, 'Smooth') - 0.5) < 0.00001)
  assert.ok(ease(0.2, 'Spring') > 1)
})
test('overlap limited for short clips and binary seek', () => {
  const t = timeline([2, 2, 0.5], -1)
  assert.deepEqual(t.starts, [0, 1, 2.6])
  assert.equal(t.end, 3.1)
  assert.equal(indexAt(t.starts, 2.59), 1)
  assert.equal(indexAt(t.starts, 2.6), 2)
  assert.equal(timeline([], 1).end, 0)
})
test('seeded variation, style-aware editable plan sums', () => {
  assert.equal(random(10, 7), random(10, 7))
  assert.notEqual(random(10, 7), random(11, 7))
  for (const n of [1, 6, 119, 160])
    assert.equal(Math.round(suggest(n, 31.5, 1).reduce((a, b) => a + b) * 100), 3150)
  assert.notDeepEqual(suggest(6, 12, 0), suggest(6, 12, 1))
})
test('graphemes and search', () => {
  for (const t of ['English', 'বাংলা', 'हिन्दी']) assert.equal(splitText(t, 'Character').join(''), t)
  assert.deepEqual(splitText('a\n\nb\nc', 'Paragraph'), ['a', 'b\nc'])
  assert.ok(fuzzy('Curve editor', 'crve'))
})
test('event fixture coverage', () => {
  const list = eventAssets()
  assert.equal(list.filter((x) => x.video).length, 41)
  assert.equal(list.filter((x) => !x.video).length, 119)
  assert.ok(
    list.some((x) => x.missing) && list.some((x) => x.duration < 1) && list.some((x) => x.name.length > 100),
  )
  assert.equal(list[0].src, list[7].src)
  assert.ok(list.every(x=>!/[457]\.jpg$/.test(x.src)))
  assert.deepEqual([list[4].src,list[5].src],['./night.webp','./ember.webp'])
  assert.equal(new Set(list.map((x) => x.ratio)).size, 4)
})
test('pause, cancel, fail, retry, complete and terminal states', () => {
  const j = { state: 'Queued', percent: 0 }
  for (const e of ['tick', 'pause', 'tick']) advance(j, e)
  assert.equal(j.percent, 2)
  advance(j, 'cancel')
  advance(j, 'tick')
  assert.equal(j.state, 'Cancelled')
  advance(j, 'retry')
  assert.equal(j.percent, 0)
  advance(j, 'fail')
  assert.equal(j.state, 'Failed')
  advance(j, 'retry')
  for (let i = 0; i < 55; i++) advance(j, 'tick')
  advance(j, 'cancel')
  assert.deepEqual(j, { state: 'Complete', percent: 100 })
})
test('URL validation without network', () => {
  for (const v of ['javascript:bad', 'file:///tmp', 'https://u:p@example.com', '']) assert.ok(urlError(v))
  assert.equal(urlError('https://example.org/authorised'), '')
})

import { shortcuts } from '../hosts/uxp/shortcuts.ts'
test('Premiere shortcuts are unique and require the individual action and target', () => {
  const all = shortcuts('', new Set())
  assert.equal(new Set(all.map((c) => c.label)).size, all.length)
  for (const row of all) {
    assert.ok(!row.enabled && row.reason)
    const enabled = shortcuts(row.label, new Set(['project', row.target, row.label])).find(
      (c) => c.label === row.label,
    ).enabled
    assert.equal(enabled, ['local', 'host'].includes(row.route))
  }
  assert.equal(shortcuts('Comment', new Set(['sequence', 'project']))[0].enabled, false)
})

import { curveFamilies, graphPreview } from '../src/math.ts'
test('stored curve previews, mirror, hold and finite influence bounds', () => {
  const names = [...Object.keys(curveFamilies), 'Stepped hold', 'Double hit', 'Damped settle']
  assert.equal(new Set(names.map((n) => JSON.stringify(graphPreview(n, 1, 10).points))).size, 8)
  const custom = [0.2, -0.2, 0.7, 1]
  const a = graphPreview('Custom', 1, -75, false, custom)
  const b = graphPreview('Custom', 1, -75, true, JSON.parse(JSON.stringify(custom)))
  assert.ok(Math.abs(a.points[12].value + b.points[52].value + 75) < 1e-8)
  assert.equal(graphPreview('Custom', 1, 1, false, [0, 0, 1, 1]).approximate, true)
  assert.throws(() => graphPreview('Custom', 1, 1, false, [0, NaN, 1, 1]))
})
