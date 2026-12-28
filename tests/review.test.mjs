import test from 'node:test'
import assert from 'node:assert/strict'
import { second as S, proposals, timeMap, csv, quietRanges } from '../src/review.ts'
import { captions, highlights } from '../src/captions.ts'
const m = {
  id: 'sample',
  sequence: 'seq',
  frame: S / 25n,
  length: 60n * S,
  origin: 3600n * S,
  links: 'L,R',
  revision: 1,
}
const range = (a, b) => ({ start: (BigInt(a * 100) * S) / 100n, end: (BigInt(b * 100) * S) / 100n })
const cuts = [range(10, 12), range(30, 33)].map((r) => ({ ...r, choice: 'shorten' }))
const t = timeMap(m, cuts)
test('multi-mic intersection, conservative handles, protected syllables and no automatic cuts', () => {
  const a = [range(10, 14)],
    b = [range(10, 11), range(13, 14)]
  const result = proposals(m, [a, b], 2, [])
  assert.deepEqual(
    result.candidates.map((r) => r.gap),
    b,
  )
  assert.equal(result.batchEnabled, false)
  assert.equal(result.candidates[0].start, range(10.24, 11).start)
  assert.equal(result.candidates[0].end, range(10, 10.84).end)
  assert.equal(proposals(m, [a, b], 2, [range(10.5, 10.6), range(13.5, 13.7)]).candidates.length, 0)
  assert.throws(() => proposals(m, [a], 2, []))
  const job = {
    source: m.id,
    task: 'Dialogue',
    state: 'Completed',
    options: { roles: 'dialogue' },
    result: { rate: '16000', mode: 'review', samples: '960000', gaps: '[[160000,224000]]' },
  }
  assert.deepEqual(quietRanges(job, ['dialogue'], m), a)
  assert.throws(() => quietRanges({ ...job, state: 'Failed' }, ['dialogue'], m))
  assert.throws(() => quietRanges(job, ['dialogue', 'dialogue'], m))
})
test('half-open retained frames, join sync, timecode origin and CSV decisions', () => {
  assert.deepEqual(
    t.spans.map((r) => [r.start, r.end, r.destination].map((v) => Number(v / m.frame))),
    [
      [0, 250, 0],
      [300, 750, 250],
      [825, 1500, 700],
    ],
  )
  assert.equal(t.length, 1375n * m.frame)
  for (const [src, dst] of [
    [0, 0],
    [249, 249],
    [300, 250],
    [749, 699],
    [825, 700],
    [1499, 1374],
  ])
    assert.equal(t.map(BigInt(src) * m.frame), BigInt(dst) * m.frame)
  assert.equal(t.map(11n * S), null)
  assert.equal(t.map(20n * S), 18n * S)
  assert.match(csv(t), /shorten/)
  assert.match(csv(t), /retained/)
  assert.throws(() => timeMap(m, cuts, [range(29, 31)]))
  assert.throws(() => timeMap(m, [...cuts, ...cuts]))
  const frame = (S * 1001n) / 30000n
  const df = timeMap({ ...m, frame, length: frame * 1800n }, [
    { choice: 'shorten', start: frame, end: 3n * frame },
  ])
  assert.equal(df.map(frame * 1799n), 1797n * frame)
})
const words = (text) => text.split(' ').map((word, i) => ({ ...range(i, i + 1), text: word, id: String(i) }))
test('Roman Hindi, deterministic UTF-8, punctuation, locked phrase after recut', () => {
  for (const [src, out] of [
    ['जो मैं तुमको बोल रहा हूँ अभी', 'Jo main tumko bol raha hoon abhi'],
    ['आज Premiere Pro में cut लगाओ', 'Aaj Premiere Pro mein cut lagao'],
    ['Riya 42 tum, हाँ!', 'Riya 42 tum, haan!'],
  ]) {
    const result = captions(t, words(src), { हाँ: 'haan' })
    assert.equal(result.cues[0].text.replaceAll('\n', ' '), out)
    assert.ok(new TextDecoder().decode(result.srt).includes(result.cues[0].text))
  }
  const phrase = words('premier pro').map((w, i) => ({ ...w, ...range(40 + i * 0.5, 40.5 + i * 0.5) }))
  const render = (map) => captions(map, phrase, {}, [{ ids: ['0', '1'], text: 'Premiere Pro', locked: true }])
  const before = render(t)
  assert.deepEqual(before.srt, render(t).srt)
  assert.match(new TextDecoder().decode(before.srt), /00:00:35,000 --> 00:00:36,000\nPremiere Pro/)
  const after = render(timeMap(m, cuts.slice(1)))
  assert.deepEqual(highlights(after.cues, 0, 1), [
    { kind: 'editableText', text: 'Premiere Pro', inMs: 37000, outMs: 38000 },
  ])
  for (const span of [range(29, 31), range(10, 11)])
    assert.throws(() => captions(t, [{ id: 'x', text: 'hi', ...span }]))
  assert.throws(() => captions(t, [...words('a'), { id: 'b', text: 'b', ...range(0, 1) }]))
  assert.ok(captions(t, words('x'.repeat(40))).cues[0].warnings.includes('Line overflow'))
})

