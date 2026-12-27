import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { draw, update, prefs, state as s } from './state.ts'
import { B, NumberBox, Select } from './ui.tsx'
import { num } from './core.ts'
const positions = new Map<string, number>()
export function Player({
  duration,
  scene,
  format = false,
  identity = '',
  initial = 0.42,
  fps=30,
}: {
  duration: number
  scene: (time: number) => ComponentChildren
  format?: boolean
  identity?: string
  fps?: number
  initial?: number
}) {
  const key = identity || (s.modal === 'Workflow' ? 'Workflow' : 'Curve editor')
  const [playing, play] = useState(false),
    [t, seek] = useState(positions.get(key) ?? initial * duration)
  const box = useRef<HTMLDivElement>(null),
    time = Math.min(duration, t)
  useEffect(() => {
    seek(positions.get(key) ?? initial * duration)
    play(false)
  }, [key])
  useEffect(() => {
    positions.set(key, time)
    if(positions.size>96)positions.delete(positions.keys().next().value!)
  }, [time])
  useEffect(() => {
    if (!playing) return
    let id = 0,
      last = performance.now(),
      now = time
    const hz = Math.min(
      { Eco: 15, Balanced: 30, Performance: 60 }[prefs.performance] || 30,
      s.quality === 'Draft' ? 15 : s.quality === 'Balanced' ? 30 : 60,
    )
    function frame(at: number) {
      if (document.hidden || !box.current || (s.modal && !box.current.closest('dialog'))) {
        play(false)
        return
      }
      if (at - last >= 1000 / hz - 1) {
        now += ((at - last) * s.speed) / 1000
        last = at
        if (now >= duration && !s.loop) {
          seek(duration)
          play(false)
          return
        }
        now %= duration
        seek(now)
      }
      id = requestAnimationFrame(frame)
    }
    const stop = () => {
      if (document.hidden) play(false)
    }
    const observer = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) play(false)
    })
    observer.observe(box.current!)
    const pause=()=>play(false)
    window.addEventListener('blur',pause)
    document.addEventListener('visibilitychange', stop)
    id = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(id)
      observer.disconnect()
      window.removeEventListener('blur',pause)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [playing, duration, s.speed, s.quality, s.loop, identity])
  const [w, h] = s.ratio === 'Custom' ? [s.w, s.h] : s.ratio.split(':').map(Number)
  return (
    <div class="stack player" ref={box}>
      {format && (
        <div class="wrap">
          <Select
            label="Aspect ratio"
            items={['9:16', '16:9', '1:1', '4:5', 'Custom']}
            value={s.ratio}
            on={(v) => {
              s.ratio = v
              draw()
            }}
          />
          <B
            active={s.safe}
            i="Frame"
            on={() => {
              s.safe = !s.safe
              draw()
            }}
          >
            Safe
          </B>
        </div>
      )}
      {format && s.safe && (
        <div class="fields">
          {(Object.keys(s.margins) as (keyof typeof s.margins)[]).map((side) => (
            <NumberBox
              f={num(side, 10, 0, 45, 1, '%')}
              value={s.margins[side]}
              on={(v) => {
                s.margins[side] = v
                draw()
              }}
            />
          ))}
        </div>
      )}
      {format && s.ratio === 'Custom' && (
        <div class="fields">
          {(['w', 'h'] as const).map((k) => (
            <NumberBox
              f={num(k.toUpperCase(), 1080, 100, 8192)}
              value={s[k]}
              on={(v) => {
                s[k] = v
                draw()
              }}
            />
          ))}
        </div>
      )}
      {format ? (
        <div class="screen">
          <div
            class="canvas"
            style={{ aspectRatio: w + '/' + h, width: 'min(100%, calc(var(--height) * ' + w / h + '))' }}
          >
            {scene(time)}
            {s.safe && (
              <div
                class="safe"
                style={{
                  inset: Object.values(s.margins)
                    .map((v) => v + '%')
                    .join(' '),
                }}
              />
            )}
          </div>
        </div>
      ) : (
        scene(time)
      )}
      <div class="row">
        <input
          type="range"
          aria-label="Scrub"
          min={0}
          step="any"
          max={duration}
          value={time}
          onInput={(e) => {
            play(false)
            seek(+e.currentTarget.value)
          }}
        />
        <small class="clock">
          {Math.round(time * fps)}f / {duration.toFixed(2)}s
        </small>
      </div>
      <div class="transport wrap">
        <B
          i="Restart"
          on={() => {
            seek(0)
            play(true)
          }}
        />
        <B
          i={playing ? 'Pause' : 'Play'}
          primary
          on={() => {
            if (time >= duration) seek(0)
            play(!playing)
          }}
        />
        <B
          i="Loop"
          active={s.loop}
          on={() => {
            s.loop = !s.loop
            draw()
          }}
        />
        <Select
          label={identity.startsWith('fx/')?'Playback speed':'Speed'}
          items={['0.25×', '0.5×', '1×', '1.5×', '2×']}
          value={s.speed + '×'}
          on={(v) => {
            prefs.speed = s.speed = parseFloat(v)
            update()
          }}
        />
        <Select
          label="Preview quality"
          items={['Draft', 'Balanced', 'Full']}
          value={s.quality}
          on={(v) => {
            s.quality = v
            draw()
          }}
        />
      </div>
    </div>
  )
}
