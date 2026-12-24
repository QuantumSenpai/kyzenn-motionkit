import type { Field, MediaJob } from './contracts.ts'
import { defaults, num, pick, str } from './core.ts'
import { advance, urlError } from './jobs.ts'
import { draw, state as s, update } from './state.ts'
import { photo } from './mock.ts'
import { B, Fields, Section, Tabs, Text } from './ui.tsx'
const dest = {
  destination: str('Destination', 'Movies/MotionKit'),
  duplicates: pick('Duplicates', ['Rename', 'Skip']),
  import: pick('Import after', ['No', 'Yes']),
}
const res = pick('Resolution', ['Original', '720p', '1080p', '1440p', '2160p'])
const forms: Record<string, Record<string, Field>> = {
  Download: {
    quality: pick('Quality', ['Best available', ...res.options!.slice(1)]),
    start: num('Start', 0, 0, 179, 0.1, 's'),
    end: num('End', 180, 0.1, 180, 0.1, 's'),
    filename: str('File name', 'kolkata-event'),
    ...dest,
  },
  Convert: {
    format: pick('Format', ['MP4 · H.264', 'MP4 · HEVC', 'MOV · ProRes', 'WAV', 'MP3', 'M4A']),
    resolution: res,
    fps: pick('Frame rate', ['Source', '23.976', '24', '25', '30', '50', '60']),
    compatible: pick('Adobe mode', ['Standard', 'Constant FPS', 'Edit friendly']),
    ...dest,
  },
  Proxies: {
    resolution: pick('Proxy size', ['540p', '720p', '1080p']),
    codec: pick('Codec', ['ProRes Proxy', 'H.264', 'HEVC']),
    ...dest,
  },
}
const values = Object.fromEntries(Object.entries(forms).map(([k, f]) => [k, defaults(f)]))
let url = '',
  confirmed = false,
  files: string[] = [],
  timer = 0
