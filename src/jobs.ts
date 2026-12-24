import type { MediaJob } from './contracts.ts'
export function advance(job: MediaJob, event: 'tick' | 'pause' | 'cancel' | 'retry' | 'fail') {
  const active = ['Running', 'Queued'].includes(job.state)
  if (event === 'tick' && active) {
    job.percent = Math.min(100, job.percent + 2)
    job.state = job.percent === 100 ? 'Complete' : 'Running'
  } else if (event === 'pause' && (active || job.state === 'Paused')) job.state = active ? 'Paused' : 'Queued'
  else if (event === 'cancel' && (active || job.state === 'Paused')) job.state = 'Cancelled'
  else if (event === 'fail' && active) job.state = 'Failed'
  else if (event === 'retry' && ['Failed', 'Cancelled'].includes(job.state)) {
    job.state = 'Queued'
    job.percent = 0
  }
}
export function urlError(raw: string) {
  try {
    const url = new URL(raw)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw Error()
    return ''
  } catch {
    return 'Enter an HTTP(S) video URL without credentials'
  }
}
