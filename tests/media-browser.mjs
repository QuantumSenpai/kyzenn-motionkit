import {pathToFileURL} from 'node:url'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
export async function testDock(session,makeAudio) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } }),
    errors = []
  try {
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => errors.push(e.message))
    const btn = (name) => page.getByRole('button', { name, exact: true }).first()
    const tab = (n) => page.locator('.mediaTabs').getByRole('button', { name: n, exact: true }).click()
    const open = async (n) => {
      await page.locator('button[aria-label="Settings"]').click()
      await page.locator('.mk-settings-studios').getByRole('button',{name:n,exact:true}).click()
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
    await page.addInitScript(audioPath=>{
      window.markerRequests=[]
      window.__adobe_cep__={getHostEnvironment:()=>'{"appId":"AEFT","appVersion":"26.5.0"}',evalScript:(script,reply)=>{
        const [id,command,,data]=script.split('"')[1].split('|').map(decodeURIComponent)
        if(command==='beats')window.markerRequests.push(data)
        reply(JSON.stringify({id,command,status:'ok',summary:'Fixture',context:{token:'audio',name:'Test',version:'26.5.0',
          audioPath,selection:{layers:1,keys:0,clips:0},comp:{name:'Test',width:640,height:360,duration:5,fps:24}}}))
      }}
    },makeAudio())
    await page.goto(pathToFileURL('dist/cep-owner/index.html').href)
    await open('Media')
    await page.getByLabel('Session key').fill(session)
    await btn('Connect companion').click()
    await page.locator('.mediaTabs').waitFor()
    await page.locator('.mk-tab:first-child').click()
    if(await page.locator('.mk-drawer-toggle').isVisible())await btn('Toggle preset folders').click()
    await page.locator('[data-folder-id="audio/beats"]').click()
    await page.locator('.mk-card[data-preset="beat:detect"]').click()
    await page.waitForFunction(()=>window.markerRequests.length===1)
    const samples=await page.evaluate(()=>window.markerRequests[0].split('|').at(-1).split(',').map(Number))
    assert.deepEqual(samples,[0,8000,16000,24000,32000,40000,48000,56000])
    assert.deepEqual(errors,[])
    console.log('PASS selected audio fixture → real companion → eight timed samples in one synthetic CEP request')
  } catch (e) {
    console.error((await page.locator('main').innerText({timeout:500}).catch(()=>'' )).slice(0, 700), errors)
    throw e
  } finally {
    await browser.close()
  }
}
