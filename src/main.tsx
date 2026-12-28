import { candidate } from './ae-version.ts'
import { render } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { BrowseView, EditView, QuickToolsBar } from './browse.tsx'
import { CurveEditor, Motion } from './motion.tsx'
import { Color, Settings, theme } from './settings.tsx'
import { Dock } from './dock.tsx'
import { Effects } from './effects.tsx'
import { Overlay, palette } from './workflow.tsx'
import { Doctor } from './doctor.tsx'
import { Library } from './library.tsx'
import { Media, schedule } from './media.tsx'
import { Typography } from './type.tsx'
import { Reels } from './reels.tsx'
import { Studio } from './studio-panel.tsx'
import { availability, commands, named, plan } from './core.ts'
import {
  group, move, profiles, update,
  bind,
  current,
  draw,
  execute,
  go,
  host,
  native,
  open,
  ownerCandidate,
  prefs,
  refresh,
  saveAs,
  state as s,
  syncContext,
} from './state.ts'
import { B, modal, Section, Select, Text } from './ui.tsx'
import './style.css'

function Workspace() {
  const groups = group()
  return (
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
    </div>
  )
}

const secondaryPages: Record<string, () => preact.JSX.Element> = {
  Workspace,
  Color,
  Effects,
  Studio,
  Motion,
  Reels,
  Typography,
  Media,
  Library,
  Doctor,
  Settings,
}

function GraphView({ status }: { status: string }) {
  const selection = host().context.selection
  const rehearsal = !ownerCandidate && s.side !== 'Both'
  const reason =
    (rehearsal ? 'Plan only · use Both to apply' : '') ||
    (native
      ? native.writing
        ? 'Wait for After Effects'
        : !native.context.token
          ? native.message || native.state
          : ''
      : availability(named('Curve editor'), host())) ||
    (!native && plan([current('Curve editor')], host()).validation.errors[0])

  return (
    <div class="mk-graph-shell">
      <div class="mk-scroll-pane">
        <div class="wrap">
        <label class="mk-pin"><input type="checkbox" checked={prefs.pinGraph} onChange={() => {
          prefs.pinGraph = !prefs.pinGraph
          update()
        }} /> Pin in Browse &amp; Edit</label>
        <label class="mk-pin"><input type="checkbox" checked={prefs.graphOnly} onChange={() => {
          prefs.graphOnly = !prefs.graphOnly
          if (prefs.graphOnly) s.toolsOpen = false
          update()
        }} /> Graph only on startup</label>
        </div>
        <CurveEditor />
      </div>
      <footer class="mk-bottom-bar">
        <span class="mk-status-line" role="status">
          {status || (native ? `${selection.keys} keys · ${selection.layers} layers` : 'Interactive Cubic Bézier · demo')}
        </span>
        <div class="mk-bar-controls">
          <B disabled={rehearsal} on={() => saveAs('Curve editor')}>
            Save Curve
          </B>
          <B
            primary
            disabled={!!reason}
            t={reason || (native ? 'Apply curve to selected keyframes' : 'Simulate curve')}
            on={() => {
              void execute([current('Curve editor')])
            }}
          >
            {native ? 'Apply Curve' : 'Apply'}
          </B>
        </div>
      </footer>
    </div>
  )
}

