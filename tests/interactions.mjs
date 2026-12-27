import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
export async function measure(startJob,jobRunning){
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:560,height:900}})
  await page.addInitScript(()=>{
    window.writes=0
    window.__adobe_cep__={
      getHostEnvironment:()=>JSON.stringify({appId:'AEFT',appVersion:'26.5.0'}),
      evalScript:(src,callback)=>{
        const [id,command]=src.split('"')[1].split('|')
        if(command!=='inspect')window.writes++
        callback(JSON.stringify({id,command,status:'ok',summary:'Fixture',context:{name:'Fixture',version:'26.5.0',token:'fixture',selection:{layers:1,keys:2,clips:0},comp:{name:'Fixture',width:640,height:360,duration:10,fps:25}}}))
      }
    }
  })
  await page.goto('http://127.0.0.1:4183')
  for(const busy of [false,true]){
    if(busy)await startJob()
    await page.click('.mk-tab:last-child')
    for(const gesture of ['curve','scrub','search','resize']){
      if(gesture==='search')await page.click('header button[aria-label="Search"]')
      const selector=gesture==='curve'?'.handle':gesture==='scrub'?'input[aria-label="Scrub"]':''
      let rect
      if(selector){
        await page.locator(selector).first().scrollIntoViewIfNeeded()
        rect=await page.locator(selector).first().boundingBox()
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
        await page.mouse.down()
      }
      await page.evaluate(event=>{
        window.frames=[];window.long=[]
        window.observe=new PerformanceObserver(list=>window.long.push(...list.getEntries().map(e=>e.duration)))
        window.observe.observe({type:'longtask'})
        window.sample=e=>{const start=e.timeStamp;requestAnimationFrame(()=>window.frames.push(performance.now()-start))}
        window.addEventListener(event,window.sample,true)
      },gesture==='resize'?'resize':gesture==='search'?'input':'pointermove')
      const start=Date.now()
      let i=0
      while(Date.now()-start<10000){
        const wave=Math.sin(i++/18)
        if(rect)await page.mouse.move(rect.x+rect.width/2+wave*(gesture==='curve'?36:rect.width*.42),rect.y+rect.height/2)
        else if(gesture==='search')await page.getByLabel('Find command').fill(i%2?'cur':'curve')
        else {await page.setViewportSize({width:Math.round(550+120*wave),height:900});await page.waitForTimeout(16)}
      }
      if(rect)await page.mouse.up()
      if(gesture==='search')await page.keyboard.press('Escape')
      const result=await page.evaluate(async({event,busy})=>{
        await new Promise(requestAnimationFrame)
        window.removeEventListener(event,window.sample,true);window.observe.disconnect()
        const a=window.frames.sort((a,b)=>a-b)
        return {n:a.length,p95:a[Math.floor(a.length*.95)],max:a.at(-1),long:window.long,writes:window.writes}
      },{event:gesture==='resize'?'resize':gesture==='search'?'input':'pointermove',busy})
      const active=await jobRunning()
      console.log(JSON.stringify({gesture,busy,active,...result}))
      assert.ok(result.n>100 && active===busy && !result.writes)
    }
  }
}finally{await browser.close()}
}
