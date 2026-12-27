import { collection } from './studio-panel.tsx'
import { named, types, validate, validCues } from './core.ts'
import type { Params } from './contracts.ts'
import { indexAt, clamp, ease, random, splitText, timeline } from './math.ts'
import { native, open, params, state as s, update } from './state.ts'
import { B, Brand, Fields, Section, Select } from './ui.tsx'
import { Player } from './player.tsx'
import { thumbnail } from './reels.tsx'
export function cues(p: Params) {
  const units = splitText(String(p.script), String(p.split)),
    manual = validCues(String(p.manual)) ? String(p.manual).split(',').map(Number) : []
  const lens = units.map((_, i) => manual[i] || +p.duration)
  return { units, lens, ...timeline(lens, 0) }
}
export function TypeScene({
  p,
  t,
  name,
  data = cues(p),
}: {
  p: Params
  t: number
  name: string
  data?: ReturnType<typeof cues>
}) {
  const custom=p.animator && p.animator!=='Preset'
  const n = custom ? -1 : types.indexOf(name),
    time = t - +p.delay,
    i = indexAt(data.starts, time)
  const text = data.units[i] || '',
    raw = clamp((time - data.starts[i]) / data.lens[i]),
    a = ease(clamp(raw * 1.45), String(p.ease))
  const color = String(p.color)
  function display(line: string) {
    if(custom){
      let word=-1
      const at=(time-data.starts[i])*(native?.context.comp?.fps||30)/+p.wordStep
      return line.split(/(\s+)/).map(chunk=>{
        if(!chunk.trim())return chunk
        word++;const active=Math.floor(at)===word
        return <span style={{display:'inline-block',transform:active&&p.animator==='Word punch'?'scale(1.3)':undefined,
          color:active&&p.animator==='Karaoke'?color:undefined,filter:p.animator==='Blur settle'&&at<word+1?'blur(3px)':undefined}}>{chunk}</span>
      })
    }
    const chars = splitText(line, 'Character')
    const cut = Math.floor(clamp(a) * chars.length)
    switch (n) {
      case 0:
        return chars.slice(0, cut).join('') + (raw < 0.7 ? '▏' : '')
      case 1:
        return chars
          .map((ch, j) =>
            j < cut ? ch : String.fromCharCode(65 + Math.floor(random(Math.floor(raw * 30), j) * 26)),
          )
          .join('')
      case 2:
        return line
          .split(' ')
          .slice(0, Math.ceil(a * line.split(' ').length))
          .join(' ')
      case 3:
        return chars
          .slice(0, cut)
          .map((ch, j) => <span style={{ opacity: clamp((a * chars.length - j) * 0.65) }}>{ch}</span>)
      case 6:
        return /\d/.test(line)
          ? line.replace(/\d+/g, (d) => String(Math.round(+d * a)))
          : Math.round(100 * a) + '%'
      case 10:
        return raw < 0.45
          ? splitText(data.units[(i + 1) % data.units.length] || '', 'Character')
              .slice(0, Math.ceil((0.45 - raw) * chars.length * 2.2))
              .join('')
          : chars.slice(0, Math.ceil((raw - 0.45) * 3 * chars.length)).join('')
      default:
        return line
    }
  }
  const lines = text.split('\n'),
    scale =
      n === 4 ? 0.4 + a * 0.6 : n === 5 ? 1 + Math.sin(raw * Math.PI * 2) * Math.exp(-raw * 3) * 0.75 : 1
  return (
    <div
      class="abs textstage"
      style={{
        background: n === 11 ? '#eee9dc' : String(p.bg),
        justifyContent: n === 12 || n === 13 ? 'flex-end' : 'center',
      }}
    >
      <div
        style={{
          fontFamily: [11, 14].includes(n) ? 'Georgia' : p.font === 'System' ? 'inherit' : String(p.font),
          fontSize: CSS.supports('width', '1cqw') ? +p.size / 3.6 + 'cqw' : +p.size * 0.65 + 'px',
          textAlign: p.align as 'center',
          fontWeight: +p.weight,
          lineHeight: +p.leading,
          letterSpacing: +p.tracking + (n === 8 ? (1 - a) * 10 : 0) + 'px',
          maxWidth:p.safeMargin?(100-2*Number(p.safeMargin))+'%':undefined,
          WebkitTextStroke:p.strokeWidth?p.strokeWidth+'px '+p.strokeColor:undefined,
          color: n === 11 ? '#222' : String(p.ink),
          transform:
            'translate(' +
            (n === 12 ? (a - 1) * 100 : 0) +
            '%,' +
            ([11, 13, 14, 15].includes(n) ? (1 - a) * 70 : 0) +
            '%) scale(' +
            scale +
            ')',
          clipPath: n === 7 ? 'inset(0 0 ' + 100 * (1 - a) + '% 0)' : 'none',
          opacity: time < 0 ? 0 : clamp(raw * 10),
          background: n === 13 ? '#000b' : 'transparent',
          borderLeft: n === 12 ? '3px solid ' + color : '',
          fontStyle: n === 14 ? 'italic' : 'normal',
        }}
      >
        {lines.map((l, j) => (
          <div
            style={{
              color: n === 9 && a > 0.5 ? '#111' : undefined,
              fontSize:
                (p.hierarchy === 'First line' && !j) ||
                (p.hierarchy === 'Last line' && j === lines.length - 1)
                  ? '1.4em'
                  : '1em',
              background:
                n === 9 ? 'linear-gradient(90deg,' + color + ' ' + 100 * a + '%,transparent 0)' : '',
            }}
          >
            {display(l)}
          </div>
        ))}
      </div>
      {n === 15 &&
        (s.matte ? (
          <img class="abs" src={s.matte} alt="Supplied foreground" />
        ) : (
          <small class="caption">Add a transparent foreground PNG</small>
        ))}
    </div>
  )
}
export function Typography() {
  const name = s.type,
    c = named(name),
    p = params(name),
    data = cues(p)
  return (
    <div class="split">
      <div class="pad stack">
        <h1>Typography</h1>
        <B on={()=>collection('Smooth TikTok Typography')}>Animate selected text</B>
        <Select label="Text preset" items={types} value={name} on={open} />
        <Player
          format
          identity={name}
          initial={Math.min(0.5, (+p.duration * 0.53) / Math.max(data.end, 0.1))}
          duration={Math.max(0.1, data.end + +p.delay)}
          scene={(t) => <TypeScene p={p} t={t} name={name} data={data} />}
        />
      </div>
      <div>
        <Section title="Script" extra={<small>{data.units.length} cues</small>}>
          <Fields
            fields={Object.fromEntries(
              ['script', 'split', 'duration', 'manual'].map((k) => [k, c.fields[k]]),
            )}
            p={p}
          />
          {native && name === 'Text Behind Subject' && (
            <small>Output goes below the selected foreground with alpha or a track matte.</small>
          )}
          {!native && name === 'Text Behind Subject' && (
            <label>
              Foreground PNG
              <input
                type="file"
                accept="image/png"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  if (f)
                    try {
                      s.matte = await thumbnail(f)
                      update()
                    } catch {
                      update('Unable to read foreground')
                    }
                }}
              />
            </label>
          )}
          <Fields fields={{animator:c.fields.animator,wordStep:c.fields.wordStep}} p={p}/>
          {p.animator!=='Preset'&&<small>New editable text layer · word selector · {native?.context.comp?.fps||30} fps</small>}
          <small>Comma-separated seconds per cue. Empty cues use duration.</small>
          <B
            on={() => {
              p.manual = data.units
                .map((t) => Math.max(0.15, Math.min(12, t.length * 0.075)).toFixed(2))
                .slice(0, 1600)
                .join(',')
              update('Suggested ' + Math.min(data.units.length, 1600) + ' cue lengths')
            }}
          >
            Suggest timing
          </B>
          {validate(c, p).map((err) => (
            <span class="error">{err}</span>
          ))}
        </Section>
        <Section title="Style" extra={<Brand p={p} />}>
          <Fields fields={c.fields} skip={['script', 'split', 'duration', 'manual','animator','wordStep']} p={p} />
        </Section>
      </div>
    </div>
  )
}
