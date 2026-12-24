import { useEffect, useRef, useState } from 'preact/hooks'
import {
  request,
  accepted,
  categories,
  running,
  unpair,
  type FileEntry,
  type Session,
  type Values,
  type Work,
} from './companion.ts'
import { B, Section, Select, Tabs, Text } from './ui.tsx'
import { native, readOnly, prefs, state as s, draw, open, params } from './state.ts'

import { reels } from './core.ts'

const sections = ['Download', 'Convert', 'Proxies', 'Analyse', 'Queue', 'History']
const formats = [
  'MP4 H.264',
  'MOV H.264',
  'MP4 HEVC',
  'MOV HEVC',
  'ProRes Proxy',
  'ProRes LT',
  'ProRes 422',
  'MOV Remux',
  'MP4 Remux',
  'WAV',
  'MP3',
  'M4A',
  'AAC',
]
const audio = formats.slice(-4)
const name = (path: string) => path.split('/').pop() || path
const mb = (bytes: number) => (bytes / 1000000).toFixed(1) + ' MB'
const movie = /\.(mp4|mov|m4v|mxf|webm|mkv)$/i
const still = /\.(png|heic|heif|jpe?g)$/i
let session: Session | undefined,
  files: FileEntry[] = [],
  selection = new Set<string>(),
  message = '',
  pending = false,
  offset = 0,
  compare: string[] = []
const auto = new Map<string, string>()
const settings: Record<string, Values> = {
  Download: { url: '', name: '', from: '', to: '', format: '' },
  Convert: {
    format: formats[0],
    resolution: '0',
    fps: '',
    bitrate: '8000',
    quality: '20',
    rate: '48000',
    channels: '2',
    from: '',
    to: '',
    name: '',
  },
  Proxies: { format: 'ProRes Proxy', resolution: '720', bitrate: '4000', folder: 'Proxies' },
  Analyse: { samples: '4' },
}
const review: Record<string, Values> = {}
let findings: string[] = []
let downloads: Values[] = []
let rights = false,
  importAfter = false,
  sort = 'Name',
  filter = 'All',
  orientation = 'All',
  minSize = '0',
  style = reels[0],
  target = '12',
  savedName = 'My conversion',
  customHeight = false
