import { aeVersion, candidate } from '../../src/ae-version.ts'
import { studio, strokes, segmentCurve, cutTrack } from '../../src/studio.ts'
import { commands, anchors } from '../../src/core.ts'
import { curves, ease } from '../../src/math.ts'
import { readFile } from 'node:fs/promises'
// 42 intervals place samples close to the cusps of |cos(11t)|.
export const samples = Object.fromEntries(
  Object.entries({ Bounce: 42, Spring: 24, Elastic: 56 }).map(([name, n]) => [
    name,
    Array.from({ length: n + 1 }, (_, i) => ease(i / n, name)),
  ]),
)
export async function dispatcher(owner = false) {
  const schema = Object.fromEntries(
    commands.map((c) => [
      c.id,
      {
        name: c.name,
        category: c.category,
        index: commands.filter((x) => x.category === c.category).indexOf(c),
        fields: Object.entries(c.fields),
      },
    ]),
  )
  const source = await readFile('hosts/cep/host.jsx', 'utf8')
  const parts = await Promise.all(
    ['motion', 'curves', 'recipes', 'services', 'creative', ...(owner ? ['studio','structure','beats'] : [])].map((n) => readFile('hosts/cep/' + n + '.jsxinc', 'utf8')),
  )
  const jsx = source
    .replace('/* version parser */', () => aeVersion.toString())
    .replace('VERSION_ID', candidate)
    .replace(
      'var tables = null;',
      () => 'var tables = ' + JSON.stringify({ schema, anchors, curves, samples, strokes:owner ? strokes : undefined, studio:owner ? studio : undefined }, null, 1) + ';',
    )
    .replace('var ownerCandidate = false;', 'var ownerCandidate = ' + owner + ';')
    .replace('/* handlers */', () => (owner ? segmentCurve.toString()+'\n'+cutTrack.toString()+'\n' : '') + parts.join('\n'))
  if (jsx.includes('/[\\\\/') || /[\u2028\u2029]/.test(jsx))
    throw Error('Unsafe ExtendScript character class or line separator in generated JSX')
  return jsx
}