function App() {
  const [, set] = useState(0)
  const status = s.message || native?.message || ''
  const [diagOpen, setDiagOpen] = useState(false)
  useLayoutEffect(() => {
    if ((native?.state === 'Error' || native?.state === 'Unsupported version') && !native.context.token) setDiagOpen(true)
  }, [native?.state])
  const mainRef = useRef<HTMLElement>(null)

  bind(() => set((n) => n + 1))

  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = s.scroll[s.tab] || 0
  }, [s.tab])

  const notify = (msg: string) => {
    s.message = msg
    draw()
  }

  const activePrimary =
    s.tab === 'Browse' || s.tab === 'Edit' || s.tab === 'Graph'
      ? s.tab
      : s.tab === 'Motion' && s.motion === 'Curve editor'
        ? 'Graph'
        : ''

  const Page = secondaryPages[s.tab] || Settings
  const editSecondary = ['Reels', 'Motion', 'Typography'].includes(s.tab)
  const activeCmdName = !editSecondary
    ? s.last
    : s.tab === 'Reels'
      ? s.reel
      : s.tab === 'Typography'
        ? s.type
        : s.studio === 'Figma'
          ? s.fig
          : s.motion
  const specialTrim = s.tab === 'Motion' && activeCmdName === 'Precompose' && s.trim !== 'Legacy'
  const secondaryReason = !editSecondary
    ? ''
    : (s.tab === 'Motion' && !ownerCandidate && (specialTrim || (activeCmdName === 'Curve editor' && s.side !== 'Both')) ? 'Plan only' : '') ||
      (native
        ? native.writing
          ? 'Wait for After Effects'
          : !native.context.token
            ? native.message || native.state
            : ''
        : availability(named(activeCmdName), host())) ||
      (s.tab === 'Reels' && !s.assets.length ? 'Add media first' : '') ||
      plan([current(activeCmdName)], host()).validation.errors[0]

  const connLabel = native
    ? native.state === 'Connected' && native.context.token
      ? `${native.context.selection.layers}L · ${native.context.selection.keys}K`
      : native.state
    : ''

  const connHealthy = native?.state === 'Connected'

  return (
    <div
      style={theme()}
      class={
        'mk-app' + (prefs.pinGraph && (s.tab === 'Browse' || s.tab === 'Edit') ? ' has-pin' : '') + (prefs.graphOnly && s.tab === 'Graph' ? ' mk-graph-only' : '') +
        (native ? ' is-native' : '') +
        (prefs.compact ? ' compact' : '') +
        (prefs.reduce || prefs.performance === 'Eco' ? ' reduce' : '')
      }
    >
      {!prefs.reduce && <div class="mk-intro" aria-hidden="true">
        <svg viewBox="0 0 28 20" fill="currentColor">
          <path d="M0 18L7 2H12L5 18Z"/><path d="M8 18L15 2H20L13 18Z"/><path d="M16 18L23 2H28L21 18Z"/>
        </svg>
        <strong>MotionKit</strong>
      </div>}
      {/* Row 1: Compact Adobe-style panel header */}
      <header class="mk-header">
        <div class="mk-header-left">
          {s.tab === 'Browse' && (
            <button
              type="button"
              class="mk-icon-btn mk-drawer-toggle"
              aria-label="Toggle preset folders"
              aria-expanded={s.sidebarOpen}
              title="Folders"
              onClick={() => {
                s.sidebarOpen = !s.sidebarOpen
                draw()
              }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <path d="M2.5 4H13.5M2.5 8H13.5M2.5 12H13.5" />
              </svg>
            </button>
          )}
          <div class="mk-brand">
            {!prefs.reduce && prefs.performance !== 'Eco' && !matchMedia('(prefers-reduced-motion: reduce)').matches ?
              <img width="24" height="18" alt="" src="./spark.gif" /> :
            <svg width="15" height="12" viewBox="0 0 28 20" fill="currentColor" aria-hidden="true">
              <path d="M0 18L7 2H12L5 18ZM8 18L15 2H20L13 18ZM16 18L23 2H28L21 18Z" />
            </svg>}
            <h1 class="mk-title">MotionKit</h1>
          </div>
        </div>

        <div class="mk-header-right">
          {native && (
            <div class="mk-conn-wrap">
              <button
                type="button"
                class={'mk-conn-pill' + (connHealthy ? ' is-ok' : ' is-warn')}
                aria-expanded={diagOpen}
                title="Connection diagnostics"
                onClick={() => setDiagOpen(!diagOpen)}
              >
                <span class="mk-conn-dot" aria-hidden="true" />
                <span role="status">
                  {native.state}
                  {native.context.token ? (connHealthy ? ' · ' + connLabel : '') : ' · Selection unknown'}
                </span>
              </button>
              <button
                type="button"
                class="mk-refresh-btn"
                title="Manual recovery refresh for After Effects connection"
                aria-label="Refresh"
                aria-disabled={native.busy}
                onClick={() => void refresh()}
              >
                <svg class="mk-refresh-ic" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M13.5 8A5.5 5.5 0 1 1 11.8 4M13.5 2.5V5.5H10.5" />
                </svg>
                <span class="mk-refresh-lbl">Refresh</span>
              </button>
              {native.state === 'Processing' && (
                <button
                  type="button"
                  class="mk-refresh-btn"
                  onClick={() => {
                    native!.cancel = true
                    draw()
                  }}
                >
                  Stop
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            class="mk-hdr-btn"
            title="Search all commands (⌘K)"
            aria-label="Search"
            onClick={palette}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <circle cx="7" cy="7" r="4.6" />
              <path d="M10.6 10.6L14 14" stroke-linecap="round" />
            </svg>
            <span class="mk-hdr-label">Search</span>
          </button>

          <button
            type="button"
            class={'mk-icon-btn' + (s.tab === 'Settings' ? ' is-active' : '')}
            title="Settings"
            aria-label="Settings"
            aria-pressed={s.tab === 'Settings'}
            onClick={() => go(s.tab === 'Settings' ? 'Browse' : 'Settings')}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="8" cy="8" r="2.2" />
              <path d="M8 1.8V3.2M8 12.8V14.2M1.8 8H3.2M12.8 8H14.2M3.6 3.6L4.6 4.6M11.4 11.4L12.4 12.4M12.4 3.6L11.4 4.6M4.6 11.4L3.6 12.4" />
            </svg>
          </button>
        </div>
      </header>

      {/* Expandable startup / bridge diagnostics drawer for native CEP */}
      {native && diagOpen && (
        <div class="mk-diag-bar">
          <small>
            {ownerCandidate ? 'Owner candidate' : 'Standard'} · {candidate}<br />
            CEP {JSON.stringify(native.environment.raw)} → {native.environment.normalized || 'unavailable'}<br />
            JSX {JSON.stringify(native.runtime.raw)} → {native.runtime.normalized || 'unavailable'} · Build {native.build || 'unknown'}<br />
            {native.message || (native.context.name ? native.context.name + ' · Read-only selection inspection' : 'Read-only selection inspection')}
          </small>
        </div>
      )}

      {/* Row 2: Primary Tabs (Browse | Edit | Graph) + Immediate Quick Tools */}
      <div class="mk-tabbar" role="navigation" aria-label="Primary navigation">
        <div class="mk-tabs" role="tablist">
          {(['Browse', 'Edit', 'Graph'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activePrimary === tab}
              class={'mk-tab' + (activePrimary === tab ? ' is-active' : '')}
              onClick={() => {
                s.replaceMode = false
                if (tab === 'Graph') {
                  s.motion = 'Curve editor'
                  s.studio = 'Motion'
                }
                go(tab)
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        <div class="mk-tools-inline">
          <QuickToolsBar onMessage={notify} />
        </div>

        <button
          type="button"
          class={'mk-tools-toggle' + (s.toolsOpen ? ' is-active' : '')}
          aria-expanded={s.toolsOpen}
          aria-label="Quick Tools"
          onClick={() => {
            s.toolsOpen = !s.toolsOpen
            draw()
          }}
        >
          <span>Quick Tools</span>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d={s.toolsOpen ? 'M2.5 7.5L6 4L9.5 7.5' : 'M2.5 4.5L6 8L9.5 4.5'} />
          </svg>
        </button>
      </div>

      {/* Collapsible Quick Tools strip for narrow/medium docks */}
      {s.toolsOpen && (
        <div class="mk-tools-drawer">
          <QuickToolsBar compact onMessage={notify} />
        </div>
      )}

      {prefs.pinGraph && (s.tab === 'Browse' || s.tab === 'Edit') && (
        <div class="mk-pinned-graph">
          <CurveEditor compact />
          <div class="stack">
            <B on={() => go('Graph')}>Graph</B>
            <B primary disabled={!!native?.writing || (!ownerCandidate && s.side !== 'Both')}
              on={() => void execute([current('Curve editor')])}>{native ? 'Apply Curve' : 'Apply'}</B>
          </div>
        </div>
      )}
      {/* Main Content Workspace */}
      <main class="mk-main" ref={mainRef}>
        {s.tab === 'Browse' ? (
          <BrowseView onMessage={notify} status={status} />
        ) : s.tab === 'Edit' ? (
          <EditView onMessage={notify} status={status} />
        ) : s.tab === 'Graph' ? (
          <GraphView status={status} />
        ) : s.tab === 'Welcome' ? (
          <div class="mk-scroll-pane pad stack">
            <h1>MotionKit</h1>
            <p>Hover to preview, click to apply, or right-click to edit. Selection syncs automatically with After Effects.</p>
            <B primary on={() => { prefs.welcome = false; go('Browse'); update() }}>Get Started</B>
          </div>
        ) : s.tab === 'Settings' ? (
          <div class="mk-scroll-pane">
            <Settings />
            <div class="mk-settings-studios">
              <div class="mk-inspector-title">Additional Workspaces &amp; Studios</div>
              <div class="mk-action-row">
                {(['Workspace', 'Motion', 'Design', 'Effects', 'Color', 'Reels', 'Typography', 'Media', 'Doctor', 'Library'] as const).map((name) => (
                  <B key={name} on={() => go(name)}>
                    {name}
                  </B>
                ))}
                <B on={() => modal('Workflow')}>Workflows</B>
              </div>
            </div>
          </div>
        ) : (
          <div class="mk-secondary-shell">
            <div class="mk-secondary-bar">
              <button type="button" class="mk-back-btn" onClick={() => go('Browse')}>
                ← Browse
              </button>
              <strong class="grow">{s.tab}</strong>
              {editSecondary && <B i="Save" t="Save preset" on={() => saveAs(activeCmdName)} />}
              {editSecondary && (
                <B
                  primary
                  disabled={!!secondaryReason}
                  on={() => {
                    if (specialTrim && native && ownerCandidate) {
                      void (async () => {
                        if (!(await syncContext(true))) return draw()
                        try {
                          await native.service(
                            s.trim === 'Grouped trim' ? 'trimGroup' : s.trim === 'Individual trim' ? 'trimEach' : 'unpack',
                            '',
                            true,
                          )
                        } catch {
                          draw()
                        }
                      })()
                      return
                    }
                    void execute([current(activeCmdName)])
                  }}
                >
                  {native ? 'Apply' : 'Apply demo'}
                </B>
              )}
            </div>
            <div class="mk-scroll-pane">
              {(s.message || native?.message) && <div class="pad" role="status">{s.message || native?.message}</div>}
              {native && ['Media', 'Doctor'].includes(s.tab) ? <Dock /> : <Page />}
            </div>
          </div>
        )}
      </main>

      {s.modal && <Overlay key={s.modal} />}
    </div>
  )
}

window.addEventListener('keydown', (e) => {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    e.repeat ||
    s.modal ||
    (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable],dialog'))
  )
    return
  if (e.key === 'Escape' && (s.sidebarOpen || s.toolsOpen)) {
    s.sidebarOpen = false
    s.toolsOpen = false
    draw()
    return
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code.startsWith('Digit')) {
    const name = Object.keys(prefs.keys).find((n) => prefs.keys[n] === e.code.slice(5))
    if (name) {
      e.preventDefault()
      open(name)
    }
  }
  if (!e.shiftKey && !e.altKey && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    palette()
  }
})

document.addEventListener('visibilitychange', schedule)
render(<App />, document.getElementById('app')!)

if (native) {
  document.documentElement.addEventListener('mouseenter', () => {
    if (!document.hidden) void syncContext(false)
  })
  window.addEventListener('focus', () => {
    void syncContext(false)
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      document.querySelector('.mk-intro')?.getAnimations({subtree:true}).forEach(animation => {
        animation.currentTime = 0
        animation.play()
      })
      void syncContext(false)
    }
  })
  void refresh()
}