import { markerPlan } from '../src/markers.ts'
import { rhythm } from '../src/rhythm.ts'
test('onsets and grid share the reviewed map, no speculative or duplicate markers', () => {
  const job = (times) => ({
    task: 'Music',
    source: m.id,
    state: 'Completed',
    result: {
      mode: 'onsets',
      samples: '960000',
      rate: '16000',
      hits: JSON.stringify(times.map((v) => [Math.round(v * 16000), 4000, 8000])),
    },
  })
  const opts = {
    bass: true,
    treble: true,
    threshold: 1000,
    spacingMs: 100,
    mode: 'grid',
    phaseMs: 0,
    every: 1,
    subdivision: 1,
  }
  for (const bpm of [90, 120]) {
    const times = Array.from({ length: 12 }, (_, i) => 2 + (60 * i) / bpm)
    const grid = rhythm(job(times), t, opts)
    assert.equal(grid.bpm, bpm)
    assert.equal(grid.confidence, 1)
    assert.ok(times.every((v, i) => Math.abs(Number(grid.ticks[i]) / Number(S) - v) <= 1 / 25))
    assert.ok(grid.ticks.length > rhythm(job(times), t, { ...opts, every: 4 }).ticks.length)
  }
  assert.equal(rhythm(job([1, 1.5, 2, 2.5, 3.2, 3.9, 4.6]), t, opts).unstable, true)
  assert.deepEqual(rhythm(job([1, 1.1, 1.47, 2.4]), t, opts).ticks, [])
  for (const j of [job([]), { state: 'Cancelled' }]) assert.deepEqual(rhythm(j, t, opts).ticks, [])
  assert.deepEqual(rhythm(job([1]), t, { ...opts, treble: false, bass: false }).ticks, [])
  assert.deepEqual(rhythm(job([10.5, 40]), t, { ...opts, mode: 'hits' }).ticks, [35n * S])
  assert.deepEqual(markerPlan(['50', '75', '100', '100'], ['50', '75'], 'a').add, ['100'])
})

import { conformCheck, editDecision } from '../src/review.ts'
test('manual revision invalidates assembly preview, old decision and protection survive failure', () => {
  const revision = editDecision(t, 0, { ...cuts[0], choice: 'keep' }, [])
  assert.equal(revision.map(40n * S), 37n * S)
  assert.equal(t.map(40n * S), 35n * S)
  assert.throws(() => editDecision(t, 0, cuts[0], [range(10, 11)]))
  for (const change of [{ id: 'changed' }, { sequence: 'other' }, { revision: 2 }, { origin: 0n }])
    assert.throws(() => conformCheck(t, { ...m, ...change }, []), /Refresh/)
  assert.throws(() => conformCheck(t, m, ['locked track']))
  assert.ok(!conformCheck(t, m, []).enabled)
})

import { reviewSession } from '../src/review.ts'
test('local review undo always recomputes from the source and invalidates old revisions', () => {
  const review = reviewSession(m, cuts, [])
  review.step(1)
  review.choose({ ...review.current, choice: 'protect' })
  assert.equal(review.timeline.length, 58n * S)
  review.undo()
  assert.equal(review.timeline.length, 55n * S)
  assert.equal(review.timeline.media.revision, 3)
  assert.throws(() => review.undo())
})
test('later word evidence blocks undoing a keep which would cut that word',async()=>{
  const {reviewSession}=await import('../src/review.ts')
  const protection=[]
  const session=reviewSession(m,cuts,protection)
  session.choose({...session.current,choice:'keep'})
  protection.push(range(10.4,10.9))
  assert.throws(()=>session.undo(),/Protected/)
  assert.equal(session.current.choice,'keep')
  protection.length=0
  session.undo()
  assert.equal(session.current.choice,'shorten')
})

import { reviewPanel } from '../hosts/uxp/review.ts'
test('Premiere music review writes only on explicit action and snaps the stronger attack to frame',async()=>{
  const controls={}
  const values={reviewRate:'25',threshold:'300',spacing:'110',phase:'0',subdivision:'1'}
  globalThis.document={getElementById:id=>controls[id]??={style:{},value:values[id]??'',addEventListener(){}}}
  try {
    const writes=[]
    const panel=reviewPanel(undefined,async()=>[],async(ticks,frame)=>{writes.push([ticks,frame]);return ticks.length})
    panel.open({id:'test',task:'Music',source:'stem',state:'Completed',options:{roles:'music'},
      result:{mode:'onsets',samples:'32000',rate:'16000',hits:'[[0,350,0],[1280,6000,0],[8000,0,380]]'}})
    await panel.act('Detect hits')
    assert.equal(writes.length,0)
    await panel.act('Add markers')
    assert.deepEqual(writes,[[[String(2n*S/25n),String(13n*S/25n)],S/25n]])
    assert.match(controls.reviewStatus.textContent,/2 markers added/)
  } finally { delete globalThis.document }
})
