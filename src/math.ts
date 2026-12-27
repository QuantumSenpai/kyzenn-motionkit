import type { Curve } from './contracts.ts'
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(n, max))
export const curves: Record<string, Curve> = {
  'Cinematic Smooth': [.42,0,.26,1],
  'AMV Velocity': [.73,.03,.89,.32],
  'Soft Impact': [.21,.72,.34,1],
  'Hard Impact': [.09,.85,.15,1],
  'Exponential Push': [.79,.01,.9,.16],
  'Rapid Deceleration': [.08,.66,.18,1],
  'Smooth Recovery': [.18,.52,.29,1],
  'Elastic Settle': [.24,1.38,.47,1],
  Whip: [.68,0,.19,1],
  'Camera Inertia': [.28,.08,.19,1],
  Linear: [0, 0, 1, 1],
  'Ease In': [0.42, 0, 1, 1],
  'Ease Out': [0, 0, 0.58, 1],
  'Ease In Out': [0.42, 0, 0.58, 1],
  Smooth: [0.65, 0, 0.35, 1],
  Snappy: [0.16, 1, 0.3, 1],
  Exponential: [0.87, 0, 0.13, 1],
  Aggressive: [.77,0,.14,1],
  Cinematic: [.45,.08,.33,1],
  'Fast Start': [.13,.79,.28,1],
  'Fast End': [.72,0,.87,.21],
  'Slow Fast Slow': [.69,.03,.31,.97],
  'Fast Slow Fast': [.17,.74,.82,.26],
  Impact: [.12,.96,.25,1],
  'Velocity Zoom': [.82,.02,.94,.36],
  Overshoot: [0.34, 1.56, 0.64, 1],
}
export const easings = [...Object.keys(curves), 'Bounce', 'Spring', 'Elastic']
function cubic(t: number, a: number, b: number) {
  return 3 * (1 - t) * t * ((1 - t) * a + t * b) + t ** 3
}
export function ease(x: number, name: string, c = curves[name]): number {
  if (x <= 0 || x >= 1) return clamp(x)
  if (name === 'Elastic') return 1 - 2 ** (-10 * x) * Math.cos(7 * Math.PI * x) - x / 1024
  if (name === 'Spring') return 1 - Math.exp(-7 * x) * Math.cos(14 * x) + Math.exp(-7) * Math.cos(14) * x
  if (name === 'Bounce') return 1 - Math.abs(Math.cos(x * 11)) * (1 - x) ** 2
  let lo = 0,
    hi = 1
  for (let i = 0; i < 20; i++) {
    const t = (lo + hi) / 2
    if (cubic(t, c[0], c[2]) < x) lo = t
    else hi = t
  }
  return cubic((lo + hi) / 2, c[1], c[3])
}
export function random(seed: number, index: number) {
  let x = Math.imul(seed + 1, 2654435761) ^ Math.imul(index + 1, 1597334677)
  x = Math.imul(x ^ (x >>> 16), 2246822507)
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296
}
export function timeline(durations: number[], gap: number) {
  let end = 0
  const starts = durations.map((d, i) => {
    const start = i ? end + Math.max(gap, -0.8 * Math.min(d, durations[i - 1])) : 0
    end = start + d
    return start
  })
  return { starts, end }
}
export function splitText(text: string, mode: string) {
  if (mode === 'Character') {
    const parts: string[] = []
    // Older CEP ICU versions can split an Indic conjunct immediately after the virama.
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
      if (/[\u094d\u09cd]\u200d?$/u.test(parts.at(-1) || '') && /^\p{Letter}/u.test(segment))
        parts[parts.length - 1] += segment
      else parts.push(segment)
    }
    return parts
  }
  return text.split(mode === 'Paragraph' ? /\n\s*\n/ : mode === 'Line' ? /\n/ : /\s+/).filter(Boolean)
}
export function indexAt(starts: number[], t: number) {
  let lo = 0,
    hi = starts.length
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1
    if (starts[mid] <= t) lo = mid
    else hi = mid
  }
  return lo
}

// Saved variants stay separate from the v1 registry and its packaged schema.
export const curveFamilies: Record<string, Curve> = {
  'Slow drift': [0.48, 0.17, 0.56, 0.86],
  'Fast attack': [0.08, 0.8, 0.23, 1],
  'Soft landing': [0.32, 0.24, 0.28, 1],
  'Back in': [0.47, -0.4, 0.8, 0.56],
  'Back out': [0.2, 0.44, 0.53, 1.4],
}
export function graphPreview(name: string, seconds: number, delta: number, mirror = false, custom?: Curve) {
  const source = custom ?? curveFamilies[name] ?? curves[name]
  if (!Number.isFinite(delta) || !Number.isFinite(seconds) || seconds <= 0) throw Error('Invalid segment')
  if (
    source &&
    (source.length !== 4 ||
      !source.every((n, i) => Number.isFinite(n) && (i % 2 ? n >= -1 && n <= 2 : n >= 0 && n <= 1)))
  )
    throw Error('Invalid handles')
  const cubic: Curve | undefined = source && [
    Math.max(0.001, source[0]),
    source[1],
    Math.min(0.999, source[2]),
    source[3],
  ]
  function value(x: number) {
    if (cubic) return ease(x, 'Custom', cubic)
    if (name === 'Double hit') return x + 0.35 * Math.sin(4 * Math.PI * x) * (1 - x)
    if (name === 'Damped settle') return ease(x, 'Spring')
    if (name === 'Stepped hold') return Math.floor(x * 4) / 4
    throw Error('Unknown curve')
  }
  const points = Array.from({ length: 65 }, (_, i) => {
    const x = i / 64
    return { seconds: x * seconds, value: delta * (mirror ? 1 - value(1 - x) : value(x)) }
  })
  return { points, approximate: !cubic || source.some((n, i) => n !== cubic[i]), addedKeys: cubic ? 0 : 63 }
}
