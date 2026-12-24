import type { Curve } from './contracts.ts'
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(n, max))
export const curves: Record<string, Curve> = {
  Linear: [0, 0, 1, 1],
  'Ease In': [0.42, 0, 1, 1],
  'Ease Out': [0, 0, 0.58, 1],
  'Ease In Out': [0.42, 0, 0.58, 1],
  Smooth: [0.65, 0, 0.35, 1],
  Snappy: [0.16, 1, 0.3, 1],
  Exponential: [0.87, 0, 0.13, 1],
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
