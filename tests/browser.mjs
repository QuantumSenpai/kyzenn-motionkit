import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { figma, reels, types } from '../src/core.ts'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 360, height: 740 } })
const errors = [],
  external = [],
  overflow = []
page.setDefaultTimeout(3000)
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('request', (r) => {
  if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:5173/')) external.push(r.url())
})
const $ = (s) => page.locator(s).first(),
  label = (s) => $('[aria-label="' + s + '"]'),
  click = (s) => page.getByRole('button', { name: s, exact: true }).first().click()
const tab = async (s) => {
  const b = $('nav .nav' + s)
  if (await b.isVisible()) await b.click()
  else if (s === 'Settings') await $('header [title=Settings]').click()
  else {
    await click('All sections')
    await $('dialog button:text("' + s + '")').click()
  }
}
const select = (name, v) => label(name).selectOption(v)
async function fits(name) {
  const bad = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        'body,main,nav,header,footer,.dialog,section,.wrap,.row,.fields,.split,.quick,.segments',
      ),
    )
      .filter((e) => e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className || e.tagName, e.scrollWidth - e.clientWidth, e.innerText.slice(0, 28)]),
  )
  if (bad.length) overflow.push([name, bad])
}
const ok = (n) => console.log('PASS', n)
try {
  await page.goto('http://127.0.0.1:5173/')
  await $('nav').waitFor()
  for (const height of [360, 900])
    for (const width of [240, 280, 320, 360, 420, 560, 800, 1200]) {
      await page.setViewportSize({ width, height })
      for (const t of ['Home', 'Motion', 'Reels', 'Typography', 'Media', 'Library', 'Doctor', 'Settings']) {
        await tab(t)
        await fits(width + 'x' + height + ' ' + t)
        if (t === 'Media' || t === 'Library')
          assert.equal(
            await page
              .locator('.segments button')
              .evaluateAll((buttons) =>
                buttons.every((b) => b.scrollWidth <= b.clientWidth + 1 && b.offsetHeight <= 31),
              ),
            true,
            'tab truncation ' + t + ' ' + width,
          )
      }
    }
  console.log('layout', JSON.stringify(overflow.slice(0, 5)))
  ok('128 navigation and layout probes')
  await page.setViewportSize({ width: 360, height: 760 })
  await tab('Home')
  await click('Customize actions')
  await label('Group name').fill('My tools')
  await click('Action group')
  await page.reload()
  await page.getByText('My tools', { exact: true }).waitFor()
  await tab('Settings')
  await click('Eco')
  await page.reload()
  await tab('Settings')
  assert.equal(await $('button:text("Eco")').getAttribute('aria-pressed'), 'true')
  await click('Balanced')
  await click('Pr')
  await tab('Motion')
  assert.ok(await $('footer .primary').isDisabled())
  await tab('Settings')
  await click('AE')
  ok('workspace persistence and host gate')
  await page.keyboard.press('Meta+k')
  await label('Find command').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Find command')
  await page.keyboard.type('crved')
  await page.keyboard.press('Enter')
  await $('.handle').waitFor()
  const handle = await $('.handle').boundingBox()
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x - 45, handle.y - 15, { steps: 6 })
  await page.mouse.up()
  const x = +(await label('X1').inputValue())
  assert.ok(x < 0.6)
  await $('.handle').focus()
  await page.keyboard.press('ArrowRight')
  assert.ok(+(await label('X1').inputValue()) > x)
  await click('Copy curve')
  await click('Reset curve')
  await click('Paste curve')
  assert.ok(+(await label('X1').inputValue()) < 0.6)
  await click('Save preset')
  await label('Preset name').fill('Test easing')
  await click('Save locally')
  await page.reload()
  await tab('Library')
  await $('button[title="Test easing"]').click()
  assert.ok(+(await label('X1').inputValue()) < 0.6)
  ok('palette, keyboard, dragging, paste and saved presets')
  await select('Motion tool', 'Anchor point')
  await click('Bottom right')
  assert.equal(await $('button[title="Bottom right"]').getAttribute('aria-pressed'), 'true')
  await select('Motion tool', 'Layer stagger')
  await label('Duration').fill('2')
  await tab('Reels')
  await tab('Motion')
  assert.equal(await label('Duration').inputValue(), '2')
  await click('Figma')
  for (const n of figma) {
    await select('Figma preset', n)
    await $('.board').waitFor()
  }
  await tab('Typography')
  for (const n of types) {
    await select('Text preset', n)
    await $('.textstage').waitFor()
  }
  for (const text of ['English', 'বাংলা', 'हिन्दी']) {
    await $('textarea').fill(text)
    assert.equal(await $('textarea').inputValue(), text)
    assert.ok((await $('.textstage').textContent()).includes(text))
  }
  ok('20 Figma, 16 text previews, three scripts')
  await tab('Reels')
  for (const n of reels) {
    await select('Reel style', n)
    await $('.shot').waitFor()
  }
  await select('Reel style', 'Photo Mosaic')
  await label('Spacing').fill('10')
  await label('Radius').fill('12')
  assert.equal(await $('.shot').evaluate((e) => e.style.padding), '5px')
  assert.equal(await $('.shot div').evaluate((e) => e.style.borderRadius), '12px')
  await click('Safe')
  assert.ok(await $('.safe').isVisible())
  await $('button:text("Smart planner")').click()
  await label('Target').fill('30')
  await click('Map timing')
  assert.match(await $('.clock').textContent(), /30.00s/)
  await $('button:text("Photo sequence")').click()
  await click('Shuffle')
  await $('.variations button').click()
  assert.equal(await label('Seed').inputValue(), '25')
  for (const ratio of ['9:16', '4:5', 'Custom', '16:9', '1:1']) {
    await select('Aspect ratio', ratio)
    await fits(ratio)
  }
  await click('Demo 160')
  assert.equal(await $('.strip').locator('button').count(), 12)
  await click('All')
  await label('Length').fill('3')
  await click('Remove')
  await page.getByText('Add media to start your reel.').waitFor()
  await $('input[type=file]').setInputFiles('public/photos/0.jpg')
  await $('.shot').waitFor()
  await click('Restart')
  await page.waitForTimeout(300)
  await click('Pause')
  assert.ok(+(await label('Scrub').inputValue()) > 0.1)
  await click('Play')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await $('button[title=Play]').waitFor()
  await page.evaluate(() => {
    delete document.hidden
  })
  const previous = await label('Scrub').inputValue()
  await tab('Home')
  await tab('Reels')
  assert.equal(await label('Scrub').inputValue(), previous)
  ok('16 reel styles, ratios, batch removal, local thumbnail and playback')
  await tab('Media')
  await label('Video URL').fill('invalid')
  assert.ok(await $('main .primary').isDisabled())
  await label('Video URL').fill('https://example.org/demo')
  await $('input[type=checkbox]').check()
  await click('Simulate download')
  await click('Pause')
  await click('Resume')
  await click('Cancel')
  await click('Retry')
  await $('.job').waitFor()
  await click('Cancel')
  await click('Analyse')
  await click('Compare')
  assert.equal(await $('section').locator('.mini').count(), 2)
  ok('mock jobs and demo review')
  await tab('Doctor')
  await select('Severity', 'Error')
  assert.equal(await page.locator('main section').count(), 6)
  await click('Workflow')
  await click('Preview execution order')
  await $('dialog .mix').waitFor()
  await click('Duplicate')
  await click('New')
  await click('Add')
  await click('Save as')
  await label('Preset name').fill('Composite')
  await click('Save locally')
  await tab('Library')
  const download = page.waitForEvent('download')
  await click('Export JSON')
  const downloaded = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.equal(downloaded.version, 1)
  downloaded.name = 'Imported'
  await $('summary').click()
  await $('input[type=file]').setInputFiles({
    name: 'valid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(downloaded)),
  })
  await $('button[title=Imported]').waitFor()
  await label('Search presets').fill('nonesuch')
  await page.getByText('No matching presets').waitFor()
  await $('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"js":"no"}'),
  })
  await page.waitForFunction(() => document.querySelector('footer').innerText.includes('rejected'))
  ok('diagnostics, workflow, empty library, invalid import')
  await page.goto(pathToFileURL('dist/cep/index.html').href)
  await $('nav').waitFor()
  await tab('Reels')
  await $('.shot img').waitFor()
  assert.ok(await $('.shot img').evaluate((el) => el.complete && el.naturalWidth > 0))
  assert.match(await $('main [role=status]').textContent(), /Host unavailable/)
  assert.equal(await page.getByRole('button', { name: 'Apply', exact: true }).isDisabled(), true)
  assert.doesNotMatch(await $('body').innerText(), /Apply demo|Demo 160/)
  ok('CEP file URL assets')
  await page.addInitScript(() => {
    window.__adobe_cep__ = {
      getHostEnvironment: () => JSON.stringify({ appId: 'AEFT', appVersion: '26.5.0' }),
      evalScript: (source, callback) => {
        const [id, command] = source.split('"')[1].split('|')
        window.lastRequest = command
        callback(
          JSON.stringify({
            id,
            command,
            status: 'ok',
            summary: 'Synthetic reply',
            context: {
              version: '26.5.0',
              token: 'test',
              name: 'Synthetic',
              comp: { name: 'Synthetic', width: 640, height: 360, fps: 25, duration: 9 },
              selection: { layers: 1, keys: 0, clips: 0 },
            },
          }),
        )
      },
    }
  })
  await page.reload()
  await page.getByRole('button', { name: 'Anchor point', exact: true }).first().click()
  await click('Apply')
  await page.waitForFunction(() => window.lastRequest === 'motion.anchor-point')
  assert.match(await $('main [role=status]').textContent(), /Synthetic reply/)
  ok('CEP synthetic routing and preview isolation')
  const manifest = JSON.parse(await readFile('dist/uxp/manifest.json', 'utf8'))
  assert.equal(manifest.host.app, 'premierepro')
  await page.addInitScript(() => {
    window.require = (id) => ({
      entrypoints: {
        setup: (e) => {
          window.panel = Object.keys(e.panels)[0]
        },
      },
    })
  })
  await page.goto(pathToFileURL('dist/uxp/' + manifest.main).href)
  assert.equal(await page.evaluate(() => window.panel), manifest.entrypoints[0].id)
  await $('#length').click()
  assert.match(await $('#title').textContent(), /30 s/)
  ok('UXP stub only')
  console.log(JSON.stringify({ errors, external, overflow: overflow.slice(0, 8), count: overflow.length }))
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  assert.equal(overflow.length, 0)
} finally {
  await browser.close()
}
