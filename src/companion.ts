export type Values = Record<string, string>
export type FileEntry = { id: string; path: string; size: number }
export type Work = {
  id: string
  source: string
  name: string
  task: string
  options: Values
  result: Values
  state: string
  detail: string
  progress: number
  attempts: number
  ms: number
}
export type Session = {
  input: string
  output: string
  free: number
  pressure: boolean
  profile: string
  warning: string
  tools: {
    name: string
    path: string
    version?: string
    available: boolean
    capabilities?: string
    error?: string
    architecture?: string
  }[]
  ledger: { jobs: Work[]; reviews: Record<string, Values>; profile: string; cache: number }
}
export const running = (job: Work) => ['Queued', 'Preparing', 'Running', 'Cancelling'].includes(job.state)
export const accepted = (v?: Values) => ['Favourite', 'Accept'].includes(v?.decision || '')
export const categories = [
  '01 Opening',
  '02 Venue',
  '03 Audience',
  '04 Speakers',
  '05 Interaction',
  '06 Community',
  '07 Awards',
  '08 Finale',
  '09 Alternates',
]
let key = ''
export async function request<T = Session>(op: string, values: Values = {}, pair?: string): Promise<T> {
  const token = (pair ?? key).trim()
  if (!/^[A-F0-9-]{72}$/.test(token)) throw Error('Paste the session key printed by MotionKit')
  const controller=new AbortController()
  // Folder pickers remain under the owner’s control until they close the dialog.
  const timer=op==='pick'?undefined:setTimeout(()=>controller.abort(),30000)
  let response, data
  try {
    response = await fetch('http://127.0.0.1:43871/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ op, ...values }),
      signal:controller.signal,
      redirect: 'error',
      credentials: 'omit',
    })
    data=await response.json()
  } catch {
    if(controller.signal.aborted)throw Error('Companion reply timed out. Inspect jobs and refresh before retrying.')
    throw Error('Companion unavailable. Start motionkit and pair again.')
  } finally {clearTimeout(timer)}
  if (!response.ok)
    throw Error(data.error || 'Connection rejected. Check the session key and allowed origin.')
  if (pair) key = token
  return data as T
}
export function unpair() {
  key = ''
}

export function audioJob(
  task: 'Dialogue' | 'Music',
  source: string,
  roles: ('music' | 'dialogue')[],
): Values {
  if (
    !['Dialogue', 'Music'].includes(task) ||
    !source ||
    source.includes(',') ||
    !roles.length ||
    roles.length > 8 ||
    roles.some((r) => r !== 'music' && r !== 'dialogue') ||
    roles.includes('dialogue') !== (task === 'Dialogue')
  )
    throw Error('Invalid stem or channel roles')
  return { task, ids: source, roles: roles.join(',') }
}
