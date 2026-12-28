import { beatSamples } from '../src/rhythm.ts'
import { audioJob } from '../src/companion.ts'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import {
  chmodSync,
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  statSync,
  readFileSync,
  writeFileSync,
  symlinkSync,
  renameSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const root = mkdtempSync('/private/tmp/motionkit-'),
  input = root + '/test originals',
  output = root + '/test outputs',
  state = root + '/state'
mkdirSync(input)
mkdirSync(output)
const ff = (args) =>
  execFileSync('/opt/homebrew/bin/ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args])
const video = input + '/α বাংলা $ &.mov',
  photo = input + '/ছবি #1.jpg'
function fixtures(large) {
  ff([
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=320x180:r=30000/1001:d=2',
    '-c:v',
    'libx264',
    '-timecode',
    '00:00:01:00',
    '-an',
    video,
  ])
  ff(['-f', 'lavfi', '-i', 'testsrc=s=256x384', '-frames:v', '1', photo])
  ff(['-f', 'lavfi', '-i', 'testsrc=s=420x300', '-frames:v', '1', input + '/landscape.png'])
  execFileSync('/usr/bin/sips', ['-s', 'format', 'heic', photo, '--out', input + '/portrait.heic'])
  copyFileSync(photo, input + '/repeat.jpg')
  ff([
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=160x240:r=30:d=1',
    '-vf',
    'select=lt(n\\,15)+not(mod(n\\,3))',
    '-fps_mode',
    'vfr',
    '-c:v',
    'libx264',
    '-bf',
    '0',
    input + '/variable.mp4',
  ])
  ff(['-f', 'lavfi', '-i', 'color=black:s=160x90:r=5:d=120', '-c:v', 'libx264', input + '/long.mp4'])
  if (large) {
    for (let i = 4; i < 119; i++)
      copyFileSync(
        i % 2 ? photo : input + '/landscape.png',
        input + '/still ' + i + (i % 2 ? '.jpg' : '.png'),
      )
    for (let i = 3; i < 41; i++) copyFileSync(video, input + '/video ' + i + '.mov')
  }
}
let child, session
const endpoint = 'http://127.0.0.1:43871/v1'
async function api(op, values = {}, key = session) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ op, ...values }),
  })
  const value = await res.json()
  if (!res.ok) throw Error(value.error || String(res.status))
  return value
}
async function start(extra = []) {
  const began = performance.now()
  child = spawn(
    'dist/companion/motionkit',
    ['--input', input, '--output', output, '--state', state, ...extra],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const [line] = await Promise.race([
    once(createInterface({ input: child.stdout }), 'line'),
    once(child, 'exit').then(() => {
      throw Error('Companion startup failed')
    }),
  ])
  session = line.split(': ')[1]
  assert.equal(session.length, 72)
  console.log('startup ms', Math.round(performance.now() - began))
}
async function stop() {
  if (child?.exitCode === null && !child.signalCode) {
    const end = once(child, 'exit')
    child.kill()
    await end
  }
}
async function waitFor(done, limit = 60000) {
  const began = performance.now()
  while (performance.now() - began < limit) {
    const jobs = (await api('status')).ledger.jobs
    if (done(jobs)) return jobs
    await delay(100)
  }
  throw Error('Queue timeout')
}
const allDone = (jobs) =>
  jobs.every((j) => !['Queued', 'Running', 'Cancelling', 'Preparing'].includes(j.state))
async function queue(task, ids, extra = {}) {
  return (await api('queue', { task, ids: ids.join(','), ...extra })).ledger.jobs.at(-1)
}
function verified(job) {
  assert.equal(job.state, 'Completed', job.name + ' ' + job.detail)
  if (job.result.path) assert.ok(statSync(job.result.path).size > 0)
  return job.result
}
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const large = process.argv.includes('--workload')
try {
  fixtures(large)
  const originals = [hash(video), hash(photo)]
  await start()
  const status = await api('status')
  assert.ok(status.tools.length === 3 && status.tools.every((t) => t.available))
  await assert.rejects(api('status', {}, 'bad'), /Pair/)
  await assert.rejects(api('queue', { task: 'Convert', ids: '../bad' }))
  await assert.rejects(api('queue', { task: 'Convert', ids: 'x', command: 'pwd' }))
  await assert.rejects(api('queue', { task: 'Copy', folder: '../bad' }))
  for (const url of [
    'file:///etc/hosts',
    'https://youtube.com.bad/watch?v=abcdefghi12',
    'https://youtu.be/abcdefghi12?list=bad',
    'https://youtube.com/watch?v=x',
  ])
    await assert.rejects(api('queue', { task: 'Download', rights: 'yes', url }))
  await assert.rejects(api('queue', { task: 'Metadata', url: 'https://youtu.be/abcdefghi12' }))
  console.log('PASS tools, authentication, schema, rights, URLs and paths')
  symlinkSync(video, input + '/alias.mov')
  const files = (await api('list')).assets
  assert.equal(files.length, large ? 160 : 7)
  const id = files.find((a) => a.path === video).id,
    pid = files.find((a) => a.path === photo).id
  if (process.argv.includes('--audio')) {
    for (const minutes of [60, 120]) {
      const path = input + '/trial' + minutes + '.flac'
      ff(['-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', String(minutes * 60), path])
      const source = (await api('list')).assets.find((a) => a.path === path).id
      const original = hash(path)
      const submit = () => queue('Dialogue', [source], { roles: 'dialogue' })
      const run = await submit()
      await waitFor((j) => j.at(-1).progress > 0)
      const cancel = performance.now()
      await api('cancel', { id: run.id })
      assert.equal((await waitFor(allDone)).at(-1).state, 'Cancelled')
      console.log('cancel ms', Math.round(performance.now() - cancel))
      const startTime = performance.now()
      await submit()
      let peak = 0,
        progress = 0
      const job = (
        await waitFor((jobs) => {
          peak = Math.max(peak, +execFileSync('/bin/ps', ['-p', String(child.pid), '-o', 'rss=']).toString())
          if (jobs.at(-1).progress > 0) progress++
          return allDone(jobs)
        }, 180000)
      ).at(-1)
      const result = verified(job)
      assert.deepEqual(JSON.parse(result.gaps), [[0, minutes * 60 * 16000]])
      assert.equal(hash(path), original)
      const seconds = (performance.now() - startTime) / 1000
      const restarted = performance.now()
      await stop()
      await start()
      const resumed = (await api('status')).ledger.jobs.at(-1)
      assert.equal(resumed.id, job.id)
      assert.deepEqual(resumed.result, result)
      console.log('summary restart ms', Math.round(performance.now() - restarted))
      console.log({
        minutes,
        seconds,
        rtf: seconds / (minutes * 60),
        peakKiB: peak,
        progress,
        outputFiles: readdirSync(output).length,
      })
    }
  } else if(process.argv.includes('--interaction')){
    const path=input+'/interaction.mp4'
    ff(['-f','lavfi','-i','color=black:s=1280x720:r=1/60:d=7200','-c:v','libx264','-an',path])
    const asset=(await api('list')).assets.find(a=>a.path===path)
    let job
    try {
      await (await import('./interactions.mjs')).measure(async()=>{
        job=await queue('Convert',[asset.id],{fps:'60',format:'MP4 H.264',bitrate:'256'})
        await waitFor(jobs=>jobs.some(j=>j.id===job.id&&j.state==='Running'))
      },async()=>job?(await api('status')).ledger.jobs.find(j=>j.id===job.id)?.state==='Running':false)
    }finally{if(job){await api('cancel',{id:job.id});await waitFor(allDone)}}
  } else if (process.argv.includes('--browser')) {
    await (await import('./media-browser.mjs')).testDock(session,()=>{
      const path=input+'/transient-check.wav'
      ff(['-f','lavfi','-i',"aevalsrc='if(lt(mod(t,0.5),0.01),0.8*sin(6000*t),0)':s=16000:d=4",path])
      return path
    })
  } else if (process.argv.includes('--serve')) {
    process.stdout.write('QA ' + session + '\n')
    await once(process, 'SIGTERM')
    process.exitCode = 0
  } else {
    if (large) {
      const metrics = () =>
        execFileSync('/bin/ps', ['-p', String(child.pid), '-o', 'rss=,time='])
          .toString()
          .trim()
      const first = metrics()
      await delay(2000)
      console.log('idle RSS KiB, CPU cumulative over 2s', first, metrics(), 'thermal', status.thermal)
    }
    for (const [ext, number] of [
      ['photos', large ? 119 : 4],
      ['videos', large ? 41 : 3],
    ]) {
      const ids = files
        .filter((a) => /\.(png|heic|jpg)$/.test(a.path) === (ext === 'photos'))
        .map((a) => a.id)
      assert.equal(ids.length, number)
      const start = performance.now()
      await queue('Analyse', ids, { samples: '3' })
      const jobs = (await waitFor(allDone, 180000)).slice(-ids.length)
      for (const j of jobs) verified(j)
      console.log(
        'PASS',
        ext,
        ids.length,
        'wall ms',
        Math.round(performance.now() - start),
        'job ms',
        jobs.reduce((n, j) => j.ms + n, 0),
      )
      if (large)
        console.log(
          'RSS KiB',
          execFileSync('/bin/ps', ['-p', String(child.pid), '-o', 'rss='])
            .toString()
            .trim(),
          'thermal',
          (await api('status')).thermal,
          'cache bytes',
          readdirSync(state + '/thumbs').reduce((n, p) => n + statSync(state + '/thumbs/' + p).size, 0),
        )
      if (ext === 'photos') {
        assert.ok(jobs.some((j) => j.result.group === 'Possible duplicate'))
        assert.ok((await api('thumb', { id: pid })).image.length > 50)
      } else {
        assert.ok(jobs.some((j) => j.result.vfr === 'possible'))
        assert.ok(jobs.some((j) => j.result.reason.includes('black')))
      }
    }
    await api('review', { id: pid, decision: 'Accept', category: '01 Opening' })
    const list = await api('export', { name: 'পছন্দ' })
    assert.equal(JSON.parse(readFileSync(list.path))[0].path, photo)
    await assert.rejects(api('export', { name: 'পছন্দ' }))
    await queue('Copy', [pid], { folder: '01 Opening' })
    assert.equal(hash(verified((await waitFor(allDone)).at(-1)).path), originals[1])
    await queue('Copy', [pid], { folder: '01 Opening' })
    assert.equal((await waitFor(allDone)).at(-1).state, 'Failed')
    console.log('PASS original filename copy, selections and overwrite prevention')
    for (const format of ['MP4 H.264', 'MP4 HEVC', 'ProRes LT', 'ProRes 422', 'MOV Remux', 'ProRes Proxy']) {
      const proxy = format === 'ProRes Proxy'
      const options = {
        format,
        name: format,
        ...(format.includes('Remux')
          ? {}
          : proxy
            ? { resolution: '90' }
            : { resolution: '90', from: '0.1', to: '1.6', fps: '25' }),
      }
      await queue(proxy ? 'Proxy' : 'Convert', [id], options)
      const job = (await waitFor(allDone)).at(-1)
      const r = verified(job)
      console.log(
        'PASS',
        format,
        r.engine,
        r.codec,
        r.width + 'x' + r.height,
        job.ms + ' ms',
        statSync(r.path).size + ' bytes',
      )
      if (proxy) {
        assert.ok(Math.abs(+r.duration - 2) < 0.1)
        assert.equal(r.timecode, '00:00:01:00')
        await queue('Proxy', [id], options)
        assert.ok(verified((await waitFor(allDone)).at(-1)).reuse)
      }
    }
    const vfr = files.find((a) => a.path.endsWith('variable.mp4')).id
    await api('profile', { name: 'Eco', cache: '16' })
    await queue('Convert', [vfr], { format: 'MP4 H.264', fps: '30', name: 'CFR' })
    const cfr = verified((await waitFor(allDone)).at(-1))
    assert.equal(cfr.engine, 'CPU')
    assert.equal(+cfr.fps, 30)
    await api('profile', { name: 'Performance', cache: '32' })
    await queue('Analyse', [pid])
    verified((await waitFor(allDone)).at(-1))
    console.log('PASS Eco CPU VFR to CFR and Performance scan')
    writeFileSync(input + '/corrupt.mov', 'bad')
    const broken = (await api('list')).assets.find((a) => a.path.endsWith('corrupt.mov'))
    await queue('Convert', [broken.id])
    let failed = (await waitFor(allDone)).at(-1)
    assert.equal(failed.state, 'Failed')
    for (let i = 0; i < 3; i++) {
      await api('retry', { id: failed.id })
      await waitFor(allDone)
    }
    await assert.rejects(api('retry', { id: failed.id }))
    renameSync(input, input + ' gone')
    await assert.rejects(queue('Convert', [id]))
    assert.ok((await api('doctor')).findings.some((s) => s.includes('disconnected')))
    renameSync(input + ' gone', input)
    console.log('PASS corrupt media, bounded retry and drive disconnection')
    const run = await queue('Analyse', [id], { samples: '12' })
    await assert.rejects(queue('Analyse', [id], { samples: '12' }))
    const queued = await queue('Analyse', [pid], { samples: '6' })
    await api('cancel', { id: queued.id })
    const before = performance.now()
    await api('cancel', { id: run.id })
    const cancelled = await waitFor(allDone)
    assert.ok(cancelled.slice(-2).every((j) => j.state === 'Cancelled'))
    console.log('PASS cancellation ms', Math.round(performance.now() - before))
    for (const bpm of [90, 120]) {
      const stem = input + '/clicks' + bpm + '.wav'
      ff([
        '-f',
        'lavfi',
        '-i',
        "aevalsrc='if(lt(mod(t," + 60 / bpm + "),0.01),0.8*sin(6000*t),0)':s=16000:d=8",
        stem,
      ])
      const source = (await api('list')).assets.find((a) => a.path === stem).id
      await api('queue', bpm===120?{task:'Music',ids:source,roles:'auto'}:audioJob('Music', source, ['music']))
      const hits = JSON.parse(verified((await waitFor(allDone)).at(-1)).hits)
      assert.equal(hits.length, (8 * bpm) / 60)
      assert.ok(hits.every(([sample], i) => Math.abs(sample / 16000 - (60 * i) / bpm) < 1 / 60))
      console.log('PASS', bpm, hits.length, 'onsets within one 60 fps frame')
    }
    const soft = input + '/quiet-hats.wav'
    ff(['-f','lavfi','-i',
      "aevalsrc='if(lt(mod(t,0.25),0.01),if(lt(mod(t,0.5),0.1),0.7,0.012)*sin(6000*t),0)':s=16000:d=2",soft])
    const stemId=(await api('list')).assets.find(a=>a.path===soft).id
    await api('queue',audioJob('Music',stemId,['music']))
    const softJob=(await waitFor(allDone)).at(-1)
    verified(softJob)
    const softHits=beatSamples(softJob,75,110,false,false)
    assert.deepEqual(softHits,[0,4000,8000,12000,16000,20000,24000,28000])
    console.log('PASS quiet hats between loud clicks')
    const audio = input + '/dialogue.wav'
    ff([
      '-f',
      'lavfi',
      '-i',
      "aevalsrc='if(between(t,1,2),0.1*sin(2000*t),0)|if(between(t,1,2),-0.1*sin(2000*t),if(between(t,3,4),0.1*sin(2000*t),0))':s=16000:d=5",
      audio,
    ])
    const aid = (await api('list')).assets.find((a) => a.path === audio).id
    await assert.rejects(queue('Dialogue', [aid], { roles: 'music' }))
    await queue('Dialogue', [aid], { roles: 'dialogue' })
    assert.equal((await waitFor(allDone)).at(-1).state, 'Failed')
    await api('queue', audioJob('Dialogue', aid, ['dialogue', 'dialogue']))
    const summary = verified((await waitFor(allDone)).at(-1))
    assert.deepEqual(JSON.parse(summary.gaps), [
      [0, 16000],
      [32160, 48000],
      [64160, 80000],
    ])
    await queue('Dialogue', [aid], { roles: 'dialogue,music' })
    const excluded = verified((await waitFor(allDone)).at(-1))
    assert.deepEqual(JSON.parse(excluded.gaps), [
      [0, 16000],
      [32160, 80000],
    ])
    await queue('Dialogue', [id], { roles: 'dialogue' })
    assert.equal((await waitFor(allDone)).at(-1).state, 'Failed')
    console.log('PASS anti-phase dialogue, active second mic, leading and trailing silence')
    await queue('Analyse', [id], { samples: '6' })
    const recoveryStart = performance.now()
    await stop()
    await start()
    const interrupted = (await api('status')).ledger.jobs.at(-1)
    assert.equal(interrupted.state, 'Interrupted')
    await api('list')
    await api('retry', { id: interrupted.id })
    verified((await waitFor(allDone)).at(-1))
    console.log('restart through retry ms', Math.round(performance.now() - recoveryStart))
    await api('clear')
    await assert.rejects(api('thumb', { id: pid }))
    assert.deepEqual([hash(video), hash(photo)], originals)
    console.log('PASS recovery, cache clearing and unchanged original hashes')
    await stop()
    for (const tool of ['ffprobe', 'yt-dlp']) {
      copyFileSync('tests/offline-tool.cjs', root + '/' + tool)
      chmodSync(root + '/' + tool, 0o700)
    }
    await start(['--ffprobe', root + '/ffprobe', '--yt-dlp', root + '/yt-dlp'])
    const online = { url: 'https://youtu.be/fixture1234', rights: 'yes' }
    await queue('Metadata', [], online)
    const listing = verified((await waitFor(allDone)).at(-1))
    assert.equal(listing.choices, '720p H.264 + AAC')
    await queue('Metadata', [], { ...online, url: 'https://youtu.be/music123456' })
    assert.match((await waitFor(allDone)).at(-1).detail, /non-music/)
    await queue('Download', [], { ...online, format: listing.choices, from: '1', to: '3' })
    const absent = (await waitFor(allDone)).at(-1)
    assert.equal(absent.state, 'Failed')
    assert.match(absent.detail, /differ|missing|exist|read|opened|file/i)
    copyFileSync(video, input + '/invalid.mov')
    const malformed = (await api('list')).assets.find((a) => a.path.endsWith('/invalid.mov'))
    await queue('Convert', [malformed.id])
    assert.match((await waitFor(allDone)).at(-1).detail, /Invalid stream metadata/)
    await queue('Convert', [id], { format: 'ProRes 422', name: 'large' })
    assert.match((await waitFor(allDone)).at(-1).detail, /Insufficient space/)
    console.log(
      'PASS offline metadata, DRM and music rejection, arguments, absent output, invalid stream metadata and insufficient space',
    )
    await stop()
    writeFileSync(state + '/' + readdirSync(state).find((s) => s.endsWith('.json')), '{broken')
    await start(['--ffmpeg', '/missing/ffmpeg'])
    const degraded = await api('status')
    assert.match(degraded.warning, /Unreadable/)
    assert.equal(degraded.tools[0].available, false)
    console.log('PASS corrupt history and missing executable')
  }
} finally {
  await stop()
  rmSync(root, { recursive: true, force: true })
}
