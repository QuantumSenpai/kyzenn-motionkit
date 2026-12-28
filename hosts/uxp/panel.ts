import { shortcuts } from './shortcuts.ts'
import { reviewPanel } from './review.ts'
import { audioJob, request, running, accepted, type Session, type FileEntry } from '../../src/companion.ts'
import { capability } from '../../src/capabilities.ts'
import { inspect, importVerified, createBin, importMedia, addMarker, beatMarkers, assemble } from './premiere.ts'
import { commands, named, reels } from '../../src/core.ts'
import { beats, suggest } from '../../src/planner.ts'
declare const require: (id: string) => Record<string, any>
let style = 0,
  total = 12
function display() {
  const box = document.getElementById('plan')!
  document.getElementById('title')!.textContent = reels[style] + ' · ' + total + ' s'
  box.textContent = ''
  suggest(6, total, style).forEach((n, i) => {
    const label = document.createElement('div')
    label.textContent = beats[i] + ' · ' + n + ' s'
    const bar = document.createElement('div')
    bar.className = 'bar'
    bar.style.width = Math.min(100, (n / total) * 300) + '%'
    box.appendChild(label)
    box.appendChild(bar)
  })
}
document.getElementById('style')!.addEventListener('click', () => {
  style = (style + 1) % reels.length
  display()
})
document.getElementById('length')!.addEventListener('click', () => {
  total = total === 12 ? 30 : 12
  display()
})

display()

const el = (id: string) => document.getElementById(id)!
const modes = ['Cuts', 'Rotate', 'Animate', 'Trim', 'Randomise']
let mediaBusy=false
let mode = 0,
  busy = false,
  signature = ''
const uxp = require('uxp')
let api: Record<string, any>
try {
  api = require('premierepro')
} catch {
  api = {}
}
const reviews=reviewPanel(uxp.storage?.localFileSystem,async()=>{
  if(!signature||!api.Markers)return null
  const s=await inspect(api)
  if(!s?.sequence||s.signature!==signature)return null
  const marks=(await api.Markers.getMarkers(s.sequence)).getMarkers()
  if(marks.length>10000)throw Error('Too many markers to inspect')
  return marks.map((m:Record<string,any>)=>String(m.getStart().ticks))
},async(ticks,frame)=>{
  if(busy || mediaBusy || connection() || !signature)throw Error('Refresh the active sequence first')
  busy=true
  try {
    const s=await inspect(api)
    if(!s?.sequence || s.signature!==signature)throw Error('Sequence changed. Refresh and preview again')
    const rate=(await s.sequence.getSettings()).getVideoFrameRate()
    if(String(rate.ticksPerFrame)!==String(frame))throw Error('Match review fps to the sequence')
    return (await beatMarkers(api,s,ticks,'music-'+Date.now())).size
  } finally { busy=false }
})
el('applyBeats').addEventListener('click',()=>void reviews.act('Add markers'))
const routes:Record<string,string>={'Refresh selection':'refresh','New bin':'bin','Import picked files':'import','Comment at playhead':'marker','Stills to new sequence':'assemble','Reveal sequence details':'refresh'}
const sections=['Reels','Media','Review','Commands']
function section(name:string){
  for(const id of sections){
    el(id).style.display=name===id?'block':'none'
    el('tab'+id).setAttribute('aria-pressed',String(name===id))
  }
}
for(const id of sections){
  const b=document.createElement('sp-button');b.id='tab'+id;b.textContent=id
  b.addEventListener('click',()=>section(id));el('sections').appendChild(b)
}
section('Reels')
let sequenceReady=false
function commandsView(){
  const available=reviews.targets()
  if(signature)available.add('project')
  if(sequenceReady&&signature)available.add('sequence')
  if(signature&&!el('assemble').hasAttribute('disabled'))available.add('stills')
  for(const [label,id] of Object.entries(routes))if(!el(id).hasAttribute('disabled'))available.add(label)
  const query=(el('search') as HTMLInputElement).value||''
  const box=el('commands');box.textContent=''
  const results=shortcuts(query,available)
  for(const cmd of results.slice(0,query?64:6)){
    const b=document.createElement('sp-button')
    b.textContent=cmd.label+(cmd.reason?' · '+cmd.reason:'')
    if(!cmd.enabled)b.setAttribute('disabled','disabled')
    else b.addEventListener('click',()=>routes[cmd.label]?void run(routes[cmd.label]):void reviews.act(cmd.label).then(commandsView))
    box.appendChild(b)
  }
}
el('search').addEventListener('input',commandsView)
for(const [id,label] of Object.entries({loadWords:'Load timed words',lockWord:'Lock spelling',nextWord:'Next word',closeReview:'Close review'}))
  el(id).addEventListener('click',()=>void reviews.act(label).then(commandsView))