const decisions: Record<string, string> = {}
const findings = [
  'Duplicate detection',
  'Similar photographs',
  'Burst grouping',
  'Blur estimation',
  'Exposure warnings',
  'Vertical crop suitability',
  'Unstable video ranges',
  'Black frames',
  'Freeze frames',
  'Suggested usable ranges',
]
const examples = [
  'Same content · IMG_008',
  '94% match · IMG_023',
  '6 frames · 0.8 s',
  'Low sharpness · 21/100',
  'Highlights clipped · 12%',
  'Portrait crop cuts left edge',
  '00:06 – 00:09',
  '00:12 – 00:13',
  '00:15 – 00:17',
  '00:18 – 00:31',
]
function Analyse() {
  return (
    <>
      <p class="pad">Demo findings · choices stay in memory. Originals untouched.</p>
      <div class="results">
        {findings.map((name, i) => (
          <Section title={name} extra={<small>{decisions[name]}</small>}>
            <div class="row">
              <img class="mini" src={photo(i)} alt="Demo frame" />
              {decisions[name] === 'Compare' && (
                <img class="mini" alt="Comparison" src={photo(i ? i + 1 : i)} />
              )}
              <span class="grow">{examples[i]}</span>
            </div>
            <div class="wrap">
              {['Accept', 'Reject', 'Compare', 'Manual review'].map((n) => (
                <B
                  active={decisions[name] === n}
                  on={() => {
                    decisions[name] = n
                    draw()
                  }}
                >
                  {n}
                </B>
              ))}
            </div>
          </Section>
        ))}
      </div>
    </>
  )
}
const active = (j: MediaJob) => ['Running', 'Queued'].includes(j.state)
export function schedule() {
  clearTimeout(timer)
  if (document.hidden || !s.jobs.some(active)) return
  timer = window.setTimeout(() => {
    const j = s.jobs.find(active)
    if (j) advance(j, 'tick')
    draw()
    schedule()
  }, 500)
}
function Queue({ history }: { history: boolean }) {
  const jobs = s.jobs.filter((j) => (history ? !active(j) && j.state !== 'Paused' : j.state !== 'Complete'))
  return (
    <div class="pad stack">
      {history && jobs.length > 0 && (
        <B
          on={() => {
            s.jobs = s.jobs.filter((j) => active(j) || j.state === 'Paused')
            draw()
          }}
        >
          Clear finished history
        </B>
      )}
      {!jobs.length && (
        <p class="sub">
          {history ? 'No completed simulations' : 'Queue empty · choose a media task to simulate.'}
        </p>
      )}
      {jobs.map((j) => (
        <div class="stack job" key={j.id}>
          <strong>{j.name}</strong>
          <span>
            {j.task} · {j.state} · {j.percent}%{' '}
            {active(j) && '· ETA ' + Math.ceil((100 - j.percent) / 4) + ' s'}
          </span>
          <progress value={j.percent} max="100" />
          <small>{Object.values(j.settings).join(' · ')}</small>
          <div class="wrap">
            {active(j) || j.state === 'Paused' ? (
              <>
                <B
                  on={() => {
                    advance(j, 'pause')
                    schedule()
                    draw()
                  }}
                >
                  {j.state === 'Paused' ? 'Resume' : 'Pause'}
                </B>
                <B
                  on={() => {
                    advance(j, 'cancel')
                    schedule()
                    draw()
                  }}
                >
                  Cancel
                </B>
              </>
            ) : j.state === 'Complete' ? (
              <B disabled t="No file was created in demo mode">
                Reveal in Finder · unavailable
              </B>
            ) : (
              <B
                on={() => {
                  advance(j, 'retry')
                  s.media = 'Queue'
                  schedule()
                  draw()
                }}
              >
                Retry
              </B>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
export function Media() {
  const tab = s.media,
    p = values[tab],
    dl = tab === 'Download'
  const error = dl
    ? urlError(url) ||
      (!confirmed
        ? 'Confirm usage rights'
        : +p.start >= +p.end
          ? 'End must follow start'
          : !String(p.filename).trim()
            ? 'Enter a name'
            : '')
    : files.length
      ? ''
      : 'Select authorised media'
  const names = dl ? [p?.filename + '.mp4'] : files
  function enqueue() {
    let skipped = 0
    if (s.jobs.length + names.length > 500)
      return update('500 job limit · clear finished history or reduce batch')
    for (const name of names) {
      const count = s.jobs.filter((j) => j.name === name || j.name.startsWith(name + ' (')).length
      if (count && p.duplicates === 'Skip') {
        skipped++
        continue
      }
      s.jobs.push({
        task: tab,
        id: ++s.queueId,
        state: 'Queued',
        percent: 0,
        name: count ? name + ' (' + (count + 1) + ')' : name,
        settings: { ...p },
      })
    }
    s.media = 'Queue'
    schedule()
    update(skipped ? skipped + ' duplicates skipped' : 'Demo queue · no files written')
  }
  return (
    <>
      <div class="pad stack">
        <div class="row">
          <h1>Media dock</h1>
          <small class="warn">Simulation only</small>
        </div>
        <div class="mediaTabs">
          <Tabs
            items={['Download', 'Convert', 'Proxies', 'Analyse', 'Queue', 'History']}
            value={tab}
            on={(v) => {
              s.media = v
              update()
            }}
          />
        </div>
      </div>
      {tab === 'Analyse' ? (
        <Analyse />
      ) : !p ? (
        <Queue history={tab === 'History'} />
      ) : (
        <div class="split" key={tab}>
          <Section title={dl ? 'Authorised non-music video' : 'Local media'}>
            {dl ? (
              <>
                <Text
                  label="Video URL"
                  value={url}
                  max={2048}
                  on={(v) => {
                    url = v
                    draw()
                  }}
                  placeholder="https://…"
                />
                <label class="row">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => {
                      confirmed = e.currentTarget.checked
                      draw()
                    }}
                  />
                  I have rights to this non-music video
                </label>
                {!urlError(url) && (
                  <div class="row">
                    <img class="mini" src={photo(1)} alt="Demo poster" />
                    <div>
                      Demo · Event film
                      <br />
                      03:00 · up to 2160p
                    </div>
                  </div>
                )}
                <small>Sample metadata only. URL stays in memory.</small>
              </>
            ) : (
              <>
                <input
                  aria-label="Select authorised media"
                  type="file"
                  multiple
                  accept="video/*,audio/*"
                  onChange={(e) => {
                    files = Array.from(e.currentTarget.files || [], (f) => f.name)
                    draw()
                  }}
                />
                <B
                  on={() => {
                    files = ['Keynote.mov', 'Audience.mov', 'Closing.mov']
                    draw()
                  }}
                >
                  Use demo batch
                </B>
                <small>
                  {files.length} selected · {files.slice(0, 4).join(', ')}
                </small>
                {tab === 'Proxies' && (
                  <p>
                    Estimated{' '}
                    {Math.round(
                      files.length *
                        (parseInt(String(p.resolution)) / 540) ** 2 *
                        (p.codec === 'ProRes Proxy' ? 150 : p.codec === 'H.264' ? 34 : 21),
                    )}{' '}
                    MB · demo 60 s each
                  </p>
                )}
              </>
            )}
          </Section>
          <Section title="Output">
            <Fields fields={forms[tab]} p={p} />
            <small>
              {p.destination}/
              {dl
                ? names[0]
                : tab === 'Proxies'
                  ? '[name]_proxy.mov'
                  : '[name].' + String(p.format).split(' ')[0].toLowerCase()}
            </small>
            {(error || !String(p.destination).trim()) && (
              <small class={dl && url ? 'warn' : ''}>{error || 'Enter destination'}</small>
            )}
            <B primary disabled={!!error || !String(p.destination).trim()} on={enqueue}>
              Simulate {tab.toLowerCase()}
            </B>
          </Section>
        </div>
      )}
    </>
  )
}
