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
export function detect(cep?: CEP, packaged = false) {
  if (!cep) return packaged ? 'Host unavailable' : 'Preview'
  try {
    const env = JSON.parse(cep.getHostEnvironment())
    if (env.appId !== 'AEFT' || typeof cep.evalScript !== 'function') return 'Host unavailable'
    return /^26\.(?:[5-9])(?:\.|$)/.test(env.appVersion) ? 'Connected' : 'Unsupported version'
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
}
type Snapshot = ProjectContext & { token: string; version: string; curve?: number[]; time?: number }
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
  busy = false
  cancel = false
  message = ''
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
  async service(op: 'import' | 'marker' | 'doctor' | 'bin', value = '') {
    if (this.busy || !this.context.token || !this.context.name)
      throw Error('Refresh the active AE project first')
    this.busy = true
    this.draw()
    try {
      this.message = await this.send(undefined, undefined, [op, value])
      return this.message
    } catch (e) {
      this.context = empty()
      this.message = String(e) + ' · Check Adobe and refresh'
      throw e
    } finally {
      this.busy = false
      this.draw()
    }
  }
  private async send(a?: Action, out?: Output, service?: string[]) {
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const command = a?.id || service?.[0] || 'inspect'
    const script = packet([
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
          ]
        : []),
    ])
    const started = performance.now()
    const timer = setTimeout(() => {
      this.message = 'Still waiting for Adobe. Do not retry.'
      this.draw()
    }, 10000)
    try {
      const raw = await new Promise<string>((resolve) => this.cep!.evalScript(script, resolve))
      if (!raw || raw === 'EvalScript error.')
        throw Error('Bridge unavailable. Check the installed JSX and reload the extension')
      const r = JSON.parse(raw)
      if (r.id !== id || r.command !== command || typeof r.summary !== 'string')
        throw Error('Unexpected host reply. Inspect the project before retrying')
      if (r.status !== 'ok') throw Error(r.error || 'Adobe rejected the request')
      const ctx: Snapshot = r.context
      if (
        !ctx ||
        typeof ctx.name !== 'string' ||
        typeof ctx.token !== 'string' ||
        !/^26\.[5-9]/.test(ctx.version) ||
        !ctx.token ||
        !Number.isInteger(ctx.selection?.layers) ||
        !Number.isInteger(ctx.selection?.keys)
      )
        throw Error('Invalid After Effects context. Refresh')
      this.context = ctx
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
    const status = detect(this.cep, true)
    if (status !== 'Connected') {
      this.state = status === 'Preview' ? 'Host unavailable' : status
      this.context = empty()
      this.message = 'Load in After Effects 26.5–26.9 via CEP'
      this.draw()
      return
    }
    let results: string[] = []
    try {
      const steps = structuredClone(actions || [])
      if (actions) {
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
        results.push(await this.send(step, outputs[done]))
        done++
      }
      this.state = !this.context.name
        ? 'No active project'
        : !this.context.comp
          ? 'No active composition'
          : this.context.issue
            ? 'Invalid selection'
            : 'Connected'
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
      this.state = /permission|denied/i.test(message)
        ? 'Missing permission'
        : /select|locked|expression/i.test(message)
          ? 'Invalid selection'
          : 'Error'
      this.message =
        (actions ? done + ' completed · ' : '') +
        message +
        ' · Inspect changes, undo affected steps if needed, then refresh'
    } finally {
      this.busy = false
      this.draw()
    }
  }
}
