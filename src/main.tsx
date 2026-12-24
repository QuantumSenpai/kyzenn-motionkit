import { Dock } from './dock.tsx'
import { Settings } from './settings.tsx'
import { Overlay, palette } from './workflow.tsx'
import { Doctor } from './doctor.tsx'
import { Thumb } from './thumb.tsx'
import { Library } from './library.tsx'
import { Media, schedule } from './media.tsx'
import { Typography } from './type.tsx'
import { Reels } from './reels.tsx'
import { Motion } from './motion.tsx'
import { render } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { availability, commands, named, plan } from './core.ts'
import {
  bind,
  native,
  refresh,
  execute,
  draw,
  go,
  group,
  host,
  intro,
  load,
  move,
  open,
  prefs,
  profiles,
  saveAs,
  state as s,
  stock,
  tabs,
  update,
  current,
} from './state.ts'
import { B, Icon, modal, Section, Select, Text } from './ui.tsx'
import { photo } from './mock.ts'
import './style.css'

function Home() {
  const groups = group(),
    ctx = host().context,
    frame = ctx.comp ?? ctx.sequence
  const presets = [...prefs.saved, ...stock]
  return (
    <div class="split">
      <div>
        <div class="pad stack">
          <div class="row">
            <h1>Workspace</h1>
            <Select
              label="Workspace profile"
              items={profiles}
              value={prefs.profile}
              on={(v) => {
                prefs.profile = v
                update()
              }}
            />
          </div>
          <div class="project row">
            <div class="poster">
              {!native && <img src={photo(4)} alt="" />}
              <Icon name="Reels" />
            </div>
            <div class="grow">
              <strong>{frame?.name || ctx.name || native?.state}</strong>
              <div class="sub">
                {frame
                  ? frame.width +
                    ' × ' +
                    frame.height +
                    ' · ' +
                    frame.fps.toFixed(2) +
                    ' fps · ' +
                    frame.duration.toFixed(2) +
                    ' s'
                  : 'Refresh after selecting a composition'}
              </div>
            </div>
            {!native && (
              <B
                i="Warning"
                cls="warn"
                t="Demo · 1 offline asset"
                on={() => {
                  s.doctor.category = 'Offline media'
                  s.doctor.severity = 'All'
                  go('Doctor')
                }}
              >
                1
              </B>
            )}
          </div>
        </div>
        {groups.map((g, j) => (
          <Section
            title={g.name}
            extra={
              <B
                i={s.edit ? 'Check' : 'Edit'}
                active={s.edit}
                t="Customize actions"
                on={() => {
                  s.edit = !s.edit
                  draw()
                }}
              />
            }
          >
            {s.edit ? (
              <>
                <Text
                  label="Group name"
                  value={g.name}
                  on={(v) => {
                    g.name = v
                    update()
                  }}
                />
                {g.items.map((n, i) => (
                  <div class="row">
                    <span class="grow">{n}</span>
                    <B
                      i="Up"
                      disabled={!i}
                      on={() => {
                        move(g.items, i, -1)
                        update()
                      }}
                    />
                    <B
                      i="Down"
                      disabled={i === g.items.length - 1}
                      on={() => {
                        move(g.items, i, 1)
                        update()
                      }}
                    />
                    <B
                      i="Close"
                      t={'Unpin ' + n}
                      on={() => {
                        g.items.splice(i, 1)
                        update()
                      }}
                    />
                  </div>
                ))}
                <Select
                  label="Pin command"
                  value="Pin command…"
                  items={[
                    'Pin command…',
                    ...commands.map((c) => c.name).filter((n) => !g.items.includes(n)),
                  ]}
                  on={(v) => {
                    if (named(v)) g.items.push(v)
                    update()
                  }}
                />
                {j > 0 && (
                  <B
                    on={() => {
                      groups.splice(j, 1)
                      update()
                    }}
                  >
                    Remove group
                  </B>
                )}
              </>
            ) : (
              <div class="quick">
                {g.items.map((n) => (
                  <B i={n} t={availability(named(n), host()) || n} on={() => open(n)}>
                    {n}
                  </B>
                ))}
                {!g.items.length && <small>Use Edit to pin tools</small>}
              </div>
            )}
          </Section>
        ))}
        {s.edit && (
          <div class="pad row">
            <B
              i="Add"
              on={() => {
                groups.push({ name: 'New group', items: [] })
                update()
              }}
            >
              Action group
            </B>
            <B on={() => go('Settings')}>Restore defaults…</B>
          </div>
        )}
        <Section
          title="Suggested"
          extra={
            <small>
              {native ? ctx.selection.keys + ' keys' : prefs.host === 'AE' ? '8 keyframes' : '4 clips'}
            </small>
          }
        >
          <button
            class="suggest"
            onClick={() => open(native || prefs.host === 'AE' ? 'Curve editor' : 'Editorial Photography')}
          >
            <Icon name={native || prefs.host === 'AE' ? 'Motion' : 'Reels'} />
            <span class="grow">
              {native || prefs.host === 'AE' ? 'Adjust selected easing' : 'Build a photo reel'}
            </span>
            <Icon name="Next" />
          </button>
        </Section>
      </div>
      <div>
        <Section
          title="Pinned presets"
          extra={
            <B t="Open library" on={() => go('Library')}>
              Library <Icon name="Next" />
            </B>
          }
        >
          <div class="tiles">
            {prefs.pins.map((n) => {
              const p = presets.find((x) => x.name === n)
              return (
                p && (
                  <button class="tile" title={n} onClick={() => load(p)}>
                    <Thumb name={commands.find((x) => x.id === p.actions[0].id)!.name} />
                    <span>{n}</span>
                  </button>
                )
              )
            })}
          </div>
          {!prefs.pins.length && <small>Pin presets in Library</small>}
        </Section>
        <Section title="Recent tools">
          {prefs.recent.length ? (
            prefs.recent.slice(0, 4).map((n) => (
              <B i={n} cls="wide" on={() => open(n)}>
                {n}
              </B>
            ))
          ) : (
            <small>Tools you open will appear here.</small>
          )}
        </Section>
        <Section
          title="Workflows"
          extra={
            <B
              i="Add"
              t="New workflow"
              on={() => {
                s.workflow = { ...intro, name: 'New workflow', actions: [] }
                modal('Workflow')
              }}
            />
          }
        >
          {[
            ...prefs.saved
              .filter((p) => p.actions.length > 1)
              .sort(
                (a, b) =>
                  (prefs.recentPresets.indexOf(a.name) + 1 || 99) -
                  (prefs.recentPresets.indexOf(b.name) + 1 || 99),
              ),
            intro,
          ]
            .slice(0, 5)
            .map((p) => (
              <B cls="wide" i="Workflow" on={() => load(p)}>
                {p.name}
              </B>
            ))}
        </Section>
      </div>
    </div>
  )
}
const pages: Record<string, () => preact.JSX.Element> = {
  Home,
  Motion,
  Reels,
  Typography,
  Media,
  Library,
  Doctor,
  Settings,
}
function App() {
  const [, set] = useState(0),
    main = useRef<HTMLElement>(null)
  bind(() => set((n) => n + 1))
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = s.scroll[s.tab] || 0
  }, [s.tab])
  const Page = pages[s.tab] || Home
  const job = s.jobs.find((j) => j.state === 'Running')
  const edit = ['Reels', 'Motion', 'Typography'].includes(s.tab)
  const name = !edit
    ? s.last
    : s.tab === 'Reels'
      ? s.reel
      : s.tab === 'Typography'
        ? s.type
        : s.studio === 'Figma'
          ? s.fig
          : s.motion
  const reason = !edit
    ? ''
    : availability(named(name), host()) ||
      (s.tab === 'Reels' && !s.assets.length ? 'Add media first' : '') ||
      plan([current(name)], host()).validation.errors[0]
  return (
    <div class={'app ' + (prefs.reduce ? 'reduce' : '')}>
      <header class="row">
        <div class="logo">
          <svg width="23" height="18" viewBox="0 0 28 20" fill="currentColor">
            <path d="M0 18L7 2H12L5 18ZM8 18L15 2H20L13 18ZM16 18L23 2H28L21 18Z" />
          </svg>
          MotionKit
        </div>
        {native ? (
          <B t="Refresh After Effects selection" disabled={native.busy} on={refresh}>
            AE · {native.busy ? '…' : 'Refresh'}
          </B>
        ) : (
          <span class="host" title="Simulated host · disconnected">
            {prefs.host} · Demo
          </span>
        )}
        <div class="grow" />
        <B i="Search" t="Commands · ⌘K" on={palette}>
          <kbd>⌘K</kbd>
        </B>
        {!native && (
          <B
            i="Queue"
            t="Background jobs"
            active={!!job}
            on={() => {
              s.media = 'Queue'
              go('Media')
            }}
          />
        )}
        <B i="Settings" t="Settings" on={() => go('Settings')} />
      </header>
      <nav>
        {tabs.map((t) => (
          <B t={t} cls={'nav' + t} active={s.tab === t} i={t} on={() => go(t)}>
            <span>{t}</span>
          </B>
        ))}
        <B cls="more" i="More" t="All sections" on={() => modal('Navigate')} />
      </nav>
      <main key={s.tab} ref={main}>
        {native && (
          <div class="pad stack" role="status">
            <small>
              {native.state} · AE {native.context.version} · {native.context.selection.layers} layers ·{' '}
              {native.context.selection.keys} keys
            </small>
            <small>
              {native.message || 'Refresh after changing selection. Visuals are illustrations.'}
            </small>
            {native.busy && (
              <B
                on={() => {
                  native!.cancel = true
                  draw()
                }}
              >
                {native.cancel ? 'Stopping after this step' : 'Stop after step'}
              </B>
            )}
          </div>
        )}
        {native && ['Media', 'Doctor'].includes(s.tab) ? <Dock /> : <Page />}
      </main>
      <footer>
        <div class="row">
          <span class="grow" role="status" title={s.message}>
            {s.message ||
              native?.state ||
              (job
                ? job.task + ' · ' + job.percent + '%'
                : prefs.host === 'AE'
                  ? '4 layers · 8 keys'
                  : '4 clips · V1')}
          </span>
          {edit ? (
            <>
              <B i="Save" t="Save preset" on={() => saveAs(name)} />
              <B
                primary
                t={reason || (native ? 'Apply in After Effects' : 'Simulate on selection')}
                disabled={!!reason}
                on={() => execute([current(name)])}
              >
                {native ? 'Apply' : 'Apply demo'}
              </B>
            </>
          ) : (
            <B i="Workflow" on={() => modal('Workflow')}>
              Workflow
            </B>
          )}
        </div>
        {edit && reason && reason !== native?.message && <small>{reason}</small>}
      </footer>
      {s.modal && <Overlay key={s.modal} />}
    </div>
  )
}
window.addEventListener('keydown', (e) => {
  if (e.altKey && !s.modal && e.code.startsWith('Digit')) {
    const name = Object.keys(prefs.keys).find((n) => prefs.keys[n] === e.code.slice(5))
    if (name) {
      e.preventDefault()
      open(name)
    }
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    palette()
  }
})
document.addEventListener('visibilitychange', schedule)
render(<App />, document.getElementById('app')!)

if (native) void refresh()
