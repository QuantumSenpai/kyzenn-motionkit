import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:240,height:200}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    for(const name of ['sp-textfield','sp-button','sp-checkbox'])customElements.define(name,class extends HTMLElement{
      connectedCallback(){if(this.value===undefined)this.value=this.getAttribute('value')||''}
    })
    window.exportsSeen={}
    window.require=id=>id==='uxp'?{entrypoints:{setup(){}},storage:{localFileSystem:{getFileForSaving:async name=>({write:async value=>{window.exportsSeen[name]=value}})}}}:{}
    const gaps=Array.from({length:3599},(_,i)=>[(i*2+0.2)*16000,(i*2+1.6)*16000].map(Math.round))
    const base={source:'scoped-stem',state:'Completed',progress:100,detail:'',options:{roles:'dialogue'}}
    const ledger={reviews:{},jobs:[
      {...base,id:'dialogue1',name:'Interview fixture',task:'Dialogue',result:{mode:'review',rate:'16000',samples:String(7200*16000),gaps:JSON.stringify(gaps)}},
      {...base,id:'music1',name:'Click fixture',task:'Music',options:{roles:'music'},result:{mode:'onsets',rate:'16000',samples:'960000',hits:JSON.stringify(Array.from({length:120},(_,i)=>[i*8000,12000,400]))}}
    ]}
    window.fetch=async()=>new Response(JSON.stringify({profile:'Balanced',tools:[],input:'',output:'',ledger}),{status:200})
  })
  const set=async(id,value)=>page.locator('#'+id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))},value)
  const btn=label=>page.locator('sp-button').filter({hasText:new RegExp('^'+label+'$')}).first()
  const open=async name=>{
    await page.click('#tabMedia')
    await set('sessionKey','A'.repeat(72))
    await page.click('#pair')
    await btn('Review '+name+' fixture').click()
    await page.locator('#reviewSummary').waitFor()
  }
  await page.goto(pathToFileURL('dist/uxp/index.html').href)
  for(const height of [200,360,900])for(const width of (height===200?[240]:[240,280,320,360,420,560,800,1200])){
    await page.setViewportSize({width,height})
    for(const section of ['Reels','Media','Review','Commands']){
      await page.click('#tab'+section)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
  }
  await page.setViewportSize({width:280,height:360})
  await open('Interview')
  assert.match(await page.locator('#reviewSummary').innerText(),/3599 candidates/)
  assert.ok(await page.locator('*').count()<180)
  await btn('Shorten').click()
  assert.match(await page.locator('#candidate').innerText(),/shorten/)
  await btn('Undo review choice').click()
  assert.match(await page.locator('#candidate').innerText(),/keep/)
  await set('wordsInput',JSON.stringify([{text:'आज',startMs:500,endMs:710},{text:'Premiere',startMs:800,endMs:1080}]))
  await page.click('#loadWords')
  await btn('Shorten').click()
  assert.match(await page.locator('#reviewStatus').innerText(),/overlaps/)
  await set('spelling','Aaj');await page.click('#lockWord')
  await btn('Protect range').click()
  await btn('Export decisions').click()
  await btn('Export caption file').click()
  const exported=await page.evaluate(()=>window.exportsSeen)
  assert.match(exported['motionkit-decisions.csv'],/protect/)
  assert.match(exported['motionkit-captions.srt'],/00:00:00,500 --> 00:00:01,080\nAaj Premiere/)
  await page.locator('#retainReview').evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change'))})
  await page.reload()
  await open('Interview')
  assert.match(await page.locator('#candidate').innerText(),/protect/)
  assert.equal(await page.locator('#spelling').evaluate(e=>e.value),'Aaj')
  await page.click('#closeReview');await page.click('#closeReview')
  await open('Click')
  await btn('Detect beats').click()
  assert.match(await page.locator('#reviewStatus').innerText(),/120 BPM/)
  await page.click('#tabCommands');await set('search','Commit reviewed markers')
  assert.ok(await page.locator('#commands sp-button').first().evaluate(e=>e.hasAttribute('disabled')))
  assert.deepEqual(errors,[])
  console.log('PASS 68 UXP layout probes, bounded 2h review, protected words, UTF-8 exports, opted-in recovery, beat review and command gates (simulated runtime)')
} finally { await browser.close() }
