import { beats, suggest } from './planner.ts'
import { useRef } from 'preact/hooks'
import type { Asset } from './mock.ts'
import type { Params } from './contracts.ts'
import { indexAt, clamp, ease, random, timeline } from './math.ts'
import { named, num, reels } from './core.ts'
import { native, refresh, assets, draw, move, open, params, state as s, update } from './state.ts'
import { B, Brand, Fields, NumberBox, Section, Select } from './ui.tsx'
import { Player } from './player.tsx'

let id = 200
export async function thumbnail(file: File) {
  const url = URL.createObjectURL(file),
    video = file.type.startsWith('video/')
  const el = document.createElement(video ? 'video' : 'img')
  try {
    await new Promise<void>((resolve, reject) => {
      const handle = setTimeout(() => reject(Error('Timed out')), 15000)
      el.onerror = () => {
        clearTimeout(handle)
        reject(Error('Cannot decode'))
      }
      el.addEventListener(
        video ? 'loadeddata' : 'load',
        () => {
          clearTimeout(handle)
          resolve()
        },
        { once: true },
      )
      if (el instanceof HTMLVideoElement) {
        el.muted = true
        el.preload = 'auto'
      }
      el.src = url
    })
    const [w, h] =
      el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight] : [el.naturalWidth, el.naturalHeight]
    if (!w || !h) throw Error('Missing frame')
    const canvas = document.createElement('canvas'),
      scale = Math.min(1, 640 / Math.max(w, h))
    canvas.width = w * scale
    canvas.height = h * scale
    canvas.getContext('2d')!.drawImage(el, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.76)
  } finally {
    URL.revokeObjectURL(url)
    el.removeAttribute('src')
  }
}
function Assets() {
  const ref = useRef<HTMLInputElement>(null),
    replace = useRef(-1)
  const selected = s.assets.filter((a) => s.chosen.includes(a.id)),
    first = selected[0]
  const batch = (change: Partial<Asset>) => {
    selected.forEach((a) => Object.assign(a, change))
    draw()
  }
  async function add(files: File[]) {
    let bad = 0
    s.busy = true
    draw()
    for (const f of files) {
      try {
        const src = await thumbnail(f)
        const item = { src, name: f.name, video: f.type.startsWith('video/'), missing: false }
        const old = s.assets.find((a) => a.id === replace.current)
        if (old) Object.assign(old, item)
        else s.assets.push({ ...assets[0], ...item, id: ++id })
      } catch {
        bad++
      }
    }
    s.busy = false
    update(files.length - bad + ' loaded' + (bad ? ' · ' + bad + ' unreadable' : ''))
  }
  function choose(old = -1) {
    replace.current = old
    ref.current!.multiple = old === -1
    ref.current!.click()
  }
  const page = 12,
    start = Math.max(0, Math.min(s.offset, Math.floor((s.assets.length - 1) / page) * page))
  return (
    <Section
      title={'Media · ' + s.assets.length}
      extra={
        native ? (
          <B on={refresh}>Refresh stills</B>
        ) : (
          <B i="Add" disabled={s.busy} t="Add photos or videos" on={() => choose()}>
            {s.busy ? 'Loading…' : 'Add'}
          </B>
        )
      }
    >
      <input
        ref={ref}
        hidden
        type="file"
        accept="image/*,video/*"
        onChange={(e) => {
          add(Array.from(e.currentTarget.files || []))
          e.currentTarget.value = ''
        }}
      />
      <div class="strip">
        {s.assets.slice(start, start + page).map((a, j) => (
          <button
            key={a.id}
            title={a.name}
            aria-pressed={s.chosen.includes(a.id)}
            onClick={() => {
              s.chosen = s.chosen.includes(a.id) ? s.chosen.filter((n) => n !== a.id) : [...s.chosen, a.id]
              draw()
            }}
          >
            <img src={a.src} alt={a.name} />
            <span>{a.missing ? 'Offline' : (a.video ? '▶ ' : '') + (start + j + 1)}</span>
          </button>
        ))}
      </div>
      {!s.assets.length && <small>Add images or video thumbnails to preview</small>}
      <div class="wrap">
        <B
          on={() => {
            s.chosen = s.assets.map((a) => a.id)
            draw()
          }}
        >
          All
        </B>
        <B
          on={() => {
            s.chosen = []
            draw()
          }}
        >
          None
        </B>
        {!native && (
          <B
            t="Load synthetic event"
            on={() => {
              if (
                s.assets.some((a) => a.id > 160) &&
                !confirm('Replace the thumbnail list with demo assets? Original files are unchanged.')
              )
                return
              s.assets = assets.map((a) => ({ ...a }))
              s.chosen = [0]
              s.offset = 0
              draw()
            }}
          >
            Demo 160
          </B>
        )}
        {s.assets.length > 12 && (
          <>
            <B
              disabled={!start}
              t="Previous page"
              on={() => {
                s.offset = start - page
                draw()
              }}
            >
              ‹
            </B>
            {start + 1}–{Math.min(start + page, s.assets.length)}
            <B
              t="Next page"
              disabled={start + page >= s.assets.length}
              on={() => {
                s.offset = start + page
                draw()
              }}
            >
              ›
            </B>
          </>
        )}
      </div>
      {first && (
        <>
          <div class="sub">
            {selected.length === 1 ? first.name : selected.length + ' selected · editing together'}
          </div>
          <div class="wrap">
            {selected.length === 1 && (
              <>
                <B
                  t="Move earlier"
                  disabled={first === s.assets[0]}
                  on={() => move(s.assets, s.assets.indexOf(first), -1)}
                >
                  Earlier
                </B>
                <B
                  disabled={first === s.assets.at(-1)}
                  on={() => move(s.assets, s.assets.indexOf(first), 1)}
                >
                  Later
                </B>
                {!native && (
                  <B disabled={s.busy} on={() => choose(first.id)}>
                    Replace
                  </B>
                )}
              </>
            )}
            <B
              disabled={s.busy}
              on={() => {
                s.assets = s.assets.filter((a) => !selected.includes(a))
                s.chosen = []
                draw()
              }}
            >
              Remove
            </B>
          </div>
          <div class="fields">
            {(['duration', 'x', 'y'] as const).map((k) => (
              <NumberBox
                f={
                  k === 'duration'
                    ? num('Length', 2, 0.1, 120, 0.1, 's')
                    : num('Focus ' + k, 50, 0, 100, 1, '%')
                }
                value={first[k]}
                on={(v) => batch({ [k]: v })}
              />
            ))}
            <Select
              label="Crop"
              items={['Cover', 'Contain']}
              value={first.crop}
              on={(crop) => batch({ crop })}
            />
          </div>
        </>
      )}
    </Section>
  )
}
export function ReelScene({
  time,
  p,
  name,
  list = s.assets,
  before = false,
}: {
  time: number
  p: Params
  name: string
  list?: Asset[]
  before?: boolean
}) {
  if (!list.length) return null
  const { starts } = timeline(
    list.map((a) => a.duration),
    +p.gap,
  )
  const i = indexAt(starts, time)
  const asset = list[i],
    elapsed = time - starts[i]
  if (elapsed > asset.duration) return <div class="abs" style={{ background: String(p.bg) }} />
  if (before)
    return <img class="abs" style={{ objectFit: 'contain' }} src={asset.src} alt="Original framing" />
  const style = reels.indexOf(name)
  const amount = ease(clamp(elapsed / asset.duration), String(p.ease)),
    z = +p.move / 100
  const alpha = p.transition ? clamp(elapsed / Math.min(asset.duration, +p.transition)) : 1
  const grid = [1, 1, 9, 4, 3, 1, 3, 9, 1, 1, 1, 1, 3, 2, 6, 12][style]
  const dx = p.direction === 'Right' ? 1 : p.direction === 'Left' ? -1 : 0,
    dy = p.direction === 'Down' ? 1 : p.direction === 'Up' ? -1 : 0
  const offset = z * (amount - 0.5) * 16
  const caption = String(p.caption)
  return (
    <div
      class="abs"
      style={{
        background: String(p.bg),
        fontFamily: p.font === 'System' ? 'inherit' : String(p.font),
        color: String(p.color),
      }}
    >
      {i > 0 && alpha < 1 && <img class="abs" src={list[i - 1].src} alt="" />}
      {Array.from({ length: grid }, (_, j) => {
        const item = list[(i + j) % list.length],
          v = ((random(+p.seed, i * 19 + j) - 0.5) * +p.variation) / 100
        let x = 50,
          y = 50,
          w = 100,
          h = 100,
          r = 0,
          b = 0,
          zoom = 1 + amount * z,
          fx = '',
          clip = '',
          pad = +p.spacing / 2
        switch (style) {
          case 0:
            w = 88
            h = 78
            y = 47
            r = v * 2
            break
          case 1:
            w = 76
            h = 58
            b = 2
            x += amount * 8 - 4
            r = -6 + 6 * amount
            break
          case 2:
          case 3:
          case 7:
          case 14:
          case 15: {
            const cols = style === 3 || style === 14 ? 2 : 3,
              rows = grid / cols
            w = 100 / cols
            h = 100 / rows
            x = ((j % cols) + 0.5) * w
            y = (Math.floor(j / cols) + 0.5) * h
            if (style === 2) {
              w *= 1.4
              h *= 1.4
              x = 50 + (x - 50) * 1.4 + offset * 4
              y = 50 + (y - 50) * 1.4
              zoom += 0.4 * amount
            }
            if (style === 7) fx = 'grayscale(1)'
            if (style === 14) y += Math.sin(amount * 6 + j) * 7
            if (style === 15) {
              r = v * 24
              y += v * 6
              b = 2
            }
            break
          }
          case 4:
            w = 60
            h = 42
            x = 35 + (j % 2) * 30
            y = 20 + 30 * j
            r = v * 42 + (j % 2 ? 9 : -9)
            b = 4
            break
          case 5:
            w = 82
            h = 65
            y = 43
            r = v * 28
            b = 8
            break
          case 6:
            w = 90
            h = 38
            y = 50 + (j - 1) * 38 - amount * 18
            b = 3
            break
          case 8:
            fx = 'grayscale(1) contrast(1.4)'
            clip = 'inset(0 ' + (100 - alpha * 100) + '% 0 0)'
            h = 64
            break
          case 9:
            fx = 'saturate(.55)'
            w = 94
            h = 62
            zoom = 1 + amount * z * 0.35
            break
          case 10:
            h = 80
            y = 40
            w = 94
            break
          case 11:
            zoom = 1 + (1 - amount) * (0.5 + z)
            break
          case 12:
            w = 74
            h = 72
            r = 14 - j * 7 + v * 20
            x += j * 4 - 4
            y += j * 3
            break
          case 13:
            w = j ? 48 : 52
            h = j ? 66 : 90
            y = j ? 60 : 48
            x = j ? 76 : 26
            break
        }
        return (
          <div
            key={item.id + '-' + j}
            class="shot"
            style={{
              left: x + '%',
              top: y + '%',
              width: w + '%',
              height: h + '%',
              padding: pad + 'px',
              opacity: alpha,
              transform: 'translate(-50%,-50%) rotate(' + r + 'deg)',
              clipPath: clip,
            }}
          >
            <div
              style={{
                overflow: 'hidden',
                height: '100%',
                border: b + 'px solid ' + (style === 1 ? p.color : '#eee'),
                borderBottomWidth: (style === 5 ? 22 : b) + 'px',
                borderRadius: p.radius + 'px',
              }}
            >
              {item.missing ? (
                'Offline'
              ) : (
                <img
                  alt=""
                  src={item.src}
                  loading="lazy"
                  style={{
                    objectFit: item.crop === 'Cover' ? 'cover' : 'contain',
                    objectPosition: item.x + '% ' + item.y + '%',
                    filter: fx,
                    transform:
                      'scale(' +
                      (zoom + v * 0.1) +
                      ') translate(' +
                      dx * offset +
                      '%,' +
                      dy * offset +
                      '%)',
                  }}
                />
              )}
            </div>
          </div>
        )
      })}
      {style === 1 && (
        <div class="pointer" style={{ left: 30 + 45 * amount + '%' }}>
          ↖ {caption}
        </div>
      )}
      {[0, 5, 8, 9, 10, 13].includes(style) && (
        <strong
          class="caption"
          style={{ fontSize: style === 10 ? '9cqw' : '5cqw', top: style === 8 ? '4%' : 'auto' }}
        >
          {caption}
        </strong>
      )}
    </div>
  )
}
export function Reels() {
  const name = s.reel,
    p = params(name),
    { end } = timeline(
      s.assets.map((a) => a.duration),
      +p.gap,
    )
  return (
    <div class="split">
      <div class="pad stack">
        <div class="row">
          <h1>Reel studio</h1>
          <B
            active={s.before}
            on={() => {
              s.before = !s.before
              draw()
            }}
          >
            {s.before ? 'Show result' : 'Before / after'}
          </B>
        </div>
        <Select label="Reel style" items={reels} value={name} on={open} />
        {end > 0 ? (
          <Player
            format
            identity={name}
            initial={Math.min(0.5 / end, 0.45)}
            duration={end}
            scene={(t) => <ReelScene time={t} name={name} p={p} before={s.before} />}
          />
        ) : native ? (
          <div class="shot">
            <img class="mini" src="./photos/0.jpg" alt="Illustration" /> Select stills in the Project panel,
            then refresh.
          </div>
        ) : (
          <p>Add media to start your reel.</p>
        )}
      </div>
      <div>
        {native && (
          <>
            <Select
              label="Output quality"
              items={['Lite', 'Balanced', 'Detailed']}
              value={s.outputQuality}
              on={(v) => {
                s.outputQuality = v
                draw()
              }}
            />
            <small>
              Illustrative photos · output uses selected footage by ID. 1 composition · up to{' '}
              {1 +
                s.assets.length *
                  (s.outputQuality === 'Lite' ? 1 : s.outputQuality === 'Balanced' ? 3 : 4)}{' '}
              layers · heavy · limit 96 layers
            </small>
          </>
        )}
        <Assets />
        <Section title="Configure" extra={<Brand p={p} />}>
          <Fields fields={named(name).fields} p={p} />
        </Section>
        <Planner p={p} />
        <Section title="Review" closed>
          <p>
            {s.assets.length} assets · {s.ratio} · {end.toFixed(2)} s
          </p>
          {s.assets.some((a) => a.missing) && <p class="warn">Missing media in demo selection</p>}
          {!native && <small>Apply demo reviews local settings only.</small>}
        </Section>
      </div>
    </div>
  )
}
function Planner({ p }: { p: Params }) {
  const seed = +p.seed
  const lengths = s.sections.length ? s.sections : suggest(s.planCount, s.target, reels.indexOf(s.reel))
  const total = lengths.reduce((a, b) => a + b)
  const selection = s.assets.filter((a) => s.chosen.includes(a.id))
  return (
    <>
      <Section title="Smart planner" closed>
        <div class="fields">
          <NumberBox
            f={num('Media', 6, 1, 999)}
            value={s.planCount}
            on={(v) => {
              s.planCount = v
              s.sections = []
              draw()
            }}
          />
          <NumberBox
            f={num('Target', 12, 3, 600, 0.1, 's')}
            value={s.target}
            on={(v) => {
              s.target = v
              s.sections = []
              draw()
            }}
          />
        </div>
        <small>
          {s.reel} · {total.toFixed(2)} s · {(total / s.planCount).toFixed(2)} s per asset
        </small>
        <div class="plan">
          {lengths.map((n, i) => (
            <span title={beats[i] + ' · ' + n + ' s'} style={{ flex: n, opacity: 1 - i * 0.085 }}>
              {i + 1}
            </span>
          ))}
        </div>
        {beats.map((b, i) => (
          <div class="row">
            <span class="grow">
              {i + 1} · {b}
            </span>
            <NumberBox
              f={num('Time', lengths[i], 0.01, 600, 0.01, 's')}
              value={lengths[i]}
              on={(v) => {
                s.sections = [...lengths]
                s.sections[i] = v
                draw()
              }}
            />
          </div>
        ))}
        <div class="wrap">
          <B
            on={() => {
              s.sections = []
              draw()
            }}
          >
            Regenerate
          </B>
          <B
            disabled={!s.assets.length}
            on={() => {
              let prev = 0
              const list = s.assets.slice(0, s.planCount)
              for (let i = 0; i < 7; i++) {
                const end = Math.round((list.length * (i + 1)) / 7)
                for (const a of list.slice(prev, end))
                  a.duration = clamp(lengths[i] / (end - prev), 0.1, 120)
                prev = end
              }
              const factor = total / list.reduce((n, a) => n + a.duration, 0)
              for (const a of list) a.duration = +clamp(a.duration * factor, 0.1, 120).toFixed(3)
              p.gap = 0
              update('Timing mapped to ' + list.length + ' assets')
            }}
          >
            Map timing
          </B>
        </div>
      </Section>
      <Section title="Photo sequence" closed>
        <small>
          {selection.length || s.assets.length} assets · seed {seed}
        </small>
        <div class="wrap">
          <B
            on={() => {
              const order = (selection.length ? selection : s.assets)
                .slice()
                .sort((a, b) => random(seed, a.id) - random(seed, b.id))
              s.assets = s.assets.map((a) =>
                selection.length && !selection.includes(a) ? a : order.shift()!,
              )
              draw()
            }}
          >
            Shuffle
          </B>
          <B
            on={() =>
              open(reels[Math.floor(random(seed, selection.length || s.assets.length) * reels.length)])
            }
          >
            Suggest layout
          </B>
        </div>
        <small>Variations · select to use</small>
        <div class="variations">
          {[1, 2, 3].map((i) => {
            const v = (seed + i) % 100000
            return (
              <button
                title={'Use seed ' + v}
                onClick={() => {
                  p.seed = v
                  draw()
                }}
              >
                <ReelScene name={s.reel} p={{ ...p, seed: v }} time={0.6} />
                <span>{v}</span>
              </button>
            )
          })}
        </div>
      </Section>
    </>
  )
}
