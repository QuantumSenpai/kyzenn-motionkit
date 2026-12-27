import { second, type Timeline, type Span } from './review.ts'
import { splitText } from './math.ts'
const hindi: Record<string, string> = {
  जो: 'Jo',
  मैं: 'main',
  तुमको: 'tumko',
  बोल: 'bol',
  रहा: 'raha',
  हूँ: 'hoon',
  अभी: 'abhi',
  आज: 'Aaj',
  में: 'mein',
  लगाओ: 'lagao',
}
type Word = Span & { id: string; text: string; speaker?: string; breakAfter?: boolean; uncertain?: boolean }
type Correction = { ids: string[]; text: string; locked: boolean }
const ms = (ticks: bigint) => Number((ticks * 1000n + second / 2n) / second)
function stamp(value: number) {
  const pad = (v: number, n = 2) => String(Math.floor(v)).padStart(n, '0')
  return (
    pad(value / 3600000) +
    ':' +
    pad((value / 60000) % 60) +
    ':' +
    pad((value / 1000) % 60) +
    ',' +
    pad(value % 1000, 3)
  )
}
export function captions(
  t: Timeline,
  words: Word[],
  glossary: Record<string, string> = {},
  edits: Correction[] = [],
) {
  const index = new Map(words.map((w, i) => [w.id, i]))
  if (!words.length || index.size !== words.length) throw Error('Missing or duplicate timed words')
  const locks = new Map<string, Correction>()
  for (const e of edits) {
    if (typeof e.locked !== 'boolean' || !e.text.trim() || e.text.length > 1024)
      throw Error('Invalid correction')
    const start = index.get(e.ids[0])
    if (
      start === undefined ||
      !e.ids.length ||
      e.ids.some((id, i) => words[start + i]?.id !== id || locks.has(id))
    )
      throw Error('Changed phrase identity')
    for (const id of e.ids) locks.set(id, e)
  }
  const dict = { ...hindi, ...glossary }
  const cues: { start: number; end: number; text: string; ids: string[]; warnings: string[] }[] = []
  let lines: string[] = [],
    ids: string[] = [],
    start = 0,
    end = 0,
    span: Span | undefined,
    speaker: string | undefined,
    unclear = false
  function flush() {
    if (!ids.length) return
    const text = lines.join('\n'),
      warnings = []
    if (lines.some((l) => splitText(l, 'Character').length > 32)) warnings.push('Line overflow')
    if (splitText(text, 'Character').length * 1000 > 17 * (end - start)) warnings.push('Reading speed')
    if (unclear) warnings.push('Review speech')
    if (/\p{Script=Devanagari}/u.test(text)) warnings.push('Check spelling')
    cues.push({ start, end, text, ids, warnings })
    lines = []
    ids = []
    unclear = false
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i],
      r = t.locate(w.start)
    if (
      !w.id ||
      !w.text.trim() ||
      !r ||
      w.end > r.end ||
      w.end <= w.start ||
      (i && w.start < words[i - 1].end)
    )
      throw Error('Missing timing, overlap or word crosses cut')
    const edit = locks.get(w.id)
    if (edit && edit.ids[0] !== w.id) {
      if (r !== span || speaker !== w.speaker) throw Error('Locked phrase crosses join or speaker')
      ids.push(w.id)
      end = ms(r.destination + w.end - r.start)
      unclear ||= !!w.uncertain
      if (w.breakAfter && edit.ids.at(-1) === w.id) flush()
      continue
    }
    const text =
      edit?.text ??
      w.text.replace(/\p{Script=Devanagari}[\p{Script=Devanagari}\p{M}]*/gu, (v) =>
        Object.hasOwn(dict, v) ? dict[v] : v,
      )
    if (!text.trim() || /[\x00-\x1f]|-->/.test(text)) throw Error('Invalid caption text')
    if (span !== r || speaker !== w.speaker) flush()
    span = r
    speaker = w.speaker
    const line = lines.at(-1) ?? '',
      joined = line + (line && !/^[.,!?।]/.test(text) ? ' ' : '') + text
    if (line && splitText(joined, 'Character').length <= 32) lines[lines.length - 1] = joined
    else {
      if (lines.length === 2) flush()
      lines.push(text)
    }
    if (!ids.length) start = ms(r.destination + w.start - r.start)
    end = ms(r.destination + w.end - r.start)
    ids.push(w.id)
    unclear ||= !!w.uncertain
    if (w.breakAfter && (!edit || edit.ids.length === 1)) flush()
  }
  flush()
  if (cues.some((q, i) => q.start >= q.end || (i && q.start < cues[i - 1].end)))
    throw Error('Invalid cue duration')
  const srt =
    cues.map((q, i) => [i + 1, stamp(q.start) + ' --> ' + stamp(q.end), q.text].join('\n')).join('\n\n') +
    '\n'
  return {
    cues,
    srt: new TextEncoder().encode(srt),
    lockedIds: edits.filter((e) => e.locked).flatMap((e) => e.ids),
  }
}
export function highlights(cues: ReturnType<typeof captions>['cues'], from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to > cues.length ||
    to <= from ||
    to - from > 96
  )
    throw Error('Select 1–96 cues')
  return cues
    .slice(from, to)
    .map((q) => ({ kind: 'editableText', text: q.text, inMs: q.start, outMs: q.end }))
}
