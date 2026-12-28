import { request, running, type FileEntry, type Work } from './companion.ts'
import type { AfterEffects } from './bridge.ts'

type Update = (percent:number, stage:string)=>void
type LocalCEP = { encoding:{Base64:string}; fs:{readFile:(path:string,encoding:string)=>{err:number;data:string}} }
const wait = (ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))

// Match the companion's 16 kHz bands without summing opposite-phase stereo.
export async function waveform(buffer:AudioBuffer, update:Update, cancelled:()=>boolean) {
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
  const low=channels.map(()=>0),hits:number[][]=[]
  let lastBass=0,lastHigh=0,next=performance.now()+12
  for(let at=0;at<buffer.length;at+=160){
    let bass=0,high=0
    for(let i=at;i<Math.min(at+160,buffer.length);i++){
      for(let c=0;c<channels.length;c++){
        const value=Math.min(1,Math.max(-1,channels[c][i]))*32767
        low[c]+=(value-low[c])/12
        bass=Math.max(bass,Math.abs(low[c]))
        high=Math.max(high,Math.abs(value-low[c]))
      }
    }
    const a=Math.max(0,Math.round(bass-lastBass)),b=Math.max(0,Math.round(high-lastHigh))
    lastBass=bass;lastHigh=high
    if(Math.max(a,b)>192){
      const previous=hits.at(-1)
      if(!previous||at-previous[0]>=800)hits.push([at,a,b])
      else if(Math.max(a,b)>Math.max(previous[1],previous[2]))hits[hits.length-1]=[at,a,b]
    }
    if(performance.now()>=next){
      update(100*at/buffer.length,'Analyzing waveform')
      await wait(0)
      if(cancelled())throw Error('Beat detection cancelled')
      next=performance.now()+12
    }
  }
  return {task:'Music',state:'Completed',result:{mode:'onsets',samples:String(buffer.length),rate:'16000',hits:JSON.stringify(hits)}}
}

export async function analyzeSelection(ctx:AfterEffects['context'],update:Update,cancelled:()=>boolean):Promise<Pick<Work,'task'|'state'|'result'>> {
  const path=ctx.audioPath
  if(!path)throw Error(ctx.audioIssue||'Select one unlocked song, video with audio or audio precomp')
  const cep=(window as Window & {cep?:LocalCEP}).cep
  // Bound base64 and PCM allocations. Larger sources use the streaming companion.
  if(cep?.fs && ctx.audioSize && ctx.audioSize<=64*1024*1024 && ctx.audioDuration && ctx.audioDuration<=900){
    update(0,'Reading selected audio')
    await wait(35)
    if(cancelled())throw Error('Beat detection cancelled')
    let buffer:AudioBuffer|undefined
    try{
      const file=cep.fs.readFile(path,cep.encoding.Base64)
      if(file.err===0){
        const bytes=new Uint8Array(ctx.audioSize)
        let offset=0,next=performance.now()+12
        for(let at=0;at<file.data.length;at+=262144){
          const raw=atob(file.data.slice(at,at+262144))
          for(let i=0;i<raw.length;i++)bytes[offset++]=raw.charCodeAt(i)
          if(performance.now()>=next){
            update(100*offset/bytes.length,'Reading selected audio')
            await wait(0)
            if(cancelled())throw Error('Beat detection cancelled')
            next=performance.now()+12
          }
        }
        if(offset!==bytes.length)throw Error('Source size changed')
        update(0,'Decoding audio')
        buffer=await new OfflineAudioContext(1,1,16000).decodeAudioData(bytes.buffer)
      }
    }catch{ /* Unsupported container or codec. Try the local decoder below. */ }
    if(cancelled())throw Error('Beat detection cancelled')
    if(buffer && Math.abs(buffer.duration-ctx.audioDuration)<.15)return waveform(buffer,update,cancelled)
  }
  update(0,'Finding source in Media')
  const files=await request<{assets:FileEntry[]}>('list').catch(()=>{throw Error('This file needs the streaming decoder. Pair MotionKit in Media and choose its folder.')})
  const file=files.assets.find(f=>f.path===path)
  if(!file)throw Error('Choose the selected file’s folder in Media')
  if(cancelled())throw Error('Beat detection cancelled')
  const response=await request('queue',{task:'Music',roles:'auto',ids:file.id})
  let job=response.ledger.jobs.at(-1)
  if(!job||job.source!==file.id||job.task!=='Music')throw Error('Job identity mismatch')
  const id=job.id
  while(running(job)){
    if(cancelled()){await request('cancel',{id});throw Error('Beat detection cancelled')}
    update(job.progress,'Analyzing waveform')
    await wait(350)
    job=(await request('status')).ledger.jobs.find(j=>j.id===id)
    if(!job||job.source!==file.id||job.task!=='Music')throw Error('Job missing or source changed')
  }
  if(job.state!=='Completed')throw Error(job.detail||job.state)
  return job
}
