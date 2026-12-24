import { figma, named, reels, types } from './core.ts'
import { Icon } from './ui.tsx'
import { photo } from './mock.ts'
import { ease } from './math.ts'
export function Thumb({ name }: { name: string }) {
  const c = named(name),
    idx = reels.indexOf(name),
    text = types.indexOf(name)
  if (text >= 0)
    return (
      <div
        class="thumb Typography"
        style={{ background: ['#c6f64a', '#c4ccfd', '#f2eada', '#fcc586'][text % 4] }}
      >
        <b
          style={{
            fontFamily: text % 2 ? 'Helvetica Neue' : 'Georgia',
            fontStyle: text % 3 ? 'normal' : 'italic',
          }}
        >
          {
            [
              'Aa',
              'A∗',
              'Word',
              'Ab',
              'K',
              'Aa!',
              '024',
              'Aa',
              'A a',
              'Aa',
              'AB',
              'News',
              'Name',
              'Aa',
              'Aa',
              'Aa',
            ][text]
          }
          <span>.</span>
        </b>
      </div>
    )
  if (c?.category === 'Figma')
    return (
      <div
        class="thumb Figma"
        style={{ background: ['#3957bd', '#8550c4', '#34606c', '#a14250'][figma.indexOf(name) % 4] }}
      >
        <Icon
          name={/cursor/i.test(name) ? 'Figma' : /frame|selection|resize/i.test(name) ? 'Frame' : 'Library'}
        />
      </div>
    )
  if (idx < 0)
    return (
      <div class="thumb">
        {c?.category === 'Curve' ? (
          <svg width="94" height="60">
            <polyline
              fill="none"
              stroke="#c6f64a"
              stroke-width="2"
              points={Array.from({ length: 91 }, (_, i) => i + ',' + (55 - ease(i / 90, 'Smooth') * 48)).join(
                ' ',
              )}
            />
          </svg>
        ) : (
          <Icon name={name} />
        )}
      </div>
    )
  const count = [1, 1, 6, 4, 3, 1, 3, 6, 1, 1, 1, 1, 3, 2, 6, 8][idx]
  return (
    <div
      class={'thumb miniStyle st' + idx}
      style={{
        gridTemplateColumns:
          'repeat(' + (count === 8 ? 4 : count === 6 ? 3 : count === 4 ? 2 : count) + ',1fr)',
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <img loading="lazy" src={photo((idx === 10 ? 5 : idx) + i)} alt="" />
      ))}
      {idx === 1 && <strong>↖ Kyzenn</strong>}
      {idx === 6 && <div class="film" />}
    </div>
  )
}