for(const label of ['Previous proposed cut','Next proposed cut','Keep','Shorten','Protect range','Undo review choice','Detect hits','Detect beats','Preview markers','Export decisions','Export caption file']){
  const b=document.createElement('sp-button');b.textContent=label
  b.addEventListener('click',()=>void reviews.act(label));el('reviewActions').appendChild(b)
}
function connection() {
  if (!api.Project || !uxp.host || !/premiere/i.test(uxp.host.name))
    return 'Host unavailable · open in Premiere Pro'
  if (!/^26\./.test(uxp.host.version)) return 'Unsupported version · use Premiere 26'
  return ''
}
function enable(id: string, on: boolean) {
  if (on) el(id).removeAttribute('disabled')
  else el(id).setAttribute('disabled', 'disabled')
}
async function run(action = 'refresh') {
  if (busy||mediaBusy) return
  busy = true
  const started = Date.now()
  el('context').textContent = ''
  const status = el('status'),
    buttons = ['marker', 'bin', 'import', 'assemble']
  buttons.forEach((id) => enable(id, false))
  status.textContent = action === 'refresh' ? 'Initialising' : 'Processing'
  try {
    if(action==='refresh'){signature='';sequenceReady=false}
    const unavailable = connection()
    if (unavailable) {
      status.textContent = unavailable
      return
    }
    let s = await inspect(api)
    if (!s) {
      status.textContent = 'No active project · open a project and refresh'
      return
    }
    if (action !== 'refresh') {
      if (!signature || s.signature !== signature)
        throw Error('Project, sequence, playhead or media changed. Refresh')
      signature = ''
      if (action === 'bin') await createBin(api, s)
      if (action === 'import' && !(await importMedia(api, s, uxp))) action = 'cancelled'
      if (action === 'marker' && s.sequence) await addMarker(api, s)
      if (action === 'assemble') {
        const value = (el('angle') as HTMLInputElement).value
        if (!value?.trim()) throw Error('Enter an angle')
        await assemble(api, s, named(reels[style]).id, modes[mode], Number(value), total)
      }
      s = await inspect(api)
      if (!s) throw Error('Project closed. Check recent changes')
    }
    sequenceReady=!!s.sequence
    signature = s.signature
    el('context').textContent = s.lines.join(' · ')
    status.textContent =
      (s.sequence ? 'Connected' : 'No active sequence') +
      ' · Premiere ' +
      uxp.host.version +
      (action === 'refresh' ? '' : ' · ' + action) +
      ' · ' +
      (Date.now() - started) +
      ' ms total'
    enable('bin', !!s.project.lockedAccess && !!s.project.executeTransaction)
    enable('import', !!s.project.importFiles && !!uxp.storage?.localFileSystem)
    enable('marker', !!s.sequence && !!api.Markers?.getMarkers && !!s.project.lockedAccess)
    enable(
      'assemble',
      !!s.stills.length &&
        !!s.project.createSequenceFromMedia &&
        (mode === 0 || (!!s.project.lockedAccess && !!api.Constants?.TrackItemType)),
    )
  } catch (e) {
    signature = ''
    status.textContent =
      (/denied|permission/i.test(String(e)) ? 'Missing permission' : 'Error') +
      ' · ' +
      String(e) +
      ' · Inspect changes and undo if needed. Refresh before retrying.'
  } finally {
    busy = false
    commandsView()
  }
}
for (const id of ['refresh', 'bin', 'marker', 'import', 'assemble'])
  el(id).addEventListener('click', () => void run(id))
el('mode').addEventListener('click', () => {
  if (busy) return
  mode = (mode + 1) % modes.length
  el('mode').textContent = 'Output · ' + modes[mode]
  void run()
})
el('unsupported').textContent =
  'Unavailable here · use After Effects or a template · ' +
  commands
    .filter((c) => !capability(c, 'Pr').supported)
    .map((c) => c.name)
    .join(', ')
void run()

uxp.entrypoints.setup({
  panels: {
    motionkit: {
      show() {
        display()
        void run()
      },
    },
  },
})

let entries: FileEntry[] = [],
  selected = new Set<string>()
