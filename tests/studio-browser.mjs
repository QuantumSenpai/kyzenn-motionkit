import {defaults, studio, studioPacket} from '../src/studio.ts'
import {allCatalogItems, folderTree} from '../src/browser-catalog.ts'
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:320,height:700},offline:true}),errors=[]
  page.setDefaultTimeout(3500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(effects=>{
    window.commands=[]
    window.__adobe_cep__={getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',evalScript:(s,cb)=>{
      const [id,command,,data]=s.split('"')[1].split('|').map(decodeURIComponent)
      if(command!=='inspect')window.commands.push([command,data])
      cb(JSON.stringify({id,command,status:'ok',summary:'Synthetic',context:{name:'Fixture',version:'26.5.0',token:'1/1/1/0/1',
        effects,selection:{layers:1,keys:0,clips:0},comp:{name:'Fixture',width:640,height:360,fps:24,duration:10},time:0}}))
    }}
  },[...new Set(allCatalogItems().map(i=>i.pluginMatch).filter(Boolean))].map(matchName=>({matchName,version:'fixture'})))
  const btn=name=>page.getByRole('button',{name,exact:true})
  const select=(label,v)=>page.getByLabel(label,{exact:true}).selectOption(v)
  await page.goto(pathToFileURL(process.argv[2] || 'dist/cep-owner/index.html').href)
  const folder=async id=>{
    if(await page.locator('.mk-drawer-toggle').isVisible())await btn('Toggle preset folders').click()
    await page.locator('[data-folder-id="'+id+'"]').click()
  }
  const card=id=>page.locator('.mk-card[data-preset="'+id+'"]')
  await btn('Settings').click()
  await btn('Show welcome').click()
  await btn('Get Started').click()
  assert.equal(await page.evaluate(()=>window.commands.length),0)
  await folder('transitions/zoom')
  const start=await page.evaluate(()=>performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)
  const motion=page.evaluate(()=>new Promise(resolve=>{
    const shot=document.querySelector('.mk-card[data-preset="Smooth Zoom In"] img')
    const frames=[]
    const observer=new MutationObserver(()=>{
      const now=performance.now()
      if(!frames.length||now-frames.at(-1)>3)frames.push(now)
      if(shot.src.endsWith('ember.webp'))setTimeout(()=>{observer.disconnect();resolve(frames)},260)
    })
    observer.observe(shot,{attributes:true})
  }))
  await card('Smooth Zoom In').hover()
  await page.waitForSelector('.mk-card[data-preset="Smooth Zoom In"] img[src*="ember.webp"]')
  const frames=await motion
  assert.ok(frames.length>=3)
  const metrics=await page.evaluate(()=>({width:document.querySelector('.mk-card[data-preset="Smooth Zoom In"] img').naturalWidth}))
  assert.ok(metrics.width)
  await page.mouse.move(2,2)
  const transform=()=>page.locator('.mk-card[data-preset="Smooth Zoom In"] img').getAttribute('style')
  const stopped=await transform()
  await page.waitForTimeout(150)
  assert.equal(await transform(),stopped)
  const latency=page.evaluate(()=>new Promise(resolve=>{
    document.addEventListener('click',()=>{
      const t=performance.now()
      requestAnimationFrame(()=>resolve(performance.now()-t))
    },{once:true,capture:true})
  }))
  await card('Smooth Zoom In').click()
  console.log('Synthetic command to next frame',await latency,'ms, transition preview',Math.round((frames.length-1)*1000/(frames.at(-1)-frames[0])),'updates/sec')
  const first=await page.evaluate(()=>window.commands)
  await select('Placement','Playhead End')
  await page.reload()
  assert.equal(await btn('Get Started').count(),0)
  await folder('one-framers')
  await card('Scanline Glitch').click()
  await folder('text')
  await card('Smooth Character Reveal').click({button:'right'})
  await select('Phase','Animate In')
  await btn('Apply Entrance').click()
  await select('Phase','Animate Out')
  await btn('Apply Exit').click()
  await page.getByRole('tab',{name:'Browse'}).click()
  await folder('audio')
  await card('Smooth Fade In').click()
  assert.equal(await page.getByLabel('Placement',{exact:true}).inputValue(),'Playhead End')
  const commands=first.concat(await page.evaluate(()=>window.commands))
  assert.deepEqual(commands.map(([op,data])=>[op,...data.split('|').slice(0,4)]),[
    ['studio','Smooth Zoom In','0','12','0'],['studio','Scanline Glitch','1','1','0'],
    ['studio','Smooth Character Reveal','1','16','0'],['studio','Smooth Character Reveal','1','16','1'],
    ['studio','Smooth Fade In','1','18','0']])
  await page.setViewportSize({width:1000,height:700})
  const visible=allCatalogItems().filter(item=>item.studioName).map(item=>item.id)
  assert.ok(visible.length===69 && visible.includes('Cut Pulse'))
  const unseen=new Set(visible)
  for(const id of ['transitions','effects','one-framers','text','color','plugins','audio']){
    await folder(id)
    for(const name of await page.locator('.mk-card').evaluateAll(cards=>cards.map(el=>el.dataset.preset))){
      if(!unseen.delete(name))continue
      await card(name).click()
      const last=await page.evaluate(()=>window.commands.at(-1))
      assert.deepEqual(last,['studio',studioPacket(name,defaults(name),'Playhead End')],name)
    }
  }
  assert.deepEqual([...unseen],[])
  assert.equal(await page.evaluate(()=>window.commands.length),4+visible.length)
  await folder('transitions')
  await card('Whip Pan').click({button:'right'})
  await page.getByLabel('Duration',{exact:true}).fill('19')
  await btn('Save').click()
  await page.reload()
  await folder('my-presets')
  await card('Whip Pan').click()
  assert.match(await page.evaluate(()=>window.commands[0][1]),/^Whip Pan\|1\|19\|/)
  const groups=folderTree.flatMap(n=>n.children ? [n.id,...n.children.map(c=>c.id)] : [n.id])
  for(const width of [240,280,420,800]){
    await page.setViewportSize({width,height:520})
    for(const group of groups){
      await folder(group)
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('body,main,.mk-grid,.mk-grid-pane,.mk-card')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className))
      assert.deepEqual(overflow,[],group+' at '+width+' '+overflow.join(','))
    }
    if(width===280){
      await folder('transitions/zoom')
      await page.locator('.mk-card img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
      await page.screenshot({path:'/private/tmp/motionkit-zoom-check.png'})
    }
  }
  assert.deepEqual(errors,[])
  console.log('PASS offline owner fixture, welcome, hover, paused preview, placement, single clicks and',groups.length*4,'layout probes, DOM startup',start,'ms')
}finally{await browser.close()}
