import type { Work } from './companion.ts'
export const second = 254016000000n
export type Span = { start: bigint; end: bigint }
export type Media = {
  id: string
  sequence: string
  origin: bigint
  frame: bigint
  length: bigint
  links: string
  sourceOnly?: boolean
  revision: number
}
export type Decision = Span & { choice: 'keep' | 'shorten' | 'protect' }
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end
function valid(r: Span, length: bigint) {
  if (
    typeof r.start !== 'bigint' ||
    typeof r.end !== 'bigint' ||
    r.start < 0n ||
    r.start >= r.end ||
    r.end > length
  )
    throw Error('Invalid source range')
}
export function timeMap(m: Media, decisions: Decision[], protectedAudio: Span[] = []) {
  if (
    !m.id ||
    !m.sequence ||
    !m.links ||
    typeof m.origin !== 'bigint' ||
    typeof m.frame !== 'bigint' ||
    typeof m.length !== 'bigint' ||
    m.frame <= 0n ||
    m.length <= 0n ||
    (!m.sourceOnly && m.length % m.frame !== 0n) ||
    !Number.isSafeInteger(m.revision) ||
    m.revision < 0
  )
    throw Error('Invalid media alignment')
  for (const p of protectedAudio) valid(p, m.length)
  const spans: (Span & { destination: bigint })[] = []
  let position = 0n,
    destination = 0n,
    last = 0n
  function retain(end: bigint) {
    if (end > position) spans.push({ start: position, end, destination })
    destination += end - position
  }
  const rows = decisions.map((d) => ({ ...d })).sort((a, b) => (a.start < b.start ? -1 : 1))
  for (const cut of rows) {
    valid(cut, m.length)
    if (
      cut.start < last ||
      cut.start % m.frame ||
      cut.end % m.frame ||
      !['shorten', 'keep', 'protect'].includes(cut.choice)
    )
      throw Error('Overlapping or off-frame decision')
    last = cut.end
    if (cut.choice !== 'shorten') continue
    if (protectedAudio.some((p) => overlaps(p, cut))) throw Error('Protected speech overlaps cut')
    retain(cut.start)
    position = cut.end
  }
  retain(m.length)
  if (!destination) throw Error('No retained media')
  function locate(t: bigint) {
    let lo = 0,
      hi = spans.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (spans[mid].end <= t) lo = mid + 1
      else hi = mid
    }
    const r = spans[lo]
    return r && r.start <= t ? r : undefined
  }
  return {
    media: { ...m },
    spans,
    rows,
    length: destination,
    saved: m.length - destination,
    locate,
    map: (t: bigint) => {
      const r = locate(t)
      return r ? r.destination + t - r.start : null
    },
  }
}
export type Timeline = ReturnType<typeof timeMap>
export function csv(t: Timeline) {
  const m = t.media
  function field(v: string) {
    return '"' + (/^[\s=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"'
  }
  const prefix = [field(m.id), field(m.sequence), m.origin, m.length, m.frame, field(m.links), m.revision]
  return [
    'media,sequence,origin,length,frameTicks,channels,revision,decision,start,end,destinationStart,destinationEnd',
    ...t.rows.map((r) => [...prefix, r.choice, r.start, r.end, '', ''].join(',')),
    ...t.spans.map((r) =>
      [...prefix, 'retained', r.start, r.end, r.destination, r.destination + r.end - r.start].join(','),
    ),
  ].join('\r\n')
}
export function quietRanges(job: Work, roles: string[], media: Media) {
  const r = job.result
  if (
    job.task !== 'Dialogue' ||
    job.state !== 'Completed' ||
    job.source !== media.id ||
    r.mode !== 'review' ||
    r.rate !== '16000' ||
    !roles.includes('dialogue') ||
    roles.join(',') !== job.options.roles ||
    roles.some((v) => !['dialogue', 'music'].includes(v)) ||
    (BigInt(r.samples) * second) / 16000n !== media.length
  )
    throw Error('Missing or unaligned dialogue')
  const gaps = JSON.parse(r.gaps)
  if (!Array.isArray(gaps) || !gaps.length || gaps.length > 8192) throw Error('No reviewable result')
  let last = 0
  return gaps.map((pair: number[]): Span => {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every(Number.isSafeInteger) ||
      pair[0] < last ||
      pair[1] <= pair[0] ||
      pair[1] > Number(r.samples)
    )
      throw Error('Invalid quiet window')
    last = pair[1]
    return { start: (BigInt(pair[0]) * second) / 16000n, end: (BigInt(pair[1]) * second) / 16000n }
  })
}
export const profiles = { balanced: [180, 120, 350, 250], gentle: [300, 200, 600, 350] }
export function proposals(
  m: Media,
  mics: Span[][],
  required: number,
  protectedAudio: Span[],
  settings = profiles.balanced,
) {
  if (!required || required !== mics.length || !mics.every((a) => a.length))
    throw Error('Missing dialogue evidence')
  if (settings.length !== 4 || !settings.every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 10000))
    throw Error('Invalid handles')
  for (const list of mics) {
    let last = 0n
    for (const p of list) {
      valid(p, m.length)
      if (p.start < last) throw Error('Unordered gaps')
      last = p.end
    }
  }
  for (const p of protectedAudio) valid(p, m.length)
  const quiet = mics.reduce((a, b) => {
    const both: Span[] = []
    let j = 0
    for (const x of a) {
      while (j < b.length && b[j].end <= x.start) j++
      for (let i = j; i < b.length && b[i].start < x.end; i++)
        both.push({
          start: x.start > b[i].start ? x.start : b[i].start,
          end: x.end < b[i].end ? x.end : b[i].end,
        })
    }
    return both
  })
  const [after, before, pause, min] = settings.map((x) => (BigInt(x) * second) / 1000n)
  const extra = pause > after + before ? pause - after - before : 0n
  const f = m.frame
  const candidates = quiet.flatMap((g) => {
    if (g.end - g.start < (second * 8n) / 10n || protectedAudio.some((p) => overlaps(g, p))) return []
    const start = ((g.start + after + extra / 2n + f - 1n) / f) * f,
      end = ((g.end - before - extra / 2n) / f) * f
    if (end <= start || end - start < min) return []
    return [
      {
        start,
        end,
        choice: 'keep' as const,
        reason: 'All dialogue channels quiet',
        confidence: 'review',
        gap: g,
        audition: [
          start > 2n * second ? start - 2n * second : 0n,
          start,
          end,
          end + 2n * second < m.length ? end + 2n * second : m.length,
        ],
      },
    ]
  })
  const lengths = candidates.map((c) => c.end - c.start)
  const savings = lengths.reduce((a, b) => a + b, 0n)
  return {
    candidates,
    savings,
    result: m.length - savings,
    longest: lengths.reduce((a, b) => (a > b ? a : b), 0n),
    batchEnabled: false,
  }
}

