import type { Host, HostAdapter } from './contracts.ts'
export function mock(host: Host): HostAdapter {
  const frame = { name: 'Kolkata / Opening', width: 1080, height: 1920, fps: 30, duration: 42 }
  return {
    capabilities: { host, preview: true, projectWrites: false, undo: false, media: false },
    context: {
      name: 'Kolkata 2026',
      selection: { layers: host === 'AE' ? 4 : 0, keys: host === 'AE' ? 8 : 0, clips: host === 'Pr' ? 4 : 0 },
      ...(host === 'AE' ? { comp: frame } : { sequence: { ...frame, tracks: 6 } }),
    },
    review: (plan) =>
      plan.validation.valid
        ? {
            status: 'simulated',
            message: 'Demo · ' + plan.estimate + ' operations reviewed · project unchanged',
          }
        : { status: 'blocked', message: plan.validation.errors.join(' · ') },
  }
}
export interface Asset {
  id: number
  src: string
  name: string
  video: boolean
  duration: number
  x: number
  y: number
  crop: string
  missing?: boolean
  ratio?: number
}
export const sampleStills = ['./night.webp', './ember.webp']
export function photo(i:number){
  const n=i%8
  return n===4 ? sampleStills[0] : n===5 || n===7 ? sampleStills[1] : './photos/'+n+'.jpg'
}
export function eventAssets(): Asset[] {
  return Array.from({ length: 160 }, (_, i) => {
    const video = i >= 119
    return {
      id: i,
      video,
      src: photo(i === 7 ? 0 : i),
      missing: i === 118,
      ratio: [9 / 16, 16 / 9, 1, 4 / 5][i % 4],
      name:
        (i === 7 ? 'Duplicate' : i === 118 ? 'Offline' : i % 3 ? 'Kolkata' : 'Speaker ' + ((i % 5) + 1)) +
        '_' +
        (i === 41 ? 'International_design_community_behind_the_scenes_'.repeat(4) : '') +
        String(i + 1).padStart(3, '0') +
        (video ? '.mov' : '.jpg'),
      x: 50,
      y: 50,
      duration: video && i % 2 ? 0.5 : 2,
      crop: 'Cover',
    }
  })
}
