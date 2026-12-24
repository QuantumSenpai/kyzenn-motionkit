import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
export async function testDock(session) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } }),
    errors = []
  try {
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => errors.push(e.message))
    const btn = (name) => page.getByRole('button', { name, exact: true }).first()
    const tab = (n) => page.locator('.mediaTabs').getByRole('button', { name: n, exact: true }).click()
    const open = async (n) => {
      const b = page.locator('nav .nav' + n)
      if (await b.isVisible()) await b.click()
      else {
        await btn('All sections').click()
        await page.locator('dialog').getByRole('button', { name: n, exact: true }).click()
      }
    }
    const overflow = async () =>
      assert.deepEqual(
        await page.evaluate(() =>
          [...document.querySelectorAll('main,.dock,section')]
            .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className),
        ),
        [],
      )
    await page.goto('http://127.0.0.1:4183/')
    await open('Media')
    await page.getByLabel('Session key').fill('invalid')
    await btn('Connect companion').click()
    await page.getByText(/Paste the session/).waitFor()
    await page.getByLabel('Session key').fill(session)
    await btn('Connect companion').click()
    await page.locator('.mediaTabs').waitFor()
    assert.ok(!(await btn('Download video').isEnabled()))
    await page.getByLabel('Single YouTube URL').fill('https://invalid.example/')
    await btn('I have permission · non-music video only').click()
    await btn('Inspect formats').click()
    await page.getByText(/Use one HTTPS/).waitFor()
    console.log('PASS pairing, disabled download, local URL rejection')
    for (const width of [280, 360, 420, 800]) {
      await page.setViewportSize({ width, height: 780 })
      for (const n of ['Convert', 'Proxies', 'Analyse', 'Queue', 'History', 'Download']) {
        await tab(n)
        await overflow()
      }
      await open('Doctor')
      await overflow()
      await open('Media')
    }
    console.log('PASS 28 production Media Dock and Doctor layout checks')
    await tab('Analyse')
    await btn('Select shown').click()
    await btn('Analyse · 7').click()
    await btn('History · 7').waitFor()
    await tab('Analyse')
    await page.locator('.reviewImage').first().waitFor()
    await btn('Accept').click()
    await btn('Event plan · 1 accepted').waitFor()
    await btn('See match').click()
    await page.locator('.compare img').nth(1).waitFor()
    await page.getByLabel('Orientation', { exact: true }).selectOption('Portrait')
    await page.getByLabel('Sort', { exact: true }).selectOption('Score')
    await overflow()
    await open('Doctor')
    await page
      .getByText(/Average and nominal/)
      .first()
      .waitFor()
    await page.getByLabel('Processing profile').selectOption('Eco')
    await page.getByText(/One heavy job · Eco/).waitFor()
    console.log('PASS duplicate comparison, review, video, VFR finding and Eco')
    await open('Media')
    await tab('Convert')
    await btn('None').click()
    await page.locator('.asset button').filter({ hasText: 'variable.mp4' }).first().click()
    await page.getByLabel('Format', { exact: true }).selectOption('ProRes LT')
    await page.getByLabel('Base name · optional').fill('browser')
    await btn('Convert · 1').click()
    await btn('History · 8').waitFor()
    await tab('History')
    await page
      .getByText(/browser-converted.mov/)
      .first()
      .waitFor()
    await tab('Convert')
    await btn('Convert · 1').click()
    await btn('History · 9').waitFor()
    await tab('History')
    await page
      .getByText(/Output exists/)
      .first()
      .waitFor()
    await btn('Retry · 3 left').click()
    await btn('History · 9').waitFor()
    await tab('Proxies')
    await page.getByLabel('Height (px)').selectOption('540')
    await btn('Proxies · 1').click()
    await btn('History · 10').waitFor()
    await tab('History')
    await page
      .getByText(/Attach manually/)
      .first()
      .waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS conversion, collision, retry and verified proxy controls')
  } catch (e) {
    console.error((await page.locator('main').innerText()).slice(0, 700), errors)
    throw e
  } finally {
    await browser.close()
  }
}