function presets(): Record<string, Values> {
  try {
    return JSON.parse(localStorage.getItem('motionkit.convert.v1') || '{}') || {}
  } catch {
    return {}
  }
}
function videoUrl(raw: string) {
  try {
    const url = new URL(raw)
    const id =
      url.hostname === 'youtu.be'
        ? url.pathname.slice(1)
        : url.pathname.startsWith('/shorts/')
          ? url.pathname.slice(8)
          : url.searchParams.get('v')
    if (
      url.protocol === 'https:' &&
      ['youtu.be', 'www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname) &&
      !url.searchParams.has('list') &&
      id
    )
      return 'https://www.youtube.com/watch?v=' + id
  } catch {}
  return raw
}
function change(tab: string) {
  s.media = tab
  offset = 0
  message = ''
  draw()
}
function resetFiles() {
  findings = []
  files = []
  selection.clear()
  compare = []
  offset = 0
  for (const id in review) delete review[id]
}
async function act(task: () => Promise<void>) {
  if (pending) return
  pending = true
  message = ''
  draw()
  try {
    await task()
  } catch (e) {
    message = e instanceof Error ? e.message : String(e)
  } finally {
    pending = false
    draw()
  }
}
async function update(op = 'status', args: Values = {}) {
  session = await request(op, args)
}
async function scan() {
  files = (await request<{ assets: FileEntry[] }>('list')).assets
  selection = new Set([...selection].filter((id) => files.some((f) => f.id === id)))
  await update()
}
async function pair(token: string) {
  session = await request('status', {}, token)
  resetFiles()
  if (session?.input) await scan()
}
function Thumbnail({ id }: { id: string }) {
  const [src, set] = useState('')
  useEffect(() => {
    let live = true
    request<{ image: string }>('thumb', { id })
      .then((v) => {
        if (live) set('data:image/jpeg;base64,' + v.image)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return src ? (
    <img class="reviewImage" src={src} alt="Analysis preview" />
  ) : (
    <small>Preview unavailable or expired</small>
  )
}
function option(label: string, items: string[], value: string, fn: (v: string) => void) {
  return (
    <label>
      {label}
      <Select
        label={label}
        items={items}
        value={value}
        on={(v) => {
          fn(v)
          draw()
        }}
      />
    </label>
  )
}
function field(f: Values, k: string, label: string, items?: string[]) {
  return items ? (
    option(label, items, f[k] || '', (v) => {
      f[k] = v
    })
  ) : (
    <label>
      {label}
      <Text
        label={label}
        value={f[k] || ''}
        on={(v) => {
          f[k] = v
          draw()
        }}
      />
    </label>
  )
}
function watchImport(jobs: Work[]) {
  if (!native?.context.token || !importAfter) return
  for (const j of jobs) if (running(j)) auto.set(j.id, native.context.token)
}
async function refreshJobs() {
  await update()
  for (const job of session!.ledger.jobs) {
    if (!auto.has(job.id) || running(job)) continue
    const token = auto.get(job.id)
    auto.delete(job.id)
    if (!job.result.path) continue
    if (native && token === native.context.token) {
      message = await native.service('import', job.result.path)
      for (const [id, t] of auto) if (t === token) auto.set(id, native.context.token)
    } else message = 'Project changed. Import manually after refreshing Adobe.'
  }
}
function Queue({ jobs, history }: { jobs: Work[]; history: boolean }) {
  const items = jobs.filter((j) => (history ? !running(j) : running(j))).reverse()
  return (
    <div class="pad stack">
      <div class="wrap">
        <B disabled={pending} on={() => act(refreshJobs)}>
          Refresh jobs
        </B>
        {history && (
          <B
            disabled={pending || jobs.some(running)}
            on={() => {
              if (confirm('Clear job history only? Outputs and originals stay in place.'))
                void act(() => update('forget'))
            }}
          >
            Clear history
          </B>
        )}
        {!history && <B on={() => change('History')}>History · {jobs.length - items.length}</B>}
      </div>
      {!items.length && <small>{history ? 'No completed jobs' : 'No active jobs'}</small>}
      {items.slice(offset, offset + 12).map((j) => (
        <section key={j.id} class="stack">
          <strong>
            {j.task} · {name(j.name)}
          </strong>
          <small>
            {j.state} · {j.ms ? j.ms + ' ms' : Math.round(j.progress) + '%'} · {j.detail}
          </small>
          {running(j) && <progress max={100} value={j.progress} />}
          {j.result.path && (
            <>
              <small>{j.result.path}</small>
              <small>
                {j.result.engine} {j.result.codec} {j.result.audio}{' '}
                {j.result.duration && j.result.duration + ' s'} {j.result.reuse}
              </small>
            </>
          )}
          <div class="wrap">
            {running(j) && (
              <B
                disabled={pending || j.state === 'Cancelling'}
                on={() => act(() => update('cancel', { id: j.id }))}
              >
                Cancel
              </B>
            )}
            {['Interrupted', 'Failed', 'Cancelled'].includes(j.state) && (
              <B
                disabled={pending || j.attempts >= 4}
                on={() =>
                  act(async () => {
                    await update('retry', { id: j.id })
                    change('Queue')
                  })
                }
              >
                Retry · {4 - j.attempts} left
              </B>
            )}
            {j.result.path && (
              <>
                <B on={() => act(() => update('reveal', { id: j.id }))}>Reveal</B>
                <B on={() => act(() => update('reveal', { id: j.id, folder: 'yes' }))}>Folder</B>
                <B
                  on={() =>
                    act(async () => {
                      await navigator.clipboard.writeText(j.result.path)
                      message = 'Path copied'
                    })
                  }
                >
                  Copy path
                </B>
                <B
                  disabled={!native?.context.name || native.busy}
                  on={() =>
                    act(async () => {
                      message = await native!.service('import', j.result.path)
                    })
                  }
                >
                  Import
                </B>
              </>
            )}
          </div>
          {j.task === 'Proxy' && j.result.path && (
            <small>Verified file only. Attach manually in Adobe.</small>
          )}
        </section>
      ))}
      {pages(items.length)}
    </div>
  )
}
function pages(count: number) {
  return count > 12 ? (
    <div class="row">
      <B
        disabled={!offset}
        on={() => {
          offset -= 12
          draw()
        }}
      >
        Previous
      </B>
      <small>
        {offset + 1}–{Math.min(count, offset + 12)} / {count}
      </small>
      <B
        disabled={offset + 12 >= count}
        on={() => {
          offset += 12
          draw()
        }}
      >
        Next
      </B>
    </div>
  ) : null
}
function Library({ tab, jobs }: { tab: string; jobs: Work[] }) {
  const analyses = new Map(
    jobs.filter((j) => j.task === 'Analyse' && j.state === 'Completed').map((j) => [j.source, j.result]),
  )
  const get = (a: FileEntry) => analyses.get(a.id) || {}
  const analysed = tab === 'Analyse'
  const list = files.filter((a) =>
    analysed
      ? still.test(a.path) || movie.test(a.path)
      : movie.test(a.path) || (tab === 'Convert' && !still.test(a.path)),
  )
  const shown = list
    .filter((a) => {
      if (!analysed) return true
      const r = get(a)
      return (
        (filter === 'All' || r.group === filter || session!.ledger.reviews[a.id]?.decision === filter) &&
        (orientation === 'All' || (+r.width >= +r.height ? 'Landscape' : 'Portrait') === orientation) &&
        (!+minSize || Math.max(+r.width, +r.height) >= +minSize)
      )
    })
    .sort((a, b) =>
      !analysed || sort === 'Name'
        ? a.path.localeCompare(b.path)
        : sort === 'Score'
          ? +get(b).score - +get(a).score
          : (get(a).captured || '~').localeCompare(get(b).captured || '~'),
    )
  const selected = list.filter((a) => selection.has(a.id))
  const choices = shown.slice(offset, offset + 12)
  const reset = () => {
    offset = 0
    draw()
  }
  function decision(a: FileEntry) {
    const r = get(a)
    return (review[a.id] ??= {
      id: a.id,
      category: '09 Alternates',
      from: r.from || '',
      to: r.to || '',
      decision: 'Review',
      ...session!.ledger.reviews[a.id],
    })
  }
  return (
    <Section title={'Media · ' + list.length}>
      <div class="wrap">
        <B
          disabled={pending}
          on={() =>
            act(async () => {
              await update('pick', { kind: 'input' })
              resetFiles()
              await scan()
            })
          }
        >
          Choose folder
        </B>
        <B disabled={pending || !session?.input} on={() => act(scan)}>
          Refresh files
        </B>
        <B
          disabled={shown.length > 200}
          on={() => {
            selection = new Set(shown.map((a) => a.id))
            draw()
          }}
        >
          Select shown
        </B>
        <B
          on={() => {
            selection.clear()
            draw()
          }}
        >
          None
        </B>
      </div>
      <small>
        {session?.input || 'Choose an authorised media folder'} · {selected.length} selected
      </small>
      {analysed && (
        <>
          <div class="fields">
            {option('Sort', ['Name', 'Score', 'Capture time'], sort, (v) => {
              sort = v
              reset()
            })}
            {option(
              'Filter',
              [
                'All',
                'Recommended',
                'Review',
                'Similar',
                'Possible duplicate',
                'Technical issue',
                'Accept',
                'Reject',
                'Favourite',
              ],
              filter,
              (v) => {
                filter = v
                reset()
              },
            )}
            {option('Orientation', ['All', 'Landscape', 'Portrait'], orientation, (v) => {
              orientation = v
              reset()
            })}
            {option('Minimum long edge', ['0', '1080', '2160', '4000'], minSize, (v) => {
              minSize = v
              reset()
            })}
          </div>
          {compare.length > 0 && (
            <div class="compare">
              {compare.map((id) => (
                <div key={id}>
                  <Thumbnail id={id} />
                  <small>{name(files.find((a) => a.id === id)?.path || '')}</small>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {choices.map((a) => {
        const r = get(a)
        return (
          <div key={a.id} class="stack asset">
            <B
              active={selection.has(a.id)}
              t={a.path}
              on={() => {
                if (selection.has(a.id)) selection.delete(a.id)
                else selection.add(a.id)
                draw()
              }}
            >
              {name(a.path)} · {mb(a.size)}
            </B>
            {analysed && r.thumb && (
              <>
                <Thumbnail id={r.thumb} />
                <strong>
                  {r.group} · {r.score}/100
                </strong>
                <small>
                  {r.width} × {r.height} · {r.codec} {r.fps && Number(r.fps).toFixed(2) + ' fps'}{' '}
                  {r.duration && r.duration + ' s'} {r.framing} {r.captured}
                </small>
                <small>
                  {r.reason} · Luma {r.luma} · {r.clipping} · Edge detail {r.sharpness}
                </small>
                {r.times && (
                  <small>
                    Samples (s) · {r.times} · {r.range}
                  </small>
                )}
                <div class="wrap">
                  <B
                    active={compare.includes(a.id)}
                    on={() => {
                      compare = compare.includes(a.id)
                        ? compare.filter((x) => x !== a.id)
                        : [...compare.slice(-1), a.id]
                      draw()
                    }}
                  >
                    Compare
                  </B>
                  {r.match && (
                    <B
                      on={() => {
                        compare = [r.match, a.id]
                        draw()
                      }}
                    >
                      See match
                    </B>
                  )}
                </div>
                <div class="fields">
                  {r.times && (
                    <>
                      {field(decision(a), 'from', 'In (s)')}
                      {field(decision(a), 'to', 'Out (s)')}
                    </>
                  )}
                  {option('Event section', categories, decision(a).category, (v) => {
                    decision(a).category = v
                  })}
                  {field(decision(a), 'category', 'Folder name')}
                </div>
                <div class="wrap">
                  {['Accept', 'Reject', 'Favourite', 'Review'].map((value) => (
                    <B
                      active={session?.ledger.reviews[a.id]?.decision === value}
                      disabled={pending}
                      on={() =>
                        act(async () => {
                          const saved = { ...decision(a), decision: value }
                          await update('review', saved)
                          review[a.id] = saved
                        })
                      }
                    >
                      {value === 'Review' ? 'Restore' : value}
                    </B>
                  ))}
                  <B
                    disabled={!native?.context.name}
                    on={() =>
                      act(async () => {
                        message = await native!.service('import', a.path)
                      })
                    }
                  >
                    Import full source
                  </B>
                </div>
              </>
            )}
          </div>
        )
      })}
      {pages(shown.length)}
    </Section>
  )
}
function EventPlan() {
  const kept = files.filter((a) => accepted(session!.ledger.reviews[a.id]))
  const groups = new Map<string, string[]>()
  for (const a of kept) {
    const key = session!.ledger.reviews[a.id].category || '09 Alternates'
    groups.set(key, [...(groups.get(key) || []), a.id])
  }
  const order = [...groups.keys()].sort()
  const lengths = order.map(
    (k) => +((Math.max(1, Math.min(600, +target || 12)) * groups.get(k)!.length) / kept.length).toFixed(2),
  )
  return (
    <Section title={'Event plan · ' + kept.length + ' accepted'}>
      <small>
        Assign categories and edit ranges before accepting. Scores describe technical signals only. Copy
        keeps the full source.
      </small>
      <div class="fields">
        {option('Reel recipe', reels, style, (v) => {
          style = v
        })}
        <Text
          label="Target seconds"
          value={target}
          on={(v) => {
            target = v
            draw()
          }}
        />
      </div>
      {order.map((k, i) => (
        <small>
          {k} · {groups.get(k)!.length} items · {lengths[i]} s
        </small>
      ))}
      <div class="wrap">
        <B
          disabled={!kept.length || pending}
          on={() =>
            act(async () => {
              message = (await request<{ path: string }>('export', { name: 'Selections-' + Date.now() }))
                .path
            })
          }
        >
          Export selections
        </B>
        <B
          disabled={!kept.length || pending}
          on={() =>
            act(async () => {
              for (const [folder, ids] of groups)
                await update('queue', { task: 'Copy', folder, ids: ids.join(',') })
              change('Queue')
            })
          }
        >
          Copy into folders
        </B>
        <B
          disabled={!native?.context.name || !kept.length || pending}
          on={() =>
            act(async () => {
              if (order.length > 32) throw Error('Use up to 32 categories')
              for (const k of order) message = await native!.service('bin', k)
              message = order.length + ' AE bins checked'
            })
          }
        >
          Prepare AE bins
        </B>
        <B
          disabled={!kept.length}
          on={() => {
            s.planCount = kept.length
            s.target = +target || 12
            s.sections = lengths
            params(style).gap = 0
            open(style)
          }}
        >
          Open recipe
        </B>
      </div>
      <small>Use the copied photos in Adobe, then refresh Project selection in Reels.</small>
    </Section>
  )
}
function Diagnostics({ data }: { data: Session }) {
  return (
    <Section title="Companion and tools" closed={s.tab !== 'Doctor'}>
      <small>
        {data.output || 'Defaults · Downloads/YouTube or Movies/MotionKit'} · {mb(data.free)} free
      </small>
      <div class="fields">
        {option(
          'Processing profile',
          ['Eco', 'Balanced', 'Performance'],
          data.ledger.profile,
          (v) =>
            void act(async () => {
              await update('profile', { name: v, cache: String(data.ledger.cache) })
              prefs.performance = v
            }),
        )}
        {option(
          'Thumbnail cache MB',
          ['16', '32', '96', '256', '512'],
          String(data.ledger.cache),
          (v) => void act(() => update('profile', { name: data.ledger.profile, cache: v })),
        )}
      </div>
      <small>
        One heavy job · {data.profile} ·{' '}
        {data.pressure ? 'Thermal or memory pressure' : 'No pressure signal'}
      </small>
      {data.tools.map((t) => (
        <div class="stack">
          <strong>
            {t.name} · {t.available ? 'Available' : 'Missing'}
          </strong>
          <small>
            {t.version} · {t.path} · {t.architecture} · {t.capabilities || t.error}
          </small>
        </div>
      ))}
      <div class="wrap">
        <B on={() => act(() => update('tools'))}>Rediscover</B>
        <B on={() => act(() => update('clear'))}>Clear thumbnails</B>
        <B
          on={() => {
            unpair()
            session = undefined
            auto.clear()
            downloads = []
            rights = false
            resetFiles()
            draw()
          }}
        >
          Disconnect
        </B>
      </div>
    </Section>
  )
}
function Findings({ data }: { data: Session }) {
  const found: string[] = [...findings]
  if (readOnly)
    found.push(
      'Warning · Invalid stored settings or preset references. Restore a validated backup before saving.',
    )
  if (data.free < 1024 ** 3) found.push('Warning · Destination below 1 GB free. Choose another volume.')
  for (const t of data.tools) if (!t.available) found.push('Error · ' + t.name + ' · ' + t.error)
  for (const j of data.ledger.jobs) {
    if (['Failed', 'Interrupted'].includes(j.state))
      found.push(
        'Error · ' + name(j.name) + ' · ' + j.detail + ' · Check the file before retrying in History.',
      )
    if (j.task === 'Analyse' && j.state === 'Completed') {
      const r = j.result
      if (
        r.group === 'Possible duplicate' ||
        r.vfr === 'possible' ||
        +r.width * +r.height > 24000000 ||
        r.hdr === 'yes'
      )
        found.push('Review · ' + name(j.name) + ' · ' + r.reason + ' · Compare sources before conversion.')
    }
  }
  return (
    <Section title={'Local findings · ' + found.length}>
      <small>
        Based on tool checks, job history and analysed files. Refresh files after reconnecting drives. No
        automatic fixes. Copies and conversions consume space.
      </small>
      {found.slice(-60).map((t) => (
        <small>{t}</small>
      ))}
      <B
        on={() =>
          act(async () => {
            const report = await request<{ findings: string[]; total: number }>('doctor')
            findings = report.findings
            await update()
            message = report.total + ' filesystem findings · up to 300 files, entries and recent jobs each'
          })
        }
      >
        Check files and outputs
      </B>
    </Section>
  )
}
function Form({ data, tab }: { data: Session; tab: string }) {
  const f = settings[tab],
    jobs = data.ledger.jobs,
    dl = tab === 'Download',
    proxy = tab === 'Proxies',
    analysis = tab === 'Analyse'
  const picked = files.filter(
    (a) =>
      selection.has(a.id) &&
      (analysis
        ? movie.test(a.path) || still.test(a.path)
        : proxy
          ? movie.test(a.path)
          : !still.test(a.path)),
  )
  const listing = jobs
    .filter((j) => j.task === 'Metadata' && j.options.url === videoUrl(f.url) && j.state === 'Completed')
    .at(-1)
  const choices = listing?.result.choices?.split('|') || []
  const missing = (
    dl
      ? ['yt-dlp', 'ffmpeg', 'ffprobe']
      : analysis && picked.every((a) => still.test(a.path))
        ? []
        : ['ffmpeg', 'ffprobe']
  ).filter((n) => !data.tools.some((t) => t.name === n && t.available))
  const reason =
    !dl && picked.length > 1 && f.name
      ? 'Leave the base name blank for batches'
      : missing.length
        ? 'Missing ' + missing.join(', ')
        : dl
          ? !rights
            ? 'Confirm usage rights'
            : !listing
              ? 'Inspect this URL first'
              : !choices.includes(f.format)
                ? 'Choose an available format'
                : ''
          : !picked.length
            ? 'Select media first'
            : ''
  const queue = async (task: string) => {
    const previous = new Set(jobs.map((j) => j.id))
    const values = dl
      ? { ...f, rights: 'yes', url: task === 'Metadata' ? f.url : listing?.source || f.url }
      : { ...f, ids: picked.map((a) => a.id).join(',') }
    await update('queue', { task, ...values })
    const added = session!.ledger.jobs.filter((j) => !previous.has(j.id))
    if (!analysis && !proxy && task !== 'Metadata') watchImport(added)
    if (task !== 'Metadata') change('Queue')
  }
  const working = jobs.find((j) => j.task === 'Metadata' && running(j))
  const presetsMap = presets()
  const probed = new Map(
    jobs.filter((j) => j.task === 'Analyse' && j.result.duration).map((j) => [j.source, j.result]),
  )
  const seconds = picked.reduce((n, a) => n + (+probed.get(a.id)?.duration! || 0), 0)
  const estimatedBytes =
    seconds * (f.format === 'ProRes Proxy' ? 5625000 * (+f.resolution / 1080) ** 2 : +f.bitrate * 125)
  return (
    <>
      {!dl && <Library tab={tab} jobs={jobs} />}
      <Section title={tab}>
        {dl ? (
          <div class="stack">
            {field(f, 'url', 'Single YouTube URL')}
            <B
              active={rights}
              on={() => {
                rights = !rights
                draw()
              }}
            >
              I have permission · non-music video only
            </B>
            <B disabled={!rights || !f.url || pending || !!working} on={() => act(() => queue('Metadata'))}>
              {working ? 'Inspecting…' : 'Inspect formats'}
            </B>
            {listing && (
              <>
                {listing.result.thumb && <Thumbnail id={listing.result.thumb} />}
                <strong>{listing.result.title}</strong>
                <small>
                  {listing.result.duration} s · MP4 · highest available compatible resolution first
                </small>
                {option('Available quality', ['', ...choices], f.format, (v) => {
                  f.format = v
                })}
                <B
                  on={() => {
                    f.format = choices[0]
                    draw()
                  }}
                >
                  Best available
                </B>
                <small>{listing.result[f.format]}</small>
                <B
                  disabled={!rights || !choices.includes(f.format) || downloads.length >= 20}
                  on={() => {
                    downloads.push({ ...f, url: listing.source, rights: 'yes' })
                    f.url = ''
                    f.name = ''
                    f.format = ''
                    rights = false
                    draw()
                  }}
                >
                  Add this selection to batch
                </B>
              </>
            )}
            {downloads.map((item, i) => (
              <div class="row">
                <small class="grow">
                  {item.url.slice(-11)} · {item.format}
                </small>
                <B
                  on={() => {
                    downloads.splice(i, 1)
                    draw()
                  }}
                >
                  Remove
                </B>
              </div>
            ))}
            {!!downloads.length && (
              <B
                primary
                disabled={pending}
                on={() =>
                  act(async () => {
                    while (downloads.length) {
                      const before = new Set(session!.ledger.jobs.map((j) => j.id))
                      await update('queue', { ...downloads[0], task: 'Download' })
                      watchImport(session!.ledger.jobs.filter((j) => !before.has(j.id)))
                      downloads.shift()
                    }
                    change('Queue')
                  })
                }
              >
                Download selected batch · {downloads.length}
              </B>
            )}
            {jobs
              .filter(
                (j) => j.task === 'Metadata' && j.state === 'Failed' && j.options.url === videoUrl(f.url),
              )
              .slice(-1)
              .map((j) => (
                <small class="warn">{j.detail}</small>
              ))}
          </div>
        ) : analysis ? (
          <>
            {field(f, 'samples', 'Video samples', ['2', '3', '4', '6', '8', '12'])}
            <small>
              Eco caps sampling at 3 frames. Balanced caps it at 6. Performance allows 12. Similarity and
              motion are estimates.
            </small>
          </>
        ) : (
          <>
            {!proxy && (
              <div class="wrap">
                {option('Saved conversions', ['', ...Object.keys(presetsMap)], '', (v) => {
                  if (v) Object.assign(f, presetsMap[v])
                })}
                <Text
                  label="Preset name"
                  value={savedName}
                  on={(v) => {
                    savedName = v
                    draw()
                  }}
                />
                <B
                  disabled={!savedName.trim()}
                  on={() =>
                    act(async () => {
                      localStorage.setItem(
                        'motionkit.convert.v1',
                        JSON.stringify({ ...presetsMap, [savedName]: f }),
                      )
                      message = 'Conversion preset saved'
                    })
                  }
                >
                  Save settings
                </B>
              </div>
            )}
            <div class="fields">
              {field(f, 'format', 'Format', proxy ? ['ProRes Proxy', 'MP4 H.264', 'MP4 HEVC'] : formats)}
              {!audio.includes(f.format) && !f.format.includes('Remux') && (
                <>
                  {option(
                    'Height (px)',
                    proxy
                      ? ['540', '720', '1080', 'Custom']
                      : ['0', '540', '720', '1080', '1440', '2160', 'Custom'],
                    customHeight ? 'Custom' : f.resolution,
                    (v) => {
                      customHeight = v === 'Custom'
                      if (!customHeight) f.resolution = v
                    },
                  )}
                  {customHeight && field(f, 'resolution', 'Custom height')}
                  {!proxy &&
                    field(f, 'fps', 'CFR · None keeps source', [
                      '',
                      '23.976',
                      '24',
                      '25',
                      '29.97',
                      '30',
                      '50',
                      '59.94',
                      '60',
                    ])}
                  {f.format.includes('H.') || f.format.includes('HEVC') ? (
                    <>
                      {field(f, 'bitrate', 'Video kb/s')}
                      {!proxy && field(f, 'quality', 'CPU CRF')}
                    </>
                  ) : null}
                </>
              )}
              {!proxy && !f.format.includes('Remux') && (
                <>
                  {field(f, 'rate', 'Audio Hz', ['44100', '48000', '96000'])}
                  {field(f, 'channels', 'Channels', ['1', '2'])}
                </>
              )}
            </div>
            <small>
              0 keeps source height. No upscaling. Transcoding may change colour. HDR requires remux. Audio
              settings require a source audio track.
            </small>
            {proxy && (
              <small>
                {picked.length && picked.every((a) => probed.has(a.id))
                  ? 'Estimated video size · ' + mb(estimatedBytes) + ' · nominal rate, excludes audio'
                  : 'Analyse selected clips for a storage estimate.'}
              </small>
            )}
            {proxy && (
              <small>
                540 lightweight · 720 balanced · 1080 detailed. Full duration, automatic existing-file
                check. Attach manually after verification.
              </small>
            )}
          </>
        )}
        {!analysis && (
          <>
            <div class="fields">
              {!proxy && !f.format.includes('Remux') && (
                <>
                  {field(f, 'from', 'Start seconds')}
                  {field(f, 'to', 'End · blank for full')}
                </>
              )}
              {field(f, 'name', 'Base name · optional')}
              {field(f, 'folder', 'Subfolder · optional')}
            </div>
            <small>
              Destination · {data.output || (dl ? '~/Downloads/YouTube' : '~/Movies/MotionKit')}
            </small>
            <div class="wrap">
              <B
                disabled={pending || jobs.some(running)}
                on={() =>
                  act(async () => {
                    await update('pick', { kind: 'output' })
                    resetFiles()
                    if (session?.input) await scan()
                  })
                }
              >
                Choose destination
              </B>
              {!proxy && (
                <B
                  disabled={!native?.context.name}
                  active={importAfter}
                  on={() => {
                    importAfter = !importAfter
                    draw()
                  }}
                >
                  Import after completion
                </B>
              )}
            </div>
            <small>
              Auto-import requires the same project and an open Media Dock. Use History for manual import.
            </small>
          </>
        )}
        <B
          primary
          disabled={!!reason || pending}
          on={() => act(() => queue(dl ? 'Download' : proxy ? 'Proxy' : tab))}
        >
          {dl ? 'Download video' : tab + ' · ' + picked.length}
        </B>
        {reason && <small>{reason}</small>}
      </Section>
      {analysis && <EventPlan />}
    </>
  )
}
export function Dock() {
  const doctor = s.tab === 'Doctor',
    token = useRef<HTMLInputElement>(null)
  const data = session,
    tab = s.media
  const active = data?.ledger.jobs.filter(running).length || 0
  useEffect(() => {
    if (!active) return
    const poll = () => {
      if (!document.hidden && !pending)
        void act(async () => {
          try {
            await refreshJobs()
          } catch (error) {
            if (String(error).includes('Companion unavailable') || String(error).includes('Pair again')) {
              unpair()
              session = undefined
              auto.clear()
            }
            throw error
          }
        })
    }
    const timer = setInterval(poll, 1500)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [active])
  useEffect(() => {
    if (session && !pending) void act(refreshJobs)
  }, [])
  return (
    <div class="dock">
      <div class="pad stack">
        <div class="row">
          <h1>{doctor ? 'Project Doctor' : 'Media dock'}</h1>
          <small>{data ? 'Paired · ' + active + ' active' : 'Disconnected'}</small>
        </div>
        {doctor && (
          <>
            <B
              disabled={!native?.context.name || native.busy}
              on={() =>
                act(async () => {
                  message = await native!.service('doctor')
                })
              }
            >
              Inspect AE project
            </B>
            <B
              disabled={!native?.context.comp || native.busy}
              on={() =>
                act(async () => {
                  message = await native!.service('marker')
                })
              }
            >
              Mark playhead
            </B>
          </>
        )}
        {!data && (
          <>
            <small>
              Start MotionKit Companion, then paste its temporary session key. Adobe editing works
              independently.
            </small>
            <input
              ref={token}
              aria-label="Session key"
              type="password"
              autoComplete="off"
              placeholder="Session key"
            />
            <B primary disabled={pending} on={() => act(() => pair(token.current!.value))}>
              Connect companion
            </B>
          </>
        )}
        {message && (
          <small role="status" class="warn">
            {message}
          </small>
        )}
        {data?.warning && <small class="warn">{data.warning}</small>}
        {data && !doctor && (
          <div class="mediaTabs">
            <Tabs items={sections} value={tab} on={change} />
          </div>
        )}
      </div>
      {data && (
        <>
          {doctor ? (
            <Findings data={data} />
          ) : settings[tab] ? (
            <Form data={data} tab={tab} />
          ) : (
            <Queue jobs={data.ledger.jobs} history={tab === 'History'} />
          )}
          <Diagnostics data={data} />
        </>
      )}
    </div>
  )
}
