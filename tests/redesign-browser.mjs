import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
const external = []

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, offline: true })
  page.setDefaultTimeout(4500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:')) external.push(r.url())
  })

  await page.addInitScript(() => {
    window.__commands = []
    window.__adobe_cep__ = {
      getHostEnvironment: () => '{"appId":"AEFT","appVersion":"26.5.0"}',
      evalScript: (s, cb) => {
        const parts = s.split('"')[1].split('|').map(decodeURIComponent)
        const [id, command, token, data] = parts
        if (window.__holdInspect && command === 'inspect') {
          window.__replyInspect = cb
          return
        }
        const liveToken = window.__token || '1/1/1/0/1'
        const liveLayers = window.__layerCount ?? 1
        if (command !== 'inspect') window.__commands.push([command, data, token])
        cb(
          JSON.stringify({
            id,
            command,
            status: 'ok',
            summary: 'Offline CEP fixture',
            runtime: window.__runtime || '26.5x89',
            build: '89',
            context: {
              name: 'AMV_Project.aep',
              version: window.__runtime || '26.5x89',
              token: liveToken,
              selection: { layers: liveLayers, keys: 2, clips: 0 },
              comp: { name: 'Main_AMV', width: 1920, height: 1080, fps: 24, duration: 15 },
              time: 2,
              effects: [
                { matchName: 'S_BlurMoCurves', version: '18.0', displayName: 'S_BlurMoCurves' },
                { matchName: 'S_Shake', version: '18.0', displayName: 'S_Shake' },
                { matchName: 'S_Glow', version: '18.0', displayName: 'S_Glow' },
                { matchName: 'PEDG', version: '1.5', displayName: 'Deep Glow' },
              ],
            },
          }),
        )
      },
    }
  })

  const url = pathToFileURL(process.argv[2] || 'dist/cep-owner/index.html').href
  await page.goto(url)
  await page.locator('.mk-grid .mk-card').first().waitFor()

  assert.equal(await page.locator('.mk-intro').count(),1)
  await page.locator('.mk-intro').waitFor({state:'hidden'})
  // 1. Capture full-width Browse view (1200x800)
  await page.screenshot({ path: '/private/tmp/mk-redesign-browse-1200.png' })

  // 2. Test hover-to-animate on Transitions card & verify only 1 active at a time + stops on leave
  const zoomCard = page.locator('.mk-card[data-preset="Smooth Zoom In"]')
  await zoomCard.hover()
  assert.equal(await zoomCard.getAttribute('data-playing'), '1')
  assert.equal(await page.locator('.mk-card[data-playing="1"]').count(), 1)
  await page.waitForSelector('.mk-card[data-preset="Smooth Zoom In"] img[src*="ember.webp"]')
  await page.setViewportSize({ width: 1000, height: 700 })
  await zoomCard.hover()
  await page.waitForTimeout(180)
  await page.screenshot({ path: '/private/tmp/mk-redesign-transitions-hover-1000.png' })

  // Leave card -> verify immediate stop
  await page.mouse.move(4, 4)
  await page.waitForTimeout(80)
  assert.equal(await page.locator('.mk-card[data-playing="1"]').count(), 0)
  const restTransform = await zoomCard.locator('img').getAttribute('style')
  await page.waitForTimeout(180)
  assert.equal(await zoomCard.locator('img').getAttribute('style'), restTransform)

  // 3. Test star favorite WITHOUT applying
  const beforeCmds = await page.evaluate(() => window.__commands.length)
  const whipStar = page.locator('.mk-card[data-preset="Whip Pan"] .mk-star')
  const wasFav = await whipStar.getAttribute('aria-pressed')
  await whipStar.click()
  assert.notEqual(await whipStar.getAttribute('aria-pressed'), wasFav)
  assert.equal(await page.evaluate(() => window.__commands.length), beforeCmds)

  // 4. Test single-click direct application
  await zoomCard.click()
  await page.waitForFunction(() => window.__commands.length === 1)
  const firstCmd = await page.evaluate(() => window.__commands[0])
  assert.equal(firstCmd[0], 'studio')
  assert.ok(firstCmd[1].startsWith('Smooth Zoom In|0|12|0'))

  // 5. Capture Text Animations view (1000x700)
  await page.locator('[data-folder-id="text"]').click()
  await page.locator('.mk-stage-text').first().waitFor()
  assert.equal(await page.locator('.mk-grid-pane').evaluate(el=>el.scrollTop),0)
  await page.screenshot({ path: '/private/tmp/mk-redesign-text-1000.png' })

  // 6. Capture One Framers view (1000x700)
  await page.locator('[data-folder-id="one-framers"]').click()
  await page.locator('.mk-card[data-preset="Scanline Glitch"]').waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-oneframers-1000.png' })

  // Sample the 24 fps cut on either side of its single active frame.
  await page.locator('[data-preset="White Exposure Flash"]').scrollIntoViewIfNeeded()
  const timing = await page.evaluate(async () => {
    const card = document.querySelector('[data-preset="White Exposure Flash"]')
    const flash = card.querySelector('.mk-render')
    const raf = window.requestAnimationFrame
    let tick
    try {
      window.requestAnimationFrame = fn => { tick = fn; return 0 }
      performance.now = () => 1000
      card.dispatchEvent(new PointerEvent('pointerenter'))
      await new Promise(resolve => setTimeout(resolve, 30))
      const samples = [1499,1500,1541,1542].map(t => { tick(t); return Number(!flash.hidden) })
      card.dispatchEvent(new PointerEvent('pointerleave'))
      return samples
    } finally {
      delete performance.now
      window.requestAnimationFrame = raf
    }
  })
  assert.deepEqual(timing, [0,1,1,0])
  assert.equal(await page.evaluate(()=>window.__commands.length),1)

  // 7. Capture Motion Graphics (Shapes) & Audio views (1000x700)
  await page.locator('[data-folder-id="motion-graphics"]').click()
  await page.locator('.mk-stage-shape').first().waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-shapes-1000.png' })

  await page.locator('[data-folder-id="audio"]').click()
  await page.locator('.mk-stage-audio').first().waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-audio-1000.png' })

  // 8. Test right-click -> Edit Inspector
  await page.locator('[data-folder-id="transitions"]').click()
  await page.locator('.mk-card[data-preset="Whip Pan"]').click({ button: 'right' })
  await page.locator('.mk-edit-layout').waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-edit-1000.png' })

  // 9. Test Graph Editor
  const writesBeforeGraph=await page.evaluate(()=>window.__commands.length)
  await page.getByRole('button',{name:'Edit in Graph'}).click()
  await page.locator('.graph .handle').first().waitFor()
  assert.equal(await page.locator('.graph .handle').first().getAttribute('aria-valuetext'),'0.72, 0')
  await page.getByText('Speed graph & influence',{exact:true}).click()
  const velocity=await page.locator('.velocity polyline').evaluate(el=>Array.from(el.points,p=>p.y))
  assert.ok(velocity.length===100 && velocity.every(v=>v>=5 && v<=87))
  await page.screenshot({ path: '/private/tmp/mk-redesign-graph-1000.png' })
  await page.getByRole('button',{name:'Return to Whip Pan'}).click()
  await page.getByRole('button',{name:'Use Graph Curve'}).click()
  assert.equal(await page.getByLabel('Easing',{exact:true}).inputValue(),'Fast End')
  assert.equal(await page.evaluate(()=>window.__commands.length),writesBeforeGraph)

  // 10. Test Quick Tools on medium width (600x500)
  await page.getByRole('tab', { name: 'Browse' }).click()
  await page.setViewportSize({ width: 600, height: 500 })
  await page.locator('.mk-tools-drawer').waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-quicktools-600.png' })
  await page.locator('.mk-tools-drawer button[aria-label="Auto Null"]').click()
  await page.waitForFunction(() => window.__commands.some(([c, d]) => c === 'structure' && d === 'selection|0'))
  // 10b. Verify automatic selection sync without clicking Refresh
  await page.evaluate(() => { window.__token = '1/2/1/0/2:3'; window.__layerCount = 2 })
  await page.locator('.mk-tools-drawer button[aria-label="Precompose Move All Attributes"]').click()
  await page.waitForFunction(() => window.__commands.some(([c, d, t]) => c === 'structure' && d === 'move|0' && t === '1/2/1/0/2:3'))
  await page.getByText(/Connected · 2L · 2K/).waitFor()
  await page.locator('.mk-tools-drawer .mk-each').click()
  await page.locator('.mk-tools-drawer button[aria-label="Auto Null"]').click()
  await page.waitForFunction(() => window.__commands.some(([c,d]) => c==='structure' && d==='each|selection|0'))
  await page.waitForTimeout(150)
  const cmdsBeforeEmpty = await page.evaluate(() => window.__commands.length)
  await page.evaluate(() => { window.__token = '1/3/1/0/'; window.__layerCount = 0 })
  await page.locator('.mk-tools-drawer button[aria-label="Precompose Move All Attributes"]').click()
  await page.getByText(/Select layer\(s\) in After Effects/).waitFor()
  assert.equal(await page.evaluate(() => window.__commands.length), cmdsBeforeEmpty)
  await page.evaluate(() => { window.__token = '1/1/1/0/1'; window.__layerCount = 1 })
  await page.locator('.mk-tools-toggle').click()

  // 11. Test Settings (800x600)
  await page.setViewportSize({ width: 800, height: 600 })
  await page.locator('button[aria-label="Settings"]').click()
  await page.locator('.mk-settings-studios').waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-settings-800.png' })
  await page.locator('button[aria-label="Settings"]').click()

  // 12. Test Narrow dock views (280x500 closed + folder drawer open)
  await page.setViewportSize({ width: 280, height: 500 })
  await page.locator('.mk-card').first().waitFor()
  await page.screenshot({ path: '/private/tmp/mk-redesign-browse-narrow-280.png' })
  await page.locator('.mk-drawer-toggle').click()
  await page.waitForTimeout(220)
  await page.screenshot({ path: '/private/tmp/mk-redesign-browse-narrow-drawer-280.png' })
  await page.locator('.mk-drawer-backdrop').click({ position: { x: 265, y: 200 } })

  // 13. Test Grid Size slider persistence
  await page.setViewportSize({ width: 1000, height: 700 })
  await page.locator('input[aria-label="Grid Size"]').fill('220')
  await page.locator('input[aria-label="Grid Size"]').dispatchEvent('change')
  await page.reload()
  assert.equal(await page.locator('input[aria-label="Grid Size"]').inputValue(), '220')

  await page.getByRole('tab',{name:'Graph'}).click()
  await page.getByLabel('Pin in Browse & Edit').check()
  await page.getByLabel('Graph only on startup').check()
  await page.reload()
  await page.locator('.mk-graph-only .graph').waitFor()
  async function dragCurve(selector) {
    const graph=page.locator(selector)
    const handle=graph.locator('.handle').first()
    const before=await handle.getAttribute('aria-valuetext')
    const box=await graph.boundingBox()
    await page.mouse.move(box.x+box.width*.18,box.y+box.height*.8)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width*.45,box.y+box.height*.63,{steps:8})
    await page.mouse.up()
    const after=await handle.getAttribute('aria-valuetext')
    assert.notEqual(before,after)
    assert.ok(Math.abs(Number(after.split(',')[0])-.44)<.035)
  }
  await dragCurve('.mk-graph-only .graph')
  await page.getByLabel('Graph only on startup').uncheck()
  await page.getByRole('tab',{name:'Browse'}).click()
  await page.locator('.mk-pinned-graph .handle').first().waitFor()
  await page.locator('.mk-pinned-graph .handle').first().press('ArrowLeft')
  await dragCurve('.mk-pinned-graph .graph')
  await page.getByRole('tab',{name:'Graph'}).click()
  await page.getByLabel('Pin in Browse & Edit').uncheck()
  await page.getByRole('tab',{name:'Browse'}).click()

  await page.getByLabel('Pixel Motion').check()
  await page.getByRole('button',{name:'Velocity + Zoom'}).click()
  await page.waitForFunction(()=>window.__commands.some(([op,path])=>op==='structure'&&path==='velocity|1|1'))
  await page.reload()

  // 14. Test startup error diagnostic & Refresh focus preservation
  const refreshBtn = page.locator('.mk-refresh-btn').first()
  await page.evaluate(() => { window.__holdInspect = true })
  await refreshBtn.focus()
  await page.keyboard.press('Enter')
  await page.getByText(/Initialising/).waitFor()
  await page.evaluate(() => window.__replyInspect('MK_NAMESPACE'))
  await page.getByText(/Error · Selection unknown/).waitFor()
  await page.locator('.mk-diag-bar').getByText(/JSX namespace missing/).waitFor()
  assert.equal(await refreshBtn.evaluate((el) => el === document.activeElement), true)
  await page.evaluate(() => { window.__holdInspect = false; window.__runtime='26.10x89' })
  await refreshBtn.click()
  await page.getByText(/Unsupported version · Selection unknown/).waitFor()
  await page.locator('.mk-diag-bar').getByText(/Outside AE 26.5–26.9/).waitFor()
  await page.evaluate(() => { window.__runtime='26.5x89' })
  await refreshBtn.click()
  await page.getByText(/Connected/).waitFor()
  const pill=page.locator('.mk-conn-pill')
  if(await pill.getAttribute('aria-expanded')==='false')await pill.click()
  await page.locator('.mk-diag-bar').getByText(/JSX "26.5x89" → 26.5 · Build 89/).waitFor()
  assert.equal(await page.evaluate(()=>window.__commands.length),0)
  await page.locator('.mk-diag-bar').screenshot({path:'/private/tmp/mk-amv-diagnostics.png'})
  await pill.click()

  // 15. Responsive layout probe across ALL 8 required viewport dimensions
  const sizes = [
    [240, 400],
    [280, 500],
    [320, 600],
    [420, 700],
    [600, 500],
    [800, 600],
    [1000, 700],
    [1200, 800],
  ]
  const overflows = []
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const tab of ['Browse', 'Edit', 'Graph']) {
      await page.getByRole('tab', { name: tab }).click()
      await page.waitForTimeout(30)
      const bad = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.mk-app,.mk-header,.mk-tabbar,.mk-bottom-bar,.mk-grid-pane,.mk-edit-layout,.mk-card'))
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
      )
      if (bad.length) overflows.push([`${width}x${height} ${tab}`, bad])
    }
  }
  assert.deepEqual(overflows, [], 'Layout overflow detected: ' + JSON.stringify(overflows))
  assert.deepEqual(errors, [], 'Console/page errors: ' + errors.join('; '))
  assert.deepEqual(external, [], 'Unexpected external requests: ' + external.join('; '))
  console.log('PASS redesigned MotionKit UI across all 8 viewports (24 probes), hover animation, single-click apply, right-click edit, star favorite, Quick Tools, Grid Size persistence, and startup diagnostics.')
} finally {
  await browser.close()
}
