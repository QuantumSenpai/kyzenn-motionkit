import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { Script } from 'node:vm'
import { commands } from '../src/core.ts'
import { capability } from '../src/capabilities.ts'
import { dispatcher } from '../hosts/cep/build.mjs'
const read = (path) => readFile(path, 'utf8')
const xml = 'dist/cep/CSXS/manifest.xml'
execFileSync('/usr/bin/xmllint', ['--nonet', '--noout', xml])
const manifest = await read(xml)
assert.equal(manifest.match(/Id="com.kyzenn.motionkit.panel"/g)?.length, 2)
assert.match(manifest, /Host Name="AEFT" Version="\[26\.5,26\.9\]"/)
assert.match(manifest, /CSXS" Version="12\.0"/)
assert.match(manifest, /<MainPath>\.\/index.html<\/MainPath><ScriptPath>\.\/host.jsx<\/ScriptPath>/)
const jsx = await read('dist/cep/host.jsx')
assert.equal(jsx, await dispatcher())
new Script(jsx)
assert.doesNotMatch(jsx, /\b(?:eval|require|executeCommand)\s*\(|=>|\b(?:let|const)\s+\w/)
for (const asset of [
  'index.html',
  'panel.js',
  'panel.css',
  ...Array.from({ length: 8 }, (_, i) => 'photos/' + i + '.jpg'),
])
  await access('dist/cep/' + asset)
const uxp = JSON.parse(await read('dist/uxp/manifest.json'))
assert.equal(uxp.manifestVersion, 5)
assert.equal(uxp.id, 'com.kyzenn.motionkit')
assert.equal(uxp.entrypoints[0].id, 'motionkit')
assert.deepEqual(uxp.host, { app: 'premierepro', minVersion: '26.0.0' })
assert.deepEqual(uxp.requiredPermissions, {
  localFileSystem: 'request',
  network: { domains: ['http://127.0.0.1:43871'] },
})
await access('dist/uxp/' + uxp.main)
new Script(await read('dist/uxp/panel.js'))
const rows = (await read('docs/COMMANDS.md'))
  .split('\n')
  .filter((r) => r.startsWith('|'))
  .slice(2)
  .map((r) => r.split('|'))
assert.equal(rows.length, commands.length)
for (const c of commands) {
  const row = rows.find((r) => r[1] === c.id)
  assert.ok(row?.[9], c.id)
  assert.equal(row[4] === 'PARTIAL', capability(c, 'Pr').supported, c.id)
}
const binary = execFileSync('/usr/bin/file', ['dist/companion/motionkit'], { encoding: 'utf8' })
assert.match(binary, /Mach-O 64-bit executable arm64/)
console.log('PASS CEP XML, dispatcher, assets, UXP, matrix and ARM64 packaging. Static checks only.')
