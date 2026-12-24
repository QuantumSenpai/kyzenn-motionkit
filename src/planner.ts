import { random } from './math.ts'
export const beats = ['Hook', 'Introduction', 'Build-up', 'Main content', 'Human moments', 'Climax', 'Outro']
export function suggest(count: number, target: number, style: number) {
  const weights = [8, 12, 14, 26, 15, 17, 8].map((w, i) => w * (0.8 + 0.4 * random(style, count + i)))
  const total = weights.reduce((a, b) => a + b)
  const lengths = weights.map((w) => Math.round((w / total) * target * 100))
  lengths[3] += Math.round(target * 100) - lengths.reduce((a, b) => a + b)
  return lengths.map((n) => n / 100)
}