const field = el('sessionKey') as HTMLInputElement
function mediaButton(parent: HTMLElement, title: string, action: () => Promise<Session>) {
  const button = document.createElement('sp-button')
  button.textContent = title
  button.addEventListener('click', () => void media(action))
  parent.appendChild(button)
}
async function media(action: () => Promise<Session>) {
  if (mediaBusy || busy) return
  mediaBusy = true
  const status = el('mediaStatus')
  try {
    const data = await action()
    const controls = el('mediaControls'),
      list = el('jobList')
    controls.textContent = ''
    list.textContent = ''
    status.textContent =
      data.profile +
      ' · ' +
      data.ledger.jobs.filter(running).length +
      ' active · ' +
      data.tools.map((t) => t.name + (t.available ? ' OK' : ' missing')).join(' · ')
    const load = async () => {
      entries = (await request<{ assets: FileEntry[] }>('list')).assets
      selected.clear()
      return request<Session>('status')
    }
    mediaButton(controls, 'Choose media folder', async () => {
      await request('pick', { kind: 'input' })
      return load()
    })
    if (data.input) mediaButton(controls, 'List files', load)
    mediaButton(controls, 'Destination', async () => {
      entries = []
      selected.clear()
      return request('pick', { kind: 'output' })
    })
    const names = document.createElement('div')
    names.textContent = entries.length + ' files · first 32 available here'
    controls.appendChild(names)
    for (const item of entries.slice(0, 32)) {
      const button = document.createElement('sp-button')
      const name = item.path.split('/').pop()!
      const show = () => {
        button.textContent = (selected.has(item.id) ? '✓ ' : '') + name
      }
      show()
      button.addEventListener('click', () => {
        if (selected.has(item.id)) selected.delete(item.id)
        else selected.add(item.id)
        show()
      })
      controls.appendChild(button)
    }
    for (const task of ['Analyse', 'Convert', 'Proxy'])
      mediaButton(
        controls,
        task === 'Convert' ? 'MP4 H.264' : task === 'Proxy' ? '720p ProRes Proxy' : task,
        () =>
          request('queue', {
            task,
            ids: [...selected].join(','),
            format: task === 'Proxy' ? 'ProRes Proxy' : 'MP4 H.264',
            resolution: task === 'Proxy' ? '720' : '0',
          }),
      )
    for(const task of ['Dialogue','Music'] as const)mediaButton(controls,task,async()=>{
      if(selected.size!==1)throw Error('Select one aligned stem')
      const roles=(el('roles') as HTMLInputElement).value.split(',').map(v=>v.trim()) as ('dialogue'|'music')[]
      return request('queue',audioJob(task,[...selected][0],roles))
    })
    const importSet = async (paths: string[], folder = '') => {
      if (!signature) throw Error('Refresh Premiere first')
      const s = await inspect(api)
      if (!s || s.signature !== signature)
        throw Error('Project selection changed. Refresh before importing')
      el('context').textContent = await importVerified(api, s, paths, folder)
    }
    const groups = new Map<string, string[]>()
    for (const file of entries) {
      const decision = data.ledger.reviews[file.id]
      if (!accepted(decision)) continue
      const folder = decision.category || '09 Alternates'
      groups.set(folder, [...(groups.get(folder) || []), file.path])
    }
    for (const [folder, paths] of groups)
      mediaButton(controls, 'Import ' + folder + ' · ' + paths.length, async () => {
        await importSet(paths, folder)
        return request('status')
      })
    for (const job of data.ledger.jobs.slice(-12).reverse()) {
      const row = document.createElement('div')
      row.textContent =
        job.task +
        ' · ' +
        job.name +
        ' · ' +
        job.state +
        ' ' +
        Math.round(job.progress) +
        '% ' +
        job.detail +
        ' ' +
        (job.result.reason || '')
      list.appendChild(row)
      if(job.state==='Completed'&&['Music','Dialogue'].includes(job.task)){
        const b=document.createElement('sp-button');b.textContent='Review '+job.name
        b.addEventListener('click',()=>{try{reviews.open(job);section('Review');commandsView()}catch(e){el('reviewStatus').textContent=String(e)}})
        list.appendChild(b)
      }
      if (running(job)) mediaButton(list, 'Cancel', () => request('cancel', { id: job.id }))
      else if (['Cancelled', 'Interrupted', 'Failed'].includes(job.state))
        mediaButton(list, 'Retry', () => request('retry', { id: job.id }))
      if (job.state === 'Completed' && job.result.path) {
        mediaButton(list, 'Reveal', () => request('reveal', { id: job.id }))
        if (job.task !== 'Proxy')
          mediaButton(list, 'Import output', async () => {
            await importSet([job.result.path])
            return request('status')
          })
      }
    }
  } catch (e) {
    status.textContent = String(e)
  } finally {
    mediaBusy = false
  }
}
el('pair').addEventListener(
  'click',
  () =>
    void media(async () => {
      const token = field.value
      field.value = ''
      entries = []
      selected.clear()
      return request('status', {}, token)
    }),
)
el('rescan').addEventListener('click', () => void media(() => request('status')))
