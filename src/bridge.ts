import type { Action, HostAdapter, ProjectContext } from './contracts.ts'
import { byId, plan } from './core.ts'
import { gate } from './capabilities.ts'

export interface CEP {
  getHostEnvironment(): string
  evalScript(script: string, callback: (value: string) => void): void
}
export type Connection =
  | 'Connected'
  | 'Disconnected'
  | 'Initialising'
  | 'Host unavailable'
  | 'Unsupported version'
  | 'Missing permission'
  | 'No active project'
  | 'No active composition'
  | 'No active sequence'
  | 'Invalid selection'
  | 'Processing'
  | 'Error'
import { aeVersion, candidate } from './ae-version.ts'
export function detect(cep?: CEP, packaged = false) {
  if (!cep) return packaged ? 'Host unavailable' : 'Preview'
  try {
    const env = JSON.parse(cep.getHostEnvironment())
    if (env.appId !== 'AEFT' || typeof cep.evalScript !== 'function') return 'Host unavailable'
    return !aeVersion(env.appVersion).reason ? 'Connected' : 'Unsupported version'
  } catch {
    return 'Disconnected'
  }
}
export type Output = {
  width: number
  height: number
  quality: string
  photos: number[][]
  units: string[][]
  placement?: number
}
type Span = {id:number; name:string; index:number; start:number; end:number; offset:number; protectedLayer:boolean}
type Snapshot = ProjectContext & { token: string; version: string; curve?: number[]; time?: number; audioPath?: string; audioIssue?: string; audioSize?: number; audioDuration?: number; spans?: Span[]; effects?: {matchName:string;version:string;displayName?:string}[] }
const empty = (): Snapshot => ({
  name: '',
  version: '',
  token: '',
  selection: { layers: 0, keys: 0, clips: 0 },
})
// One URI-escaped scalar per field. No JSON/eval dependency in the ES3 engine.
export function packet(values: (string | number)[]) {
  const data = values
    .map((x) =>
      encodeURIComponent(String(x)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)),
    )
    .join('|')
  if (data.length > 180000) throw Error('Request too large. Reduce the text or photo count')
  return 'KyzennMotionKit.dispatch("' + data + '")'
}
export class AfterEffects implements HostAdapter {
  capabilities = { host: 'AE' as const, preview: false, projectWrites: true, undo: true, media: false }
  context = empty()
  state: Connection = 'Initialising'
  environment = aeVersion('')
  runtime = aeVersion('')
  build = ''
  busy = false
  cancel = false
  message = ''
  lastSyncAt = 0
  private syncPromise: Promise<boolean> | null = null
  readonly cep: CEP | undefined
  readonly draw: () => void
  constructor(cep: CEP | undefined, draw: () => void) {
    this.cep = cep
    this.draw = draw
  }
  reason(c: ReturnType<typeof byId>) {
    if (this.busy) return 'Wait for After Effects'
    return !this.context.token ? this.message || this.state : gate(c, 'AE', this.context)
  }
  review(p: ReturnType<typeof plan>) {
    return {
      status: 'blocked' as const,
      message: p.validation.errors.join(' · ') || 'Review before applying',
    }
  }
  private syncState() {
    this.state = !this.context.name
      ? 'No active project'
      : !this.context.comp
        ? 'No active composition'
        : this.context.issue
          ? 'Invalid selection'
          : 'Connected'
  }
  get writing() { return this.busy && !this.syncPromise }
  async sync(maxAgeMs = 0): Promise<boolean> {
    if (!this.cep) return false
    if (this.syncPromise) return this.syncPromise
    if (this.busy) return false
    if (maxAgeMs > 0 && this.context.token && performance.now() - this.lastSyncAt < maxAgeMs)
      return true
    const status = detect(this.cep, true)
    try { this.environment = aeVersion(JSON.parse(this.cep.getHostEnvironment()).appVersion) }
    catch { this.environment = aeVersion('') }
    if (status !== 'Connected') return false
    this.busy = true
    const task = (async () => {
      try {
        await this.send()
        this.syncState()
        this.message = this.context.issue || ''
        return true
      } catch (e) {
        this.context = empty()
        const message = e instanceof Error ? e.message : String(e)
        this.state = message.startsWith('Unsupported After Effects version')
          ? 'Unsupported version'
          : /permission|denied/i.test(message)
            ? 'Missing permission'
            : 'Error'
        this.message = message
        return false
      } finally {
        this.busy = false
        this.syncPromise = null
      }
    })()
    this.syncPromise = task
    return task
  }
  async service(op: 'parameters' | 'studio' | 'structure' | 'beats' | 'import' | 'marker' | 'doctor' | 'bin' | 'treatment' | 'palette' | 'trimGroup' | 'trimEach' | 'unpack', value = '', synced = false) {
    if (this.busy || !this.context.token || !this.context.name)
      throw Error('Refresh the active AE project first')
    this.busy = true
    this.draw()
    let sent=false
    try {
      if(!synced && (op==='studio'||op==='structure')){
        const before=this.context
        await this.send()
        // A fresh CTI is intentional. A different selection or project requires review.
        const target=(token:string)=>token.split('/').filter((_,i)=>i!==3).join('/')
        if(target(before.token)!==target(this.context.token))throw Error('Project or selection changed. Refresh')
      }
      sent=true
      this.message = await this.send(undefined, undefined, [op, value])
      this.syncState()
      return this.message
    } catch (e) {
      this.context = empty()
      this.message = String(e) + (!sent||op==='doctor'||op==='parameters'?' · Refresh':' · Inspect changes, Undo if needed, then refresh')
      this.state = 'Error'
      throw e
    } finally {
      this.busy = false
      this.draw()
    }
  }
  private async send(a?: Action, out?: Output, service?: string[]) {
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const command = a?.id || service?.[0] || 'inspect'
    const request = packet([
      id,
      command,
      this.context.token,
      ...(service ? [service[1]] : []),
      ...(a ? Object.keys(byId(command).fields).map((k) => a.params[k]) : []),
      ...(out
        ? [
            out.width,
            out.height,
            out.quality,
            out.photos.length,
            ...out.photos.flat(),
            out.units.length,
            ...out.units.flatMap((u) => [u.length, ...u]),
            ...(out.placement ? [out.placement] : []),
          ]
        : []),
    ])
    // Diagnose in the same engine and round trip as the read-only inspection.
    const script = command === 'inspect'
      ? "(function(){if(typeof KyzennMotionKit==='undefined')return 'MK_NAMESPACE';" +
        "if(!KyzennMotionKit || typeof KyzennMotionKit.dispatch!=='function')return 'MK_DISPATCH';" +
        "if(KyzennMotionKit.version!=='0.3.0'||KyzennMotionKit.build!=='" + candidate + "')return 'MK_VERSION';" +
        "try{return " + request + "}catch(e){return 'MK_EXCEPTION'}})()"
      : request
    const started = performance.now()
    let timer:ReturnType<typeof setTimeout>|undefined
    try {
      const raw = await new Promise<string>((resolve,reject) => {
        timer=setTimeout(()=>reject(Error(command==='inspect'?'No inspection reply. Refresh':'No reply. Adobe may still be working. Do not replay')),command==='inspect'?5000:30000)
        try {
          this.cep!.evalScript(script,resolve)
        } catch {
          reject(Error('CEP evalScript invocation failed'))
        }
      })
      if (raw == null || raw === '') throw Error('Empty evalScript reply')
      if (raw === 'EvalScript error.') throw Error('CEP could not evaluate the JSX request')
      if (raw === 'MK_NAMESPACE') throw Error('JSX namespace missing in the CEP scripting engine')
      if (raw === 'MK_DISPATCH') throw Error('JSX namespace loaded without dispatch')
      if (raw === 'MK_VERSION') throw Error('Panel and JSX versions differ. Reload the complete CEP folder')
      if (raw === 'MK_EXCEPTION') throw Error('JSX dispatcher threw during inspection')
      if(typeof raw!=='string'||raw.length>1000000)throw Error('Invalid host response')
      let r
      try {r=JSON.parse(raw)}catch{throw Error('Unreadable host response')}

      if (!r || r.id !== id || r.command !== command || typeof r.summary !== 'string')
        throw Error('Unexpected host reply. Inspect the project before retrying')
      if (command === 'inspect') {
        this.runtime = aeVersion(r.runtime ?? r.context?.version)
        this.build = String(r.build || '')
        if (r.runtime !== undefined && this.runtime.reason)
          throw Error('Unsupported After Effects version · JSX · ' + this.runtime.reason)
        if (this.environment.reason)
          throw Error('Unsupported After Effects version · CEP · ' + this.environment.reason)
      }
      if (r.status !== 'ok') {
        if (r.error === 'Error: Unsupported After Effects version') throw Error('Unsupported After Effects version')
        if (command === 'inspect') throw Error('Dispatcher rejected inspection')
        throw Error(typeof r.error === 'string' ? r.error.slice(0,240) : 'Adobe rejected the request')
      }
      const ctx: Snapshot = r.context
      if (
        !ctx ||
        typeof ctx.name !== 'string' ||
        typeof ctx.token !== 'string' ||
        aeVersion(ctx.version).reason ||
        !ctx.token ||
        (ctx.issue !== undefined && typeof ctx.issue !== 'string') ||
        (ctx.photos !== undefined && (!Array.isArray(ctx.photos) || ctx.photos.length > 64 ||
          ctx.photos.some(p => !p || !Number.isSafeInteger(p.id) || typeof p.name !== 'string' ||
            ![p.width,p.height].every(v => Number.isFinite(v) && v>0)))) ||
        !Number.isInteger(ctx.selection?.layers) ||
        !Number.isInteger(ctx.selection?.keys) || ctx.selection.layers<0 ||ctx.selection.keys<0 ||
        (ctx.audioIssue!==undefined && (typeof ctx.audioIssue!=='string'||ctx.audioIssue.length>256)) ||
        (ctx.audioSize!==undefined && (!Number.isSafeInteger(ctx.audioSize)||ctx.audioSize<0)) ||
        (ctx.audioDuration!==undefined && (!Number.isFinite(ctx.audioDuration)||ctx.audioDuration<0)) ||
        (ctx.audioPath!==undefined && (typeof ctx.audioPath!=='string'||ctx.audioPath.length>4096)) ||
        (ctx.time!==undefined&&!Number.isFinite(ctx.time)) ||
        (ctx.comp && (typeof ctx.comp.name!=='string'||![ctx.comp.fps,ctx.comp.duration,ctx.comp.width,ctx.comp.height].every(n=>Number.isFinite(n)&&n>0)))||
        (ctx.spans!==undefined && (!Array.isArray(ctx.spans)||ctx.spans.length>64||ctx.spans.some(l=>!l||typeof l.name!=='string'||![l.id,l.start,l.end,l.offset,l.index].every(Number.isSafeInteger))))||
        (ctx.effects!==undefined&&(!Array.isArray(ctx.effects)||ctx.effects.length>512||ctx.effects.some(e=>!e||typeof e.matchName!=='string'||e.matchName.length>160||typeof e.version!=='string'||e.version.length>64||(e.displayName!==undefined&&(typeof e.displayName!=='string'||e.displayName.length>160)))))||
        (ctx.curve!==undefined&&(!Array.isArray(ctx.curve)||ctx.curve.length!==4||!ctx.curve.every((n,i)=>Number.isFinite(n)&&(i%2?n>=-1&&n<=2:n>=0&&n<=1))))
      )
        throw Error('Invalid After Effects context. Refresh')
      if (ctx.effects === undefined) ctx.effects = this.context.effects
      this.context = ctx
      this.lastSyncAt = performance.now()
      return Number.isFinite(r.hostMs)
        ? r.summary +
            ' · ' +
            r.hostMs +
            ' ms host / ' +
            Math.round(performance.now() - started) +
            ' ms total'
        : (r.summary as string)
    } finally {
      clearTimeout(timer)
    }
  }
  async run(actions?: Action[], prepare?: (a: Action) => Output) {
    if (this.busy) return
    let done = 0
    let attemptedWrite = false
    const status = detect(this.cep, true)
    try { this.environment = aeVersion(JSON.parse(this.cep!.getHostEnvironment()).appVersion) }
    catch { this.environment = aeVersion('') }
    if (!actions) { this.runtime = aeVersion(''); this.build = '' }
    if (status !== 'Connected' && !(status === 'Unsupported version' && !actions)) {
      this.state = status === 'Preview' ? 'Host unavailable' : status
      this.context = empty()
      this.message = !this.cep ? 'CEP runtime absent' : status === 'Unsupported version' ? 'Requires After Effects 26.5–26.9' : 'AE CEP environment unavailable'
      this.draw()
      return
    }
    let results: string[] = []
    try {
      const steps = structuredClone(actions || [])
      if (actions) {
        if(!this.context.token)throw Error('Refresh the active AE project before applying')
        const p = plan(steps, this)
        if (!p.validation.valid) throw Error(p.validation.errors.join(' · '))
        if (steps.length > 1 && steps.some((a) => a.id === 'motion.precompose'))
          throw Error('Run Precompose separately because it replaces the selection')
      }
      const outputs = steps.map((a) => prepare!(a))
      if (outputs.reduce((n, o) => n + o.photos.length + o.units.length, 0) > 128)
        throw Error('Split this workflow into smaller batches')
      this.cancel = false
      this.busy = true
      this.state = actions ? 'Processing' : 'Initialising'
      this.message = ''
      this.draw()
      if (!actions) await this.send()
      for (const step of steps) {
        if (this.cancel) break
        const reason = gate(byId(step.id), 'AE', this.context)
        if (reason) throw Error(reason)
        this.message = 'Step ' + (done + 1) + ' / ' + steps.length + ' · ' + byId(step.id).name
        this.draw()
        attemptedWrite = true
        results.push(await this.send(step, outputs[done]))
        done++
      }
      this.syncState()
      this.message = actions
        ? (done < steps.length ? 'Stopped · ' : '') +
          done +
          '/' +
          steps.length +
          ' · ' +
          results.join(' · ')
        : this.context.issue || ''
    } catch (e) {
      this.context = empty()
      const message = e instanceof Error ? e.message : String(e)
      this.state = message.startsWith('Unsupported After Effects version') ? 'Unsupported version' : /permission|denied/i.test(message)
        ? 'Missing permission'
        : /select|locked|expression/i.test(message)
          ? 'Invalid selection'
          : 'Error'
      this.message =
        (actions ? done + ' completed · ' : '') +
        message + (attemptedWrite ? ' · Inspect changes, undo affected steps if needed, then refresh' : '')
    } finally {
      this.busy = false
      this.draw()
    }
  }
}