// A review revision is local. Assembly remains disabled even for a fully aligned source.
export function conformCheck(t: Timeline, current: Media, issues: string[]) {
  const saved = t.media
  if (
    current.id !== saved.id ||
    current.sequence !== saved.sequence ||
    current.frame !== saved.frame ||
    current.origin !== saved.origin ||
    current.links !== saved.links ||
    current.length !== saved.length ||
    current.revision !== saved.revision
  )
    throw Error('Source, sequence or review changed. Refresh')
  if (issues.length) throw Error('Unsupported assembly: ' + issues.join(', '))
  return {
    enabled: false,
    reason: 'Linked range insertion, channel routing and Undo unverified. Export CSV.',
  }
}
export function editDecision(t: Timeline, index: number, change: Decision, protectedAudio: Span[]) {
  if (!Number.isInteger(index) || !t.rows[index]) throw Error('Unknown decision')
  const rows = t.rows.slice()
  rows[index] = { ...change }
  return timeMap({ ...t.media, revision: t.media.revision + 1 }, rows, protectedAudio)
}

export function reviewSession(m: Media, decisions: Decision[], protectedAudio: Span[]) {
  let timeline = timeMap(m, decisions, protectedAudio),
    cursor = 0
  const history: { index:number; previous:Decision }[] = []
  return {
    get timeline() {
      return timeline
    },
    get current() {
      return timeline.rows[cursor]
    },
    step(direction: 1 | -1) {
      cursor = Math.max(0, Math.min(timeline.rows.length - 1, cursor + direction))
      return timeline.rows[cursor]
    },
    choose(change: Decision) {
      const next = editDecision(timeline, cursor, change, protectedAudio)
      if(change.start!==timeline.rows[cursor].start||change.end!==timeline.rows[cursor].end){
        if(next.rows[cursor].start!==change.start)throw Error('Cannot move a decision past its neighbor')
      }
      history.push({index:cursor,previous:timeline.rows[cursor]})
      if(history.length>128)history.shift()
      timeline = next
    },
    undo() {
      const last = history.at(-1)
      if (!last) throw Error('No review choice to undo')
      timeline = editDecision(timeline,last.index,last.previous,protectedAudio)
      history.pop()
      cursor=last.index
    },
  }
}
