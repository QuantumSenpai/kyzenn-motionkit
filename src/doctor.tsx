import { draw, state as s } from './state.ts'
import { Section, Select } from './ui.tsx'
const diagnostics = [
  [
    'Missing footage',
    'Error',
    'Speaker_03.mov',
    'Source file missing',
    'Relink from backup',
    'Black frames',
    'AE / Pr',
  ],
  [
    'Offline media',
    'Error',
    'Lobby_119.jpg',
    'Source volume offline',
    'Reconnect volume',
    'Blank image',
    'AE / Pr',
  ],
  [
    'Missing fonts',
    'Warning',
    'Title / Inter Bold',
    'Font unavailable',
    'Install licensed font',
    'Layout changes',
    'AE / Pr',
  ],
  [
    'Large photographs',
    'Warning',
    'Group_02.tif',
    '12000 × 8000',
    'Create scaled copy',
    'High RAM use',
    'AE / Pr',
  ],
  [
    'Duplicate assets',
    'Info',
    'IMG_008.jpg',
    'Same sample checksum',
    'Compare sources',
    'Project clutter',
    'AE / Pr',
  ],
  [
    'Expression errors',
    'Error',
    'Logo / Scale',
    'Reference missing',
    'Review layer reference',
    'Animation stops',
    'AE',
  ],
  [
    'Unsupported codecs',
    'Error',
    'Archive.avi',
    'Legacy encoding',
    'Transcode copy',
    'Decode failure',
    'AE / Pr',
  ],
  [
    'Variable frame rate',
    'Warning',
    'Phone_02.mp4',
    '24–31 fps',
    'Convert to constant fps',
    'Timing drift',
    'AE / Pr',
  ],
  [
    'Disconnected external drives',
    'Error',
    'Event SSD',
    'Volume not mounted',
    'Check cable',
    'Missing media',
    'AE / Pr',
  ],
  [
    'Heavy compositions',
    'Warning',
    'Intro 4K',
    'Multiple blur passes',
    'Reduce preview resolution',
    'Slow playback',
    'AE',
  ],
  [
    'Excessive layer counts',
    'Warning',
    'Photo Wall',
    '630 layers',
    'Group by sequence',
    'Slow timeline',
    'AE',
  ],
  [
    'Invalid media paths',
    'Error',
    'B-roll_01',
    'Old drive path',
    'Locate source',
    'Offline asset',
    'AE / Pr',
  ],
  ['Proxy recommendations', 'Info', 'Keynote 8K', 'High bitrate', 'Make proxy', 'Choppy playback', 'AE / Pr'],
  [
    'Cache recommendations',
    'Info',
    'Cache drive',
    '3 GB remaining',
    'Review cache location',
    'Short previews',
    'AE / Pr',
  ],
]
export function Doctor() {
  const f = s.doctor,
    rows = diagnostics.filter(
      ([cat, sev]) =>
        (f.category === 'All' || cat === f.category) && (f.severity === 'All' || sev === f.severity),
    )
  return (
    <>
      <div class="pad stack">
        <h1>Project Doctor</h1>
        <p class="warn">Demo report · no Adobe project scanned</p>
        <div class="row">
          <Select
            label="Severity"
            items={['All', 'Info', 'Warning', 'Error']}
            value={f.severity}
            on={(v) => {
              f.severity = v
              draw()
            }}
          />
          <Select
            label="Category"
            items={['All', ...diagnostics.map((x) => x[0])]}
            value={f.category}
            on={(v) => {
              f.category = v
              draw()
            }}
          />
        </div>
        <small>{rows.length} findings · manual resolution only</small>
      </div>
      <div class="results">
        {rows.map(([cat, sev, item, why, fix, impact, h]) => (
          <Section
            key={cat}
            title={cat}
            extra={<small class={sev === 'Error' ? 'error' : sev === 'Warning' ? 'warn' : ''}>{sev}</small>}
          >
            <strong>
              {item} · {h}
            </strong>
            <span>
              {why} · {impact}
            </span>
            <small>Suggested · {fix}</small>
          </Section>
        ))}
      </div>
    </>
  )
}
