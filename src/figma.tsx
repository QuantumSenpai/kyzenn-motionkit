import type { Params } from './contracts.ts'
import { figma, named } from './core.ts'
import { clamp, ease, splitText } from './math.ts'
import { open, params, state as s } from './state.ts'
import { Brand, Fields, Section, Select } from './ui.tsx'
import { Player } from './player.tsx'
import { photo } from './mock.ts'
export function FigmaScene({ p, t, name }: { p: Params; t: number; name: string }) {
  const n = figma.indexOf(name),
    raw = clamp((t - +p.delay) / +p.duration),
    a = ease(raw, String(p.ease)) + (Math.sin(Math.PI * raw) * +p.overshoot) / 100
  const x = p.direction === 'Right' ? 1 : p.direction === 'Left' ? -1 : 0,
    y = p.direction === 'Down' ? 1 : p.direction === 'Up' ? -1 : 0
  const offset = (1 - a) * 36,
    dy = p.path === 'Arc' ? -Math.sin(Math.PI * a) * 18 : p.path === 'Step' ? Math.round(a * 4) * 8 - 16 : 0
  const exit = p.exit === 'None' ? 0 : clamp((raw - 0.8) * 5),
    enter = p.enter === 'None' ? 1 : clamp(raw * 5)
  const color = String(p.color),
    text = String(p.content)
  const cursor = (mirror = false) => (
    <div
      class="cursor"
      style={{
        left: 50 + (mirror ? -1 : 1) * (23 - x * offset) + '%',
        top: 55 - y * offset + dy + (mirror ? -32 : 0) + '%',
        color: mirror ? '#8aaaff' : color,
      }}
    >
      <svg width="18" height="22" viewBox="0 0 18 22">
        <path d="M1 1L17 14L9 15L4 21Z" stroke="#191919" fill="currentColor" />
      </svg>
      <b style={{ background: 'currentColor' }}>
        <span style={{ color: '#111' }}>{mirror ? 'Mira' : p.name}</span>
      </b>
    </div>
  )
  const frame = (left: number, label: string) => (
    <div
      class="frame"
      style={{ left: left + '%', width: (n === 4 ? 28 + 34 * a : 58) + '%', borderColor: color }}
    >
      {[3, 4, 17].includes(n) &&
        [0, 1, 2, 3].map((j) => (
          <i style={{ left: (j % 2) * 100 + '%', top: Math.floor(j / 2) * 100 + '%', borderColor: color }} />
        ))}
      <img src={photo(n === 11 && a > 0.5 ? 4 : 1)} alt="" />
      <small style={{ color }}>{label}</small>
    </div>
  )
  return (
    <div
      class="abs board"
      style={{ backgroundColor: String(p.bg), fontFamily: p.font === 'System' ? 'inherit' : String(p.font) }}
    >
      <div
        class="abs"
        style={{
          left: +p.x - 50 + '%',
          top: +p.y - 50 + '%',
          width: '100%',
          height: '100%',
          overflow: 'visible',
          color,
          opacity: t < +p.delay ? 0 : (p.enter === 'Fade' ? enter : 1) * (p.exit === 'Fade' ? 1 - exit : 1),
          transform:
            'translate(' +
            ((p.enter === 'Slide' ? enter - 1 : 0) + (p.exit === 'Slide' ? exit : 0)) * 50 +
            '%,0) scale(' +
            +p.scale / 100 +
            ')',
        }}
      >
        {n < 3 && (
          <>
            {n === 2 && frame(21 - x * offset, text)}
            {cursor()}
            {n === 0 && cursor(true)}
          </>
        )}
        {n === 3 && (
          <div class="selection" style={{ width: a * 68 + '%', height: a * 50 + '%', borderColor: color }} />
        )}
        {[4, 5, 11, 12, 14, 17, 19].includes(n) &&
          frame(
            n === 17 ? 4 : 21,
            n === 5
              ? splitText(text, 'Character')
                  .slice(0, Math.ceil(a * text.length))
                  .join('')
              : text,
          )}
        {n === 6 && (
          <div class="bubble" style={{ transform: 'scale(' + a + ')', background: color }}>
            <strong>{p.name}</strong>
            <br />
            {text}
          </div>
        )}
        {[7, 8, 9].includes(n) && (
          <div class="highlight">
            <div style={{ background: color, width: a * 100 + '%', height: n === 9 ? '35%' : '100%' }} />
            <span>
              {n === 8
                ? a < 0.5
                  ? splitText(String(p.name), 'Character')
                      .slice(0, Math.ceil((1 - 2 * a) * String(p.name).length))
                      .join('')
                  : splitText(text, 'Character')
                      .slice(0, Math.ceil((a - 0.5) * 2 * text.length))
                      .join('')
                : text}
            </span>
          </div>
        )}
        {n === 10 &&
          [0, 1, 2].map((j) => (
            <div
              class="unit"
              style={{ left: 7 + j * 30 * (1 - a) + '%', top: 12 + j * 26 * a + '%', background: color }}
            >
              {j + 1}
            </div>
          ))}
        {n === 11 && <div class="badge">{a > 0.5 ? p.name : text}</div>}
        {n === 12 && frame(21 + 25 * a, text + ' 2')}
        {n === 13 && (
          <div class="bubble" style={{ transform: 'scale(' + a + ')', color, background: '#292929' }}>
            {text}
            <hr />
            Duplicate
            <br />
            Group
            <br />
            Align
          </div>
        )}
        {n === 14 && (
          <>
            <div class="guide" style={{ top: 20 + 60 * a + '%' }} />
            <div class="guide v" style={{ left: 20 + 60 * a + '%' }} />
          </>
        )}
        {n === 15 && (
          <div class="pixels">
            {Array.from({ length: 64 }, (_, j) => (
              <div style={{ background: color, opacity: j < a * 64 ? 1 : 0.04 }} />
            ))}
          </div>
        )}
        {n === 16 && (
          <div class="abs zoom" style={{ transform: 'scale(' + (1 + 2 * a) + ')' }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((j) => (
              <img src={photo(j)} alt="" />
            ))}
          </div>
        )}
        {n === 17 && (
          <>
            {frame(36, text)}
            <div
              class="selection"
              style={{ width: a * 86 + '%', height: '63%', left: '6%', top: '19%', borderColor: color }}
            />
          </>
        )}
        {n === 18 && (
          <>
            {frame(21 - a * 100, text)}
            {frame(121 - a * 100, String(p.name))}
          </>
        )}
        {n === 19 && (
          <div class="measure" style={{ width: a * 58 + '%' }}>
            {Math.round(a * 480)} px
          </div>
        )}
      </div>
    </div>
  )
}
export function Figma() {
  const name = s.fig,
    p = params(name)
  return (
    <div class="split">
      <div class="pad stack">
        <h1>Figma motion</h1>
        <Select label="Figma preset" items={figma} value={name} on={open} />
        <Player
          format
          identity={name}
          duration={+p.duration + +p.delay}
          scene={(t) => <FigmaScene p={p} t={t} name={name} />}
        />
      </div>
      <Section title="Properties" extra={<Brand p={p} />}>
        <Fields fields={named(name).fields} p={p} />
      </Section>
    </div>
  )
}
