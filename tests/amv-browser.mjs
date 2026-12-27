import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {studio} from '../src/studio.ts'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1144,height:1510},offline:true})
  page.setDefaultTimeout(4000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.goto(pathToFileURL(process.argv[2] || 'dist/cep-owner/index.html').href)
  const rows=[]
  for(const [folder,names] of Object.entries({
    transitions:['Velocity Zoom In','Aggressive Zoom','Punch Zoom','Smooth Handheld','Heavy AMV Shake','Directional Whip','Focus Pull Zoom'],
    text:['Elastic Character Bounce','Word-by-Word Pop','Glitch Reveal','Cinematic Blur'],
    'one-framers':['Twitch Hit']
  })){
    await page.locator('[data-folder-id="'+folder+'"]').click()
    for(const name of names){
      const card=page.locator('.mk-card[data-preset="'+name+'"]')
      await card.scrollIntoViewIfNeeded()
      const frames=studio[name].frames
      const phases=frames===1?[0,.46,.5,.54,.55,1]:name==='Heavy AMV Shake'?[0,1/22,.22,.36,.63,1]:[0,.14,.32,.5,.72,1]
      const cells=await card.evaluate(async(card,{phases,frames})=>{
        const raf=window.requestAnimationFrame
        let tick
        try{
          window.requestAnimationFrame=fn=>{tick=fn;return 0}
          performance.now=()=>1000
          card.dispatchEvent(new PointerEvent('pointerenter'))
          await new Promise(r=>setTimeout(r,50))
          const stage=card.querySelector('.mk-stage')
          return phases.map(t=>{
            tick(1000+t*(frames===1?1000:frames*1000/24))
            return stage.outerHTML
          })
        }finally{
          card.dispatchEvent(new PointerEvent('pointerleave'))
          delete performance.now
          window.requestAnimationFrame=raf
        }
      },{phases,frames})
      assert.ok(new Set(cells).size>=(frames===1?3:4),name)
      if(folder!=='text'){
        assert.match(cells[0],/night.webp/)
        assert.match(cells.at(-1),/ember.webp/)
      }
      if(frames===1){assert.equal(cells[2],cells[3]);assert.notEqual(cells[3],cells[4])}
      if(folder==='transitions')assert.doesNotMatch(cells.at(-1),/blur\(/,name)
      rows.push({name,phases,cells})
    }
  }
  await page.evaluate(async rows=>{
    const sheet=document.createElement('div')
    sheet.style.cssText='position:fixed;inset:0;background:#14151a;z-index:99999;padding:8px;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;font:12px system-ui;color:white'
    for(const {name,phases,cells} of rows)cells.forEach((html,i)=>{
      const cell=document.createElement('div')
      cell.innerHTML=html
      cell.append(i?Math.round(phases[i]*100)+'%':name)
      sheet.append(cell)
    })
    document.body.append(sheet)
    await Promise.all(Array.from(sheet.querySelectorAll('img'),img=>img.decode()))
  },rows)
  await page.screenshot({path:process.argv[3]||'/private/tmp/amv-motion.png'})
  assert.deepEqual(errors,[])
  console.log('PASS',rows.length*6,'offline owner preview samples at 24 fps')
}finally{await browser.close()}
