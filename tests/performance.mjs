import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } })
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  const metrics = async () =>
    Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  await page.goto(pathToFileURL('dist/cep/index.html').href)
  await page.waitForSelector('main')
  const times = [],
    heaps = []
  for (let i = 0; i < 12; i++) {
    const clicks = await page.evaluate(async () => {
      const values = []
      for (let j = 0; j < 10; j++)
        for (const el of document.querySelectorAll('.mk-tabs button')) {
          const start = performance.now()
          el.click()
          await new Promise(requestAnimationFrame)
          values.push(performance.now() - start)
        }
      return values
    })
    times.push(...clicks)
    await page.waitForTimeout(260)
    await client.send('HeapProfiler.collectGarbage')
    const m = await metrics()
    heaps.push([m.JSHeapUsedSize, m.Nodes, m.JSEventListeners])
  }
  const before = await metrics()
  await page.waitForTimeout(2000)
  const after = await metrics()
  // Playback uses explicit preview data. The disconnected CEP package has no media.
  await page.goto('http://127.0.0.1:5173/')
  await page.click('button[aria-label="Settings"]')
      await page.locator('.mk-settings-studios').getByRole('button',{name:'Reels',exact:true}).click()
  await page.click('[title=Play]')
  const samples = await page.evaluate(async () => {
    let changes = 0,
      text = '',
      start = performance.now()
    while (performance.now() - start < 2000) {
      await new Promise(requestAnimationFrame)
      const next = document.querySelector('.clock').textContent
      if (text !== next) {
        text = next
        changes++
      }
    }
    return changes / 2
  })
  await page.click('[title=Pause]')
  times.sort((a, b) => a - b)
  assert.ok(samples > 1)
  console.log(
    JSON.stringify({
      version: browser.version(),
      clicks: times.length,
      msP50: times[Math.floor(times.length * 0.5)],
      msP95: times[Math.floor(times.length * 0.95)],
      max: times.at(-1),
      heaps_nodes_listeners: heaps,
      idleTaskMs: (after.TaskDuration - before.TaskDuration) * 1000,
      idleLayouts: after.LayoutCount - before.LayoutCount,
      clockUpdatesPerSecond: samples,
    }),
  )
} finally {
  await browser.close()
}
