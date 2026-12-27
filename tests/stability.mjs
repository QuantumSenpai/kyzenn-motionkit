import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import {preview} from 'vite'
const server=await preview({build:{outDir:'dist/preview'},preview:{host:'127.0.0.1',port:0}})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(()=>{
    const timers=new Set(), later=window.setTimeout, repeat=window.setInterval
    window.timerCount=()=>timers.size
    window.setTimeout=(fn,delay,...args)=>{const id=later(()=>{timers.delete(id);fn(...args)},delay);timers.add(id);return id}
    window.setInterval=(fn,delay,...args)=>{const id=repeat(fn,delay,...args);timers.add(id);return id}
    for(const key of ['clearTimeout','clearInterval']){
      const clear=window[key];window[key]=id=>{timers.delete(id);clear(id)}
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const start = Date.now()
  let cycles = 0, next = 0, cancelled = 0
  while (Date.now() - start < 900000) {
    if (cycles%40===0) {
      await page.setViewportSize({width:560,height:900})
      await page.click('button[aria-label="Settings"]')
      await page.locator('.mk-settings-studios').getByRole('button',{name:'Media',exact:true}).click()
      await page.getByRole('button',{name:'Convert',exact:true}).click()
      await page.getByRole('button',{name:'Use demo batch'}).click()
      await page.getByRole('button',{name:'Simulate convert'}).click()
      for(let i=0;i<3;i++)await page.getByRole('button',{name:'Cancel',exact:true}).first().click()
      await page.getByRole('button',{name:'History',exact:true}).click()
      await page.getByRole('button',{name:'Clear finished history'}).click()
      cancelled+=3
    }
    await page.setViewportSize({width: cycles % 2 ? 280 : 800, height: cycles % 2 ? 360 : 900})
    await page.evaluate(async () => {
      for (const button of document.querySelectorAll('.mk-tabs button')) {
        button.click()
        await new Promise(requestAnimationFrame)
      }
      document.querySelector('header button[aria-label="Search"]')?.click()
    })
    await page.keyboard.press('Escape')
    if (Date.now() >= next) {
      await page.setViewportSize({width:800,height:900})
      await page.click('.mk-tab:first-child')
      await page.waitForTimeout(300)
      await cdp.send('HeapProfiler.collectGarbage')
      const {metrics} = await cdp.send('Performance.getMetrics')
      console.log(cycles,await page.evaluate(()=>window.timerCount()), Object.fromEntries(metrics.filter(m => ['Nodes','JSEventListeners','JSHeapUsedSize'].includes(m.name)).map(m => [m.name,m.value])))
      next = Date.now() + 60000
    }
    cycles++
    await page.waitForTimeout(500)
  }
  const metric=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
  await page.setViewportSize({width:800,height:900});await page.click('.mk-tab:first-child');await page.waitForTimeout(300)
  await cdp.send('HeapProfiler.collectGarbage')
  const before=await metric();await page.waitForTimeout(2000);const after=await metric()
  console.log('final', {nodes:after.Nodes,listeners:after.JSEventListeners,heap:after.JSHeapUsedSize,idleLayouts:after.LayoutCount-before.LayoutCount,timers:await page.evaluate(()=>window.timerCount())})
  assert.equal(after.LayoutCount,before.LayoutCount)
  assert.deepEqual(errors, [])
  console.log('Completed',cycles,'cycles,',cancelled,'cancelled demo jobs in',Date.now()-start,'ms')
} finally { await browser.close();await server.close() }
