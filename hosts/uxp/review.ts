import { captions } from '../../src/captions.ts'
import { csv, proposals, quietRanges, reviewSession, second, type Span, type Decision } from '../../src/review.ts'
import { rhythm } from '../../src/rhythm.ts'
import { markerPlan } from '../../src/markers.ts'
import type { Work } from '../../src/companion.ts'

type Word = Parameters<typeof captions>[1][number]
type Correction = Parameters<typeof captions>[3]
const el = (id:string) => document.getElementById(id)!
const field = (id:string) => el(id) as HTMLInputElement
const seconds = (tick:bigint) => (Number(tick)/Number(second)).toFixed(3)
type Files = {getFileForSaving:(name:string,opts:object)=>Promise<{write:(s:string)=>Promise<void>}|null>}
export function reviewPanel(files:Files|undefined, occupied:()=>Promise<string[]|null>, addMarkers:(ticks:string[],frame:bigint)=>Promise<number>) {
  let session:ReturnType<typeof reviewSession>|undefined, source:Work|undefined
  let words:Word[]=[], edits:NonNullable<Correction>=[], word=0, locked=false
  let detector:Parameters<typeof rhythm>[2]={bass:true,treble:true,threshold:300,spacingMs:110,mode:'hits',phaseMs:0,subdivision:1,every:1}
  let protectedWords:Span[]=[]
  const pending=new Map<string,string>()
  const status=el('reviewStatus')
  el('beatControls').style.display='none'
  for(const id of ['bass','treble'])field(id).checked=true
  field('spelling').addEventListener('input',()=>{if(words[word])pending.set(words[word].id,field('spelling').value.slice(0,1024))})
  const retain=field('retainReview')
  const draftKey=(job:Work)=>'motionkit.review.'+job.id
  function persist(){
    if(!source||!session)return
    const key=draftKey(source)
    try {
      if(!retain.checked){localStorage.removeItem(key);return}
      localStorage.setItem(key,JSON.stringify({
        source:source.source,samples:source.result.samples,roles:source.options.roles,frame:String(session.timeline.media.frame),
        choices:session.timeline.rows.map(r=>r.choice),words:words.map(w=>({...w,start:String(w.start),end:String(w.end)})),edits,word,
        pending:[...pending],input:field('wordsInput').value.slice(0,500000),spelling:field('spelling').value.slice(0,1024)
      }))
    }catch{status.textContent='Local recovery unavailable. Export before closing.'}
  }
  retain.addEventListener('change',persist)
  for(const id of ['spelling','wordsInput'])el(id).addEventListener('change',persist)
  function show() {
    const t=session?.timeline, row=session?.current
    el('reviewSummary').textContent=t && source ? source.name+' · source '+seconds(t.media.length)+' s → '+seconds(t.length)+' s · saved '+seconds(t.saved)+' s · '+t.rows.length+' candidates' : ''
    el('candidate').textContent=row ? 'Quiet candidate '+seconds(row.start)+'–'+seconds(row.end)+' s · '+row.choice : ''
    el('beatControls').style.display=source?.task==='Music'?'block':'none'
    const w=words[word]
    const cue=t&&w?captions(t,words,{},edits).cues.find(q=>q.ids.includes(w.id)):undefined
    el('cuePreview').textContent=cue?(cue.start/1000).toFixed(3)+'–'+(cue.end/1000).toFixed(3)+' s · '+cue.text+' · '+cue.warnings.join(', '):''
    if(row&&t){
      const mapped=t.map(row.start)??t.map(row.end)??t.length
      el('candidate').textContent+=' · output '+seconds(mapped)+' s'
    }
    el('wordOriginal').textContent=w ? (word+1)+' / '+words.length+' · '+w.text+' · '+seconds(w.start)+' s' : ''
    field('spelling').value=w ? pending.get(w.id) ?? edits.find(e=>e.ids.includes(w.id))?.text ?? w.text : ''
  }
  function open(job:Work) {
    if (source) throw Error('Close the current review first to discard its local draft')
    const n=Number(job.result.samples)
    if(!Number.isSafeInteger(n)||n<=0||n>16000*7201)throw Error('Invalid audio duration')
    const rate=field('reviewRate').value
    const fps=Number(rate)
    const fractional:Record<string,bigint>={'23.976':second*1001n/24000n,'29.97':second*1001n/30000n,'59.94':second*1001n/60000n}
    if(!Object.hasOwn(fractional,rate)&&![24,25,30,50,60].includes(fps))throw Error('Use 23.976, 24, 25, 29.97, 30, 50, 59.94 or 60 fps')
    const media={id:job.source,sequence:'source-review',sourceOnly:true,frame:fractional[rate]??second/BigInt(fps),origin:0n,length:BigInt(n)*second/16000n,links:job.options.roles,revision:0}
    const rows=job.task==='Dialogue'?proposals(media,[quietRanges(job,job.options.roles.split(','),media)],1,[]).candidates:[]
    let restored:Word[]=[], corrections:NonNullable<Correction>=[], selectedWord=0, input='', spelling=''
    let decisions:Decision[]=rows
    let raw=null
    try{raw=localStorage.getItem(draftKey(job))}catch{}
    let drafts:[string,string][]=[]

    if(raw){
      if(raw.length>4000000)throw Error('Stored draft exceeds local limit')
      let draft
      try{draft=JSON.parse(raw)}catch{throw Error('Stored review unreadable')}
      if(!draft||typeof draft!=='object')throw Error('Invalid stored review')
      if(draft.source!==job.source||draft.samples!==job.result.samples||draft.roles!==job.options.roles||draft.frame!==String(media.frame))throw Error('Source or review rate changed. Restore the original review rate.')
      if(!Array.isArray(draft.choices)||draft.choices.length!==rows.length||!Array.isArray(draft.words)||draft.words.length>8192||!Array.isArray(draft.edits)||draft.edits.length>8192)throw Error('Invalid local draft')
      decisions=rows.map((row,i)=>({...row,choice:draft.choices[i]}))
      restored=draft.words.map((w:Word)=>({...w,start:BigInt(w.start),end:BigInt(w.end)}))
      if(draft.pending!==undefined&&(!Array.isArray(draft.pending)||draft.pending.length>8192||draft.pending.some((p:unknown)=>!Array.isArray(p)||p.length!==2||typeof p[0]!=='string'||typeof p[1]!=='string'||p[1].length>1024)))throw Error('Invalid stored spellings')
      drafts=draft.pending||[]
      corrections=draft.edits
      selectedWord=Number.isInteger(draft.word)&&restored[draft.word]?draft.word:0
      input=String(draft.input||'').slice(0,500000);spelling=String(draft.spelling||'').slice(0,1024)
    }
    const protection=restored.slice()
    const next=reviewSession(media,decisions,protection)
    if(restored.length)captions(next.timeline,restored,{},corrections)
    if(job.task==='Music')rhythm(job,next.timeline,detector)
    pending.clear();for(const [id,v] of drafts)pending.set(id,v)
    protectedWords=protection;source=job;session=next;words=restored;edits=corrections;word=selectedWord;retain.checked=!!raw;show()
    field('wordsInput').value=input
    if(raw)field('spelling').value=spelling
    status.textContent='Source-time review. Playback and native timeline assembly unavailable.'
  }
  async function save(name:string,content:string) {
    if(!files)throw Error('Local save picker unavailable')
    const entry=await files.getFileForSaving(name,{types:[name.split('.').pop()]})
    if(entry)await entry.write(content)
    status.textContent=entry?'Exported '+name:'Export cancelled'
  }
  function targets() {
    const available=new Set<string>()
    if(session?.current)available.add('review')
    if(words.length)available.add('words')
    if(source?.task==='Music')available.add('music')
    return available
  }
  async function act(label:string) {
    if(locked)return
    locked=true
    try {
      if(!session||!source)throw Error('Open a completed audio job first')
      const t=session.timeline,row=session.current
      if(label==='Close review') {
        if(field('wordsInput').value||edits.length||pending.size||t.media.revision||words.length||t.rows.some(r=>r.choice!=='keep')) {
          if(el('closeReview').textContent!=='Discard draft and close'){el('closeReview').textContent='Discard draft and close';return}
        }
        try{localStorage.removeItem(draftKey(source))}catch{if(retain.checked)throw Error('Cannot remove retained review')}
        retain.checked=false;pending.clear()
        source=undefined;session=undefined;words=[];edits=[];word=0
        field('wordsInput').value='';el('closeReview').textContent='Close review';status.textContent='Review closed';show();return
      }
      el('closeReview').textContent='Close review'
      if(label==='Previous proposed cut'||label==='Next proposed cut')session.step(label.startsWith('Previous')?-1:1)
      else if(['Keep','Shorten','Restore','Protect range'].includes(label)){
        if(!row)throw Error('No quiet candidates')
        const choice:Decision['choice']=label==='Shorten'?'shorten':label==='Protect range'?'protect':'keep'
        if(choice==='shorten' && words.some(w=>w.start<row.end && row.start<w.end))throw Error('Timed word overlaps this candidate')
        session.choose({...row,choice})
      } else if(label==='Undo review choice')session.undo()
      else if(label==='Export decisions')await save('motionkit-decisions.csv',csv(t))
      else if(label==='Load timed words'){
        const raw=field('wordsInput').value
        if(raw.length>500000)throw Error('Timed words exceed 500 KB')
        let data
        try{data=JSON.parse(raw)}catch{throw Error('Enter valid timed-word JSON')}
        if(!Array.isArray(data)||!data.length||data.length>8192)throw Error('Enter 1–8192 timed words')
        const next=data.map((v,i)=>{
          if(typeof v?.text!=='string'||!v.text.trim()||v.text.length>256||![v.startMs,v.endMs].every(Number.isSafeInteger))throw Error('Each word needs text and integer startMs/endMs')
          return {id:String(i),text:v.text,start:BigInt(v.startMs)*second/1000n,end:BigInt(v.endMs)*second/1000n,uncertain:v.uncertain===true,breakAfter:v.breakAfter===true}
        })
        if(words.length)throw Error('Close the existing word draft before replacing it')
        captions(t,next);protectedWords.push(...next);words=next;word=0;field('wordsInput').value=''
      } else if(label==='Lock spelling'){
        const w=words[word]
        if(!w)throw Error('Load timed words first')
        const count=Number(field('phraseLength').value)
        if(!Number.isInteger(count)||count<1||count>12||word+count>words.length)throw Error('Choose 1–12 consecutive words in this source')
        const ids=words.slice(word,word+count).map(v=>v.id)
        if(edits.some(e=>e.ids.some(id=>ids.includes(id))&&!e.ids.every(id=>ids.includes(id))))throw Error('Select the complete locked phrase to change it')
        const next=[...edits.filter(e=>!ids.includes(e.ids[0])),{ids,text:field('spelling').value,locked:true}]
        captions(t,words,{},next);edits=next;for(const id of ids)pending.delete(id)
      } else if(label==='Next word'||label==='Jump to next low-confidence word'){
        if(!words.length)throw Error('Load timed words first')
        if(label==='Next word')word=(word+1)%words.length
        else{const i=words.findIndex((w,i)=>i>word&&w.uncertain);word=i>=0?i:Math.max(0,words.findIndex(w=>w.uncertain))}
      } else if(label==='Export caption file')await save('motionkit-captions.srt',new TextDecoder().decode(captions(t,words,{},edits).srt))
      else {
        if(source.task!=='Music')throw Error('Open a completed music job')
        const next={...detector,bass:field('bass').checked,treble:field('treble').checked,
          bpm:field('bpm').value?Number(field('bpm').value):undefined,threshold:Number(field('threshold').value),
          spacingMs:Number(field('spacing').value),phaseMs:Number(field('phase').value),subdivision:Number(field('subdivision').value)}
        if(label==='Detect hits')next.mode='hits'
        if(label==='Detect beats')next.mode='grid'
        if(label==='Half tempo'||label==='Double tempo'){next.mode='grid';next.subdivision=label==='Half tempo'?.5:2}
        if(label==='Nudge phase')next.phaseMs+=Math.round(Number(t.media.frame)*1000/Number(second))
        if(label.startsWith('Mark every'))next.every=label.includes('second')?2:4
        const hits=rhythm(source,t,next)
        if(label==='Add markers'){
          if(!hits.ticks.length)throw Error('No beats found. Check the detector settings')
          if(hits.ticks.length>128)throw Error('Over 128 beats. Increase spacing or mark every second or fourth beat')
          const count=await addMarkers(hits.ticks.map(String),t.media.frame)
          status.textContent=count+' markers added · '+(hits.ticks.length-count)+' occupied positions skipped'
          return
        }
        const ticks=hits.ticks.slice(0,128).map(String)
        const existing=await occupied()
        const plan=markerPlan(ticks,existing||[],'review')
        detector=next;field('phase').value=String(next.phaseMs);field('subdivision').value=String(next.subdivision)
        status.textContent=hits.ticks.length+' beats · '+hits.bpm+' BPM · '+Math.round(hits.confidence*100)+'% confidence · phase '+next.phaseMs+' ms · first '+ticks.length+' ticks: '+ticks.slice(0,4).join(', ')+' · '+(existing?plan.conflicts.length+' occupied at source-relative times':'sequence occupancy unknown')+' · preview only'
      }
      show();persist()
    } catch(e){status.textContent=e instanceof Error?e.message:'Review unavailable'}
    finally{locked=false}
  }
  return {open,act,targets}
}
