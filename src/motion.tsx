import { Figma } from './figma.tsx'
import { useRef, useState } from 'preact/hooks'
import type { Curve } from './contracts.ts'
import { anchors, commands, named, num } from './core.ts'
import { clamp, curves, ease, easings, random } from './math.ts'
import { capability } from './capabilities.ts'
import { native, draw, open, params, prefs, state as s, update } from './state.ts'
import { B, Fields, NumberBox, Section, Select, Tabs, Text } from './ui.tsx'
import { Player } from './player.tsx'
import { photo } from './mock.ts'
const keys = ['X1', 'Y1', 'X2', 'Y2']
let clipboard = ''
function Editor() {
  const p = params('Curve editor'),
    c = keys.map((k) => +p[k]) as Curve
  const mode = String(p.ease),
    procedural = ['Spring', 'Bounce', 'Elastic'].includes(mode)
  const [value, set] = useState(''),
    drag = useRef(-1)
  function put(a: number[], name = 'Custom') {
    keys.forEach((k, i) => (p[k] = +a[i].toFixed(3)))
    p.ease = name
    draw()
  }
  function point(i: number, x: number, y: number) {
    c[i] = clamp(x)
    c[i + 1] = clamp(y, -1, 2)
    put(c)
  }
  const scale = 78 / Math.max(0.5, Math.abs(c[1] - 0.5), Math.abs(c[3] - 0.5))
  const y = (n: number) => 100 + (0.5 - n) * scale
  function at(t: number) {
    return p.reverse === 'On' ? 1 - ease(1 - t, mode, c) : ease(t, mode, c)
  }
  const path = Array.from(
    { length: 101 },
    (_, i) => (i ? 'L' : 'M') + (20 + i * 2.6) + ' ' + y(at(i / 100)),
  ).join('')
  const reversed = p.reverse === 'On'
  return (
    <div class="split">
      <div class="pad stack">
        <div class="row">
          <h1>Curve editor</h1>
          <B
            i="Reverse"
            active={reversed}
            t="Reverse curve"
            on={() => {
              if (procedural) p.reverse = reversed ? 'Off' : 'On'
              else put([1 - c[2], 1 - c[3], 1 - c[0], 1 - c[1]])
              draw()
            }}
          />
          <B
            i="Reset"
            t="Reset curve"
            on={() => {
              Object.assign(p, named('Curve editor').defaults)
              draw()
            }}
          />
        </div>
        <Player
          duration={+p.duration}
          scene={(time) => {
            const t = time / +p.duration,
              pos = at(t)
            return (
              <>
                <svg
                  class="graph"
                  viewBox="0 0 300 200"
                  preserveAspectRatio="none"
                  onPointerMove={(e) => {
                    const i = drag.current
                    if (i < 0) return
                    const r = e.currentTarget.getBoundingClientRect()
                    point(
                      i,
                      (((e.clientX - r.x) / r.width) * 300 - 20) / 260,
                      0.5 + (100 - ((e.clientY - r.y) / r.height) * 200) / scale,
                    )
                  }}
                  onLostPointerCapture={() => (drag.current = -1)}
                  onPointerUp={() => (drag.current = -1)}
                >
                  <g stroke="#343434">
                    {Array.from({ length: 11 }, (_, i) => (
                      <path d={'M' + (20 + i * 26) + ' 0v200 M20 ' + i * 20 + 'h260'} />
                    ))}
                  </g>
                  <path d={'M20 ' + y(0) + ' L280 ' + y(1)} stroke="#555" stroke-dasharray="4 4" />
                  <path
                    d={path}
                    stroke="var(--accent)"
                    fill="none"
                    stroke-width="2.4"
                    vector-effect="non-scaling-stroke"
                  />
                  {[0, 2].map((i) => (
                    <g>
                      <circle cx={i ? 280 : 20} cy={y(i ? 1 : 0)} r="4" fill="white" />
                      {!procedural && (
                        <>
                          <path
                            d={
                              'M' +
                              (i ? 280 : 20) +
                              ' ' +
                              y(i ? 1 : 0) +
                              'L' +
                              (20 + 260 * c[i]) +
                              ' ' +
                              y(c[i + 1])
                            }
                            stroke="#99b6ea"
                            stroke-width="1.5"
                          />
                          <circle
                            class="handle"
                            tabindex={0}
                            role="slider"
                            aria-label={i ? 'End handle' : 'Start handle'}
                            aria-valuenow={c[i]}
                            aria-valuetext={c.slice(i, i + 2).join(', ')}
                            aria-valuemax={1}
                            cx={20 + 260 * c[i]}
                            cy={y(c[i + 1])}
                            r="8"
                            fill="#191919"
                            stroke="var(--info)"
                            stroke-width="3"
                            onPointerDown={(e) => {
                              e.currentTarget.focus()
                              drag.current = i
                              e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
                            }}
                            onKeyDown={(e) => {
                              if (e.key.startsWith('Arrow')) {
                                e.preventDefault()
                                const d = e.shiftKey ? 0.1 : 0.01
                                point(
                                  i,
                                  c[i] + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0),
                                  c[i + 1] + (e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0),
                                )
                              }
                            }}
                          />
                        </>
                      )}
                    </g>
                  ))}
                  <circle cx={20 + t * 260} cy={y(pos)} r="5" fill="var(--accent)" />
                </svg>
                <div class="rail">
                  <i style={{ left: clamp(pos / 3 + 1 / 3) * 100 + '%' }} />
                </div>
              </>
            )
          }}
        />
        <div class="row">
          <small class="grow">{procedural ? 'Procedural · ' + mode : 'Cubic Bézier'}</small>
          <NumberBox
            f={named('Curve editor').fields.duration}
            value={+p.duration}
            on={(v) => {
              p.duration = v
              draw()
            }}
          />
        </div>
      </div>
      <div>
        {native && (
          <>
            <B
              disabled={!native.context.curve}
              on={() => {
                p.reverse = 'Off'
                put(native!.context.curve!)
              }}
            >
              Read selected easing
            </B>
            <small>
              Refresh with two adjacent scalar keys to read. Apply uses selected intervals. Spring, Elastic
              and Bounce insert sampled keys. Zero handles clamp to 0.1%.
            </small>
          </>
        )}
        <Section title="Easing">
          <div class="eases">
            {easings.map((n) => (
              <B
                active={mode === n}
                on={() => {
                  p.reverse = 'Off'
                  put(curves[n] || c, n)
                }}
              >
                <svg viewBox="0 0 40 30">
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    points={Array.from(
                      { length: 41 },
                      (_, i) => i + ',' + (26 - ease(i / 40, n) * 20),
                    ).join(' ')}
                  />
                </svg>
                {n}
              </B>
            ))}
          </div>
          {!procedural && (
            <>
              <Fields
                fields={named('Curve editor').fields}
                p={p}
                skip={['ease', 'duration', 'reverse']}
                change={(k, v) => {
                  p[k] = v
                  p.ease = 'Custom'
                }}
              />
              <div class="fields">
                {[0, 2].map((i) => (
                  <NumberBox
                    f={num(i ? 'Out' : 'In', 65, 0, 100, 0.1, '%')}
                    value={+(100 * (i ? 1 - c[i] : c[i])).toFixed(2)}
                    on={(v) => point(i, i ? 1 - v / 100 : v / 100, c[i + 1])}
                  />
                ))}
              </div>
              <Text label="Curve values" placeholder={c.join(', ')} value={value} on={set} />
              <div class="wrap">
                <B
                  i="Copy"
                  on={async () => {
                    clipboard = c.join(', ')
                    set(clipboard)
                    try {
                      await navigator.clipboard.writeText(clipboard)
                      update('Copied curve')
                    } catch {
                      update('Copied inside MotionKit')
                    }
                  }}
                >
                  Copy curve
                </B>
                <B
                  on={() => {
                    const raw = (value || clipboard).split(','),
                      a = raw.map(Number)
                    if (
                      a.length !== 4 ||
                      raw.some(
                        (v, i) =>
                          !v.trim() ||
                          !Number.isFinite(a[i]) ||
                          a[i] !== clamp(a[i], i % 2 ? -1 : 0, i % 2 ? 2 : 1),
                      )
                    )
                      return update('Invalid curve · X 0–1, Y −1–2')
                    put(a)
                    set('')
                    update('Curve pasted')
                  }}
                >
                  Paste curve
                </B>
              </div>
            </>
          )}
          {prefs.saved
            .filter((x) => x.actions.length === 1 && x.actions[0].id === 'curve.curve-editor')
            .map((x) => (
              <B
                on={() => {
                  Object.assign(p, x.actions[0].params)
                  draw()
                }}
              >
                {x.name}
              </B>
            ))}
        </Section>
      </div>
    </div>
  )
}
function Quick({ name }: { name: string }) {
  const p = params(name),
    c = named(name)
  return (
    <div class="split">
      <div class="pad stack">
        <h1>{name}</h1>
        <Player
          duration={name === 'Layer stagger' ? +p.duration * 4 : name === 'Trim' ? +p.duration : 3}
          identity={name}
          scene={(t) => (
            <div class="stage">
              {[0, 1, 2, 3].map((i) => {
                let x = 16 + 23 * i,
                  y = 50,
                  r = 0,
                  scale = 1,
                  a = 1,
                  flip = '',
                  filter = '',
                  ax = 50,
                  ay = 50
                const j = anchors.indexOf(String(p.anchor))
                switch (name) {
                  case 'Anchor point':
                    ax = (j % 3) * 50
                    ay = Math.floor(j / 3) * 50
                    r = 30 * Math.sin(t * 3)
                    break
                  case 'Align':
                    x = 17 + (j % 3) * 33 + i * 2
                    y = 24 + Math.floor(j / 3) * 26 + i * 2
                    break
                  case 'Distribute':
                    if (p.axis === 'Vertical') {
                      x = 50
                      y = 15 + i * 23
                      scale = 0.6
                    }
                    break
                  case 'Fit and fill':
                    a = +!i
                    x = 50
                    break
                  case 'Layer stagger':
                    a = clamp(t / +p.duration - i)
                    y += 30 * (1 - a)
                    break
                  case 'Reverse order':
                    if (p.order === 'Descending') x = 85 - 23 * i
                    break
                  case 'Randomise':
                    r = (random(+p.seed, i) - 0.5) * +p.amount
                    y += r * 0.7
                    break
                  case 'Rotation':
                    r = +p.angle
                    break
                  case 'Flip':
                    flip = p.axis === 'Vertical' ? 'scaleY(-1)' : 'scaleX(-1)'
                    break
                  case 'Null controller':
                    x += +p.x - 50
                    y = +p.y
                    break
                  case 'Precompose':
                    scale = 0.8
                    break
                  case 'Freeze frame':
                    y += Math.sin(+p.frame / 15) * 22
                    break
                  case 'Trim':
                    y += Math.sin((t + +p.start) * 3) * 22
                    break
                  case 'Loop':
                    y += Math.sin((t / 3) * Math.PI * 2 * +p.count) * 22
                    break
                  case 'Motion blur':
                    filter = 'blur(' + Number(p.amount) / 18 + 'px)'
                    break
                  case 'Match transform':
                    x = +p.x + i * 3
                    y = +p.y + i * 3
                    break
                  case 'Keyframe utilities':
                    y = 75 - 50 * (p.mode === 'Hold' ? Math.floor(t * 2) / 6 : ease(t / 3, String(p.mode)))
                }
                return (
                  <div
                    class="layer"
                    style={{
                      ...(name === 'Fit and fill' ? { width: '100%', height: '100%' } : {}),
                      left: x + '%',
                      top: y + '%',
                      opacity: a,
                      filter,
                      transformOrigin: ax + '% ' + ay + '%',
                      transform: 'translate(-50%,-50%) rotate(' + r + 'deg) scale(' + scale + ') ' + flip,
                    }}
                  >
                    <img
                      src={photo(i)}
                      alt=""
                      style={{ objectFit: p.fit === 'Fit' ? 'contain' : 'cover' }}
                    />
                    <span>{i + 1}</span>
                    {j >= 0 && <i style={{ left: ax + '%', top: ay + '%' }} />}
                  </div>
                )
              })}
              {p.name && <strong>{p.name}</strong>}
            </div>
          )}
        />
      </div>
      <Section title="Parameters">
        {name === 'Anchor point' ? (
          <div class="anchors">
            {anchors.map((n) => (
              <B
                t={n}
                active={p.anchor === n}
                on={() => {
                  p.anchor = n
                  draw()
                }}
              >
                •
              </B>
            ))}
          </div>
        ) : (
          <Fields fields={c.fields} p={p} />
        )}
        <small>{native ? capability(c, 'AE').limit : c.effects}</small>
      </Section>
    </div>
  )
}
export function Motion() {
  return (
    <>
      <div class="pad stack">
        <Tabs
          items={['Motion', 'Figma']}
          value={s.studio}
          on={(v) => {
            s.studio = v
            draw()
          }}
        />
        {s.studio === 'Motion' && (
          <Select
            label="Motion tool"
            items={commands.filter((c) => ['Motion', 'Curve'].includes(c.category)).map((c) => c.name)}
            value={s.motion}
            on={open}
          />
        )}
      </div>
      {s.studio === 'Figma' ? (
        <Figma />
      ) : s.motion === 'Curve editor' ? (
        <Editor />
      ) : (
        <Quick name={s.motion} />
      )}
    </>
  )
}
