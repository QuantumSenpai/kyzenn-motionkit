import { second, type Timeline } from './review.ts'
import type { Work } from './companion.ts'
type Rhythm = {
  bass: boolean
  treble: boolean
  threshold: number
  spacingMs: number
  mode: 'hits' | 'grid'
  bpm?: number
  phaseMs: number
  subdivision: number
  every: number
  firstMs?: number
}
export function rhythm(job: Work, t: Timeline, s: Rhythm) {
  const empty = { ticks: [] as bigint[], confidence: 0, bpm: 0, unstable: false }
  if (typeof s.bass !== 'boolean' || typeof s.treble !== 'boolean') throw Error('Invalid detector bands')
  if (job.state === 'Cancelled' || (!s.bass && !s.treble)) return empty
  if (
    job.task !== 'Music' ||
    job.source !== t.media.id ||
    job.state !== 'Completed' ||
    job.result.mode !== 'onsets' ||
    job.result.rate !== '16000' ||
    (BigInt(job.result.samples) * second) / 16000n !== t.media.length
  )
    throw Error('Select the aligned music stem')
  const raw = JSON.parse(job.result.hits)
  if (
    !Array.isArray(raw) ||
    raw.length > 32768 ||
    !['hits', 'grid'].includes(s.mode) ||
    ![0.5, 1, 2, 4].includes(s.subdivision) ||
    ![1, 2, 4].includes(s.every) ||
    ![s.phaseMs, s.threshold, s.spacingMs, s.firstMs ?? 0].every(Number.isSafeInteger) ||
    Math.abs(s.phaseMs) > 60000 ||
    s.threshold < 0 ||
    s.threshold > 65536 ||
    s.spacingMs < 50 ||
    s.spacingMs > 2000 ||
    (s.bpm !== undefined && !(Number.isFinite(s.bpm) && s.bpm >= 40 && s.bpm <= 240))
  )
    throw Error('Invalid detector settings')
  const hits: number[] = []
  let lastPower = 0
  let previous = -1
  for (const row of raw) {
    if (
      !Array.isArray(row) ||
      row.length !== 3 ||
      !row.every(Number.isSafeInteger) ||
      row[0] <= previous ||
      row[0] >= Number(job.result.samples) ||
      row[1] < 0 ||
      row[2] < 0
    )
      throw Error('Invalid onset')
    previous = row[0]
    const power = Math.max(s.bass ? row[1] : 0, s.treble ? row[2] : 0)
    if (power <= s.threshold) continue
    if (row[0] - (hits.at(-1) ?? -Infinity) >= 16 * s.spacingMs) hits.push(row[0])
    else if (power > lastPower) hits[hits.length - 1] = row[0]
    else continue
    lastPower = power
  }
  if (!hits.length) return empty
  const intervals = hits
    .slice(1)
    .map((x, i) => x - hits[i])
    .filter((x) => x >= 4000 && x <= 24000)
  const period = intervals.slice().sort((a, b) => a - b)[Math.floor(intervals.length / 2)]
  const bpm = s.bpm ?? (period ? Math.round(960000 / period) : 0)
  const confidence =
    intervals.filter((d) => Math.abs(d - period) <= period * 0.06).length / Math.max(1, hits.length - 1)
  const unstable = confidence < 0.85 || hits.length < 4
  if (s.mode === 'grid' && (!bpm || (!s.bpm && unstable)))
    return { ...empty, unstable: true, confidence, bpm }
  const ticks = new Set<bigint>()
  const f = t.media.frame
  const first = s.firstMs === undefined ? hits[0] : s.firstMs * 16
  if (first < 0 || first >= Number(job.result.samples)) throw Error('Downbeat outside stem')
  for (let i = 0; i <= (s.mode === 'grid' ? 120000 : hits.length - 1); i += s.every) {
    const sample = s.mode === 'hits' ? hits[i] : first + Math.round((i * 960000) / (bpm * s.subdivision))
    if (sample >= Number(job.result.samples)) break
    const mapped = t.map((BigInt(sample + 16 * s.phaseMs) * second) / 16000n)
    if (mapped === null) continue
    const snapped = ((mapped + f / 2n) / f) * f
    if (snapped < t.length) ticks.add(snapped)
  }
  return { ticks: [...ticks], confidence, bpm, unstable }
}

// The companion returns positive energy changes, in sample order at 16 kHz.
export function beatSamples(job:Pick<Work,'task'|'state'|'result'>,sensitivity:number,spacing:number,strong:boolean,bass:boolean) {
  if(job.task!=='Music'||job.state!=='Completed'||job.result.mode!=='onsets'||job.result.rate!=='16000'||
    !Number.isInteger(spacing)||spacing<50||spacing>2000||!(sensitivity>=0&&sensitivity<=100)||
    !/^\d+$/.test(job.result.samples)||job.result.hits.length>2_000_000)throw Error('Invalid music analysis')
  const rows=JSON.parse(job.result.hits)
  if(!Array.isArray(rows)||rows.length>32768)throw Error('Invalid onset data')
  let previous=-1
  const peaks=rows.map(row=>{
    if(!Array.isArray(row)||row.length!==3||!row.every(Number.isSafeInteger)||row[0]<=previous||
      row[0]>=Number(job.result.samples)||row.slice(1).some(v=>v<0||v>65536))throw Error('Invalid peak')
    previous=row[0]
    return {at:previous,power:bass?row[1]:Math.max(row[1],row[2])}
  })
  const accepted:typeof peaks=[]
  for(let i=0;i<peaks.length;i++){
    const p=peaks[i]
    const near=peaks.slice(Math.max(0,i-10),i+11).filter(v=>v!==p&&Math.abs(v.at-p.at)<8000)
    // A loud kick should not raise the noise floor for neighboring hats.
    const powers=near.map(v=>v.power).sort((a,b)=>a-b)
    const floor=powers.length>=4 ? powers[Math.floor(powers.length/4)] : 0
    const threshold=210+4400*(1-sensitivity/100)**2.6
    if(p.power<Math.max(threshold,floor*(1.47-sensitivity*.009))*(strong?1.6:1))continue
    const last=accepted.at(-1)
    if(last && p.at-last.at<spacing*16){
      if(p.power>last.power)accepted[accepted.length-1]=p
    }else accepted.push(p)
  }
  if(accepted.length>2048)throw Error('Over 2048 beats. Increase spacing or reduce sensitivity')
  return accepted.map(p=>p.at)
}
