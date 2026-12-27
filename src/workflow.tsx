import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { availability, byId, commands, fuzzy, plan, recipe, speaker } from './core.ts'
import type { Action } from './contracts.ts'
import {
  current,
  draw,
  go,
  group,
  host,
  move,
  open,
  params,
  prefs,
  saveAs,
  state as s,
  native,
  execute,
  tabs,
  toggle,
  update,
} from './state.ts'
import { B, Fields, modal, Section, Select, Text } from './ui.tsx'
import { ReelScene, thumbnail } from './reels.tsx'
import { FigmaScene } from './figma.tsx'
import { TypeScene, cues } from './type.tsx'
import { Player } from './player.tsx'
import {effectLabels,showEffect} from './effects.tsx'
import { capability } from './capabilities.ts'
import { photo } from './mock.ts'
import { clamp, ease, timeline } from './math.ts'
function Commands() {
  const pinned = group().flatMap((g) => g.items)
  const list = commands.filter(
    (c) => (s.filter === 'All' || s.filter === c.category) && fuzzy(c.name + ' ' + c.category+(c.name==='Precompose'?' nest unpack expand':c.name==='Subtitle Styling'?' subtitles':''), s.search),
  )
  function rank(name: string) {
    return name.toLowerCase().startsWith(s.search.toLowerCase())
      ? prefs.recent.includes(name)
        ? prefs.recent.indexOf(name)
        : pinned.includes(name)
          ? 11
          : 12
      : 13
  }
  list.sort((a, b) => rank(a.name) - rank(b.name))
  const c = list[s.cursor],
    query = useRef<HTMLInputElement>(null)
  const reason = c && availability(c, host())
  return (
    <>
      <div class="row">
        <input
          ref={query}
          aria-label="Find command"
          placeholder="Find a command…"
          value={s.search}
          onInput={(e) => {
            s.search = e.currentTarget.value
            s.cursor = 0
            draw()
          }}
          onKeyDown={(e) => {
            if(e.isComposing)return
            if (e.key === 'Enter' && c) {
              e.preventDefault()
              open(c.name)
              return
            }
            if (list.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault()
              s.cursor = (s.cursor + list.length + (e.key === 'ArrowUp' ? -1 : 1)) % list.length
              draw()
              requestAnimationFrame(() =>
                document.querySelector('.command.active')?.scrollIntoView({ block: 'nearest' }),
              )
            }
          }}
        />
        <Select
          label="Category"
          items={['All', ...new Set(commands.map((c) => c.category))]}
          value={s.filter}
          on={(v) => {
            s.filter = v
            s.cursor = 0
            draw()
            query.current?.focus()
          }}
        />
      </div>
      {s.search.trim()&&s.filter==='All'&&effectLabels.some(n=>fuzzy(n+(['Kick','Handheld','Recoil'].includes(n)?' shake punch':''),s.search))&&
        <div class="wrap">{effectLabels.filter(n=>fuzzy(n+(['Kick','Handheld','Recoil'].includes(n)?' shake punch':''),s.search)).map(n=><B t="Open treatment preview" on={()=>showEffect(n)}>{n} · Preview</B>)}</div>}
      <div class="matches">
        {list.map((x, i) => (
          <B
            cls="command"
            active={i === s.cursor}
            t={x.name}
            on={() => {
              s.cursor = i
              draw()
            }}
          >
            <span class="grow">{x.name}</span>
            <small>
              {pinned.includes(x.name) ? 'Pinned' : prefs.recent.includes(x.name) ? 'Recent' : x.category}{' '}
              {prefs.keys[x.name] && '⌥' + prefs.keys[x.name]}
            </small>
          </B>
        ))}
      </div>
      {c ? (
        <div class="stack" key={c.id}>
          <div class="row">
            <h2>{c.name}</h2>
            <B
              i="Pin"
              active={pinned.includes(c.name)}
              on={() => toggle((group().find((g) => g.items.includes(c.name)) || group()[0]).items, c.name)}
            />
            <B primary on={() => open(c.name)}>
              Open
            </B>
          </div>
          <small>
            {reason || (native ? capability(c, 'AE').output : c.effects)} · {c.performance}
          </small>
          <label class="row">
            Shortcut ⌥
            <Select
              label="Shortcut"
              items={['', ...'1234567890'].filter(
                (k) => !k || !Object.values(prefs.keys).includes(k) || prefs.keys[c.name] === k,
              )}
              value={prefs.keys[c.name] || ''}
              on={(v) => {
                prefs.keys[c.name] = v
                update()
              }}
            />
          </label>
          <small>Assigned · {Object.entries(prefs.keys).filter(([,k])=>k).map(([n,k])=>'⌥'+k+' '+n).join(' · ')||'None'}</small>
          <Fields fields={c.fields} p={params(c.name)} />
        </div>
      ) : (
        <p>No commands found</p>
      )}
    </>
  )
}
function Composite({ t, actions }: { t: number; actions: Action[] }) {
  const get = (n: number) => actions.find((a) => byId(a.id).name === speaker[n])?.params
  const framing = get(1),
    outline = get(3),
    start = get(6),
    end = get(7)
  const opacity =
    (start ? ease(clamp((t - +start.delay) / +start.duration), String(start.ease)) : 1) *
    (end ? 1 - ease(clamp((t - 3 - +end.delay) / +end.duration), String(end.ease)) : 1)
  return (
    <div class="abs mix">
      {actions.map(({ id, params: p }) => {
        const c = byId(id),
          name = c.name
        switch (c.category) {
          case 'Shape':
            return (
              <div
                class="shape"
                style={{
                  top: p.y + '%',
                  left: p.x + '%',
                  width: p.width + '%',
                  height: p.height + '%',
                  background: String(p.color),
                  opacity: ease(clamp((t - +p.delay) / +p.duration), String(p.ease)),
                }}
              />
            )
          case 'Figma':
            return <FigmaScene p={p} t={t} name={name} />
          case 'Typography':
            return <TypeScene p={p} t={t} name={name} />
          case 'Reels':
            return <ReelScene p={p} time={t} name={name} />
          case 'Speaker':
            return name === speaker[0] ? (
              <div class="abs" style={{ opacity }}>
                <img
                  class="abs"
                  style={{ objectPosition: (framing?.x ?? 50) + '% ' + (framing?.y ?? 50) + '%' }}
                  src={s.portrait || photo(5)}
                  alt="Demo portrait"
                />
                {get(2) && s.matte && (
                  <img
                    class="abs"
                    src={s.matte}
                    alt="Supplied foreground"
                    style={{
                      filter: outline
                        ? 'drop-shadow(0 0 ' + outline.width + 'px ' + outline.color + ')'
                        : '',
                    }}
                  />
                )}
                <div
                  class="caption"
                  style={{
                    borderLeft: outline ? outline.width + 'px solid ' + outline.color : '',
                    paddingLeft: '6px',
                    background: '#1119',
                  }}
                >
                  {get(4)?.text}
                  <br />
                  <small>{get(5)?.text}</small>
                </div>
              </div>
            ) : null
          default:
            return null
        }
      })}
    </div>
  )
}
function actionLength({ id, params: p }: Action) {
  const c = byId(id)
  if (c.category === 'Reels')
    return timeline(
      s.assets.map((a) => a.duration),
      +p.gap,
    ).end
  if (c.category === 'Typography') return cues(p).end + +p.delay
  return Number(p.duration || 0) + Number(p.delay || 0) + (c.name === speaker[7] ? 3 : 0)
}
function Workflow() {
  const w = s.workflow,
    a = w.actions,
    [next, set] = useState('Editorial Photography')
  const result = plan(a, host()),
    [review, show] = useState(false)
  const hasSpeaker = a.some((x) => byId(x.id).category === 'Speaker')
  return (
    <>
      <Text
        label="Workflow name"
        value={w.name}
        on={(v) => {
          w.name = v
          draw()
        }}
      />
      <div class="row">
        <Select label="Add command" items={commands.map((c) => c.name)} value={next} on={set} />
        <B
          i="Add"
          disabled={a.length >= 64}
          on={() => {
            a.push(current(next))
            draw()
          }}
        >
          Add
        </B>
      </div>
      <div class="wrap">
        <B
          on={() => {
            s.workflow = recipe('Untitled', [])
            show(false)
            draw()
          }}
        >
          New
        </B>
        <B
          on={() => {
            s.workflow = structuredClone(w)
            s.workflow.name += ' copy'
            draw()
          }}
        >
          Duplicate
        </B>
        <B primary disabled={!result.validation.valid} on={() => saveAs(w.name, a)}>
          Save as
        </B>
      </div>
      {a.map((item, i) => {
        const c = byId(item.id)
        return (
          <Section
            key={item.id + i}
            closed
            title={i + 1 + ' · ' + c.name}
            extra={
              <>
                <B i="Up" disabled={!i} on={() => move(a, i, -1)} />
                <B i="Down" disabled={i === a.length - 1} on={() => move(a, i, 1)} />
                <B
                  i="Close"
                  t="Remove action"
                  on={() => {
                    a.splice(i, 1)
                    draw()
                  }}
                />
              </>
            }
          >
            <Fields fields={c.fields} p={item.params} />
            {!native && item.params.source && (
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  if (f)
                    try {
                      s[c.name === speaker[0] ? 'portrait' : 'matte'] = await thumbnail(f)
                      item.params.source = f.name
                      draw()
                    } catch {
                      update('Unreadable image')
                    }
                }}
              />
            )}
          </Section>
        )
      })}
      <small>
        {result.estimate} estimated actions ·{' '}
        {result.validation.valid
          ? native
            ? 'Checked · each step has separate undo'
            : 'Compatible with demo'
          : result.validation.errors.join(' · ')}
      </small>
      {native && (
        <>
          {hasSpeaker && (
            <small>
              Select one portrait. Match the filename exactly. For a matte, place the matching hidden alpha
              still directly above it.
            </small>
          )}
          <B primary disabled={!result.validation.valid} on={() => execute(a)}>
            Run workflow
          </B>
          {native.busy && (
            <B
              on={() => {
                native!.cancel = true
                draw()
              }}
            >
              Stop after step
            </B>
          )}
          <small role="status">{native.message}</small>
        </>
      )}
      <B disabled={!result.validation.valid} on={() => show(!review)}>
        {review ? 'Hide' : 'Preview'} execution order
      </B>
      {review && result.validation.valid && (
        <>
          <p>{a.map((x) => byId(x.id).name).join(' → ')}</p>
          {!native && hasSpeaker && !s.matte && (
            <small class="warn">Supply the matte in step 3 for foreground preview.</small>
          )}
          <small>Layers composite bottom to top. Curve and layer tools appear in the plan only.</small>
          <Player
            format
            duration={Math.max(4, ...a.map(actionLength))}
            scene={(t) => <Composite actions={a} t={t} />}
          />
        </>
      )}
    </>
  )
}
export function palette() {
  Object.assign(s, { search: '', cursor: 0, filter: 'All' })
  modal('Commands')
}
export function Overlay() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('input')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} class="dialog" aria-label={s.modal} onCancel={() => modal('')}>
      <div class="row">
        <h2>{s.modal}</h2>
        <B i="Close" on={() => modal('')} />
      </div>
      {s.modal === 'Commands' ? (
        <Commands />
      ) : s.modal === 'Workflow' ? (
        <Workflow />
      ) : s.modal === 'Save preset' ? (
        <Save />
      ) : (
        tabs.map((t) => <B on={() => go(t)}>{t}</B>)
      )}
    </dialog>
  )
}
import { Save } from './library.tsx'
