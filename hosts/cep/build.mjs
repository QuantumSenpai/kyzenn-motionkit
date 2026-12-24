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
export async function dispatcher() {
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
    ['motion', 'curves', 'recipes', 'services'].map((n) => readFile('hosts/cep/' + n + '.jsxinc', 'utf8')),
  )
  return source
    .replace(
      'var tables = null;',
      () => 'var tables = ' + JSON.stringify({ schema, anchors, curves, samples }) + ';',
    )
    .replace('/* handlers */', () => parts.join('\n'))
}
