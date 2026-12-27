import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
const browser=await chromium.launch({channel:'chrome'}), before=await mkdtemp(join(tmpdir(),'mk-r1-'))
try{
 const page=await browser.newPage(), errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   window.writes=[];window.target=1
   window.__adobe_cep__={getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',evalScript:(script,reply)=>{
     const [id,command,token,data]=script.split('"')[1].split('|').map(decodeURIComponent)
     if(command!=='inspect')window.writes.push({command,data,token})
     reply(JSON.stringify({id,command,status:'ok',summary:'Read back',context:{version:'26.5.0',name:'Fixture',
       comp:{name:'Portrait edit',width:1080,height:1920,fps:60,duration:3},time:65/60,token:'selection'+window.target,
       selection:{layers:1,keys:0,clips:0},spans:[{name:'Portrait '+window.target,id:window.target,index:1,start:40,end:100,offset:0,protectedLayer:false}],
       effects:['Geometry2','Motion Blur','Mosaic'].map(n=>({matchName:'ADBE '+n,version:'1'}))}}))
   }}
 })
 const button=name=>page.getByRole('button',{name,exact:true})
 execFileSync('unzip',['-q','dist/MotionKit-AE-R1-0.1.1.zip','-d',before])
 for(const [phase,path] of [['before',join(before,'com.kyzenn.motionkit/index.html')],['after','dist/cep-owner/index.html']]){
   for(const [w,h] of [[800,490],[280,360],[240,360],[620,420],[1200,560]]){
     await page.setViewportSize({width:w,height:h})
     await page.goto(pathToFileURL(path).href)
     if(phase==='after') {
       await button('Settings').click()
       await page.locator('.mk-settings-studios').getByText('Effects',{exact:true}).click()
       if(await button('Shakes').isVisible())await button('Shakes').click()
       else await page.getByLabel('Effects category').selectOption('Shakes')
     }else await button('Shakes').click()
     if(phase==='after'){
       await button('Squeeze Y').click()
       assert.equal(await button('Apply').isEnabled(),true)
       await page.getByRole('button',{name:'Wave',exact:true}).focus()
       assert.match(await page.locator('.fxPreview').innerText(),/Wave/)
       assert.equal(await button('Squeeze Y').getAttribute('aria-pressed'),'true')
       await button('Squeeze Y').focus()
       await page.locator('main').evaluate(el=>el.scrollTo(0,0))
       assert.equal(await page.evaluate(()=>document.body.scrollWidth>innerWidth),false)
     }
     if(w===800||w===280)await page.screenshot({path:'/private/tmp/mk-r2-'+phase+'-'+w+'.png'})
     assert.equal(await page.evaluate(()=>window.writes.length),0)
   }
 }
 await button('Apply').click()
 await page.waitForFunction(()=>window.writes.length===1)
 assert.match(await page.evaluate(()=>window.writes[0].data),/^squeezeY~.*~1:65:hit/)
 await page.evaluate(()=>window.target=2)
 await button('Refresh').click()
 await page.locator('.fxTabs').getByText('Presets',{exact:true}).click()
 await button('Repeat last · review target').click()
 await button('Apply').click()
 assert.match(await page.evaluate(()=>window.writes[1].data),/~2:65:hit/)
 await button('Custom').click()
 await page.getByLabel('Custom preset name').fill('Portrait press')
 await button('Save As').click()
 await page.reload();await button('Settings').click();await page.locator('.mk-settings-studios').getByText('Effects',{exact:true}).click();await button('Shakes').click()
 await page.locator('.fxTabs').getByText('Presets',{exact:true}).click()
 await button('Portrait press · Custom').click()
 assert.equal(await button('Squeeze Y').getAttribute('aria-pressed'),'true')
 assert.deepEqual(errors,[])
 console.log('PASS R1/R2 capture comparison, 5 dock sizes, hover and keyboard selection, candidate Apply, fresh repeat and saved recipe reload')
}finally{await browser.close();await rm(before,{recursive:true,force:true})}
