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
assert.match(manifest, /Host Name="AEFT" Version="\[26\.5,26\.10\)"/)
assert.match(manifest, /CSXS" Version="12\.0"/)
assert.match(manifest, /<MainPath>\.\/index.html<\/MainPath><ScriptPath>\.\/host.jsx<\/ScriptPath>/)
const jsx = await read('dist/cep/host.jsx')
assert.equal(jsx, await dispatcher())
assert.match(jsx, /Unsupported After Effects version/)
assert.doesNotMatch(jsx, /r.command === '(?:beatMarkers|pixelStack|trimPlan|expansion)'/)
assert.equal(commands.length, 79)
assert.equal(capability(commands[0], 'AE').target, '26.5–26.9')
new Script(jsx)
assert.doesNotMatch(jsx, /\b(?:eval|require|executeCommand)\s*\(|=>|\b(?:let|const)\s+\w/)
for (const asset of [
  'index.html',
  'panel.js',
  'panel.css',
  'motionkit.svg','icon.png','icon@2X.png',
  'dusk.svg','metro.svg','night.webp','ember.webp','amv6.webp',
  ...Array.from({ length: 8 }, (_, i) => 'photos/' + i + '.jpg'),
])
  await access('dist/cep/' + asset)
const ownerJSX=await read('dist/cep-owner/host.jsx')
assert.equal(ownerJSX,await dispatcher(true))
new Script(ownerJSX)
assert.doesNotMatch(ownerJSX,/\b(?:eval|require|executeCommand)\s*\(|=>|\b(?:let|const)\s+\w/)
assert.ok(!jsx.includes('function studioTask')&&ownerJSX.includes('function studioTask'))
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

// CEP may load ScriptPath in a local scope before evaluating panel requests globally.
const {createContext,runInContext}=await import('node:vm')
const {AfterEffects}=await import('../src/bridge.ts')
for (const source of [jsx, ownerJSX]) {
  const engine=createContext({})
  runInContext('var $={global:this},app={version:"26.5x89",buildNumber:89,project:null};function CompItem(){}',engine)
  runInContext('(function(){'+source+'})()',engine)
  const client=new AfterEffects({
    getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',
    evalScript:(source,reply)=>reply(runInContext(source,engine))
  },()=>{})
  await client.run()
  assert.equal(client.state,'No active project')
  assert.ok(client.context.token)
  assert.equal(client.environment.raw,'26.5.0')
  assert.equal(client.runtime.raw,'26.5x89')
  assert.equal(client.runtime.normalized,'26.5')
  assert.equal(client.build,'89')
  assert.equal(engine.KyzennMotionKit.version,manifest.match(/ExtensionBundleVersion="([^"]+)"/)[1])
  engine.app.version='26.10x89'
  await client.run()
  assert.equal(client.state,'Unsupported version')
  assert.equal(client.context.token,'')
}
console.log('PASS packaged JSX registration and read-only inspection in a scoped fixture.')
