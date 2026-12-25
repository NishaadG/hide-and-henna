/** Pictures of every page, for checking by eye. node scripts/shots.mjs [address] */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const at = process.argv[2] ?? 'http://localhost:8787'
mkdirSync('out/shots', { recursive: true })
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH, args: ['--use-angle=swiftshader', '--use-fake-ui-for-media-stream'] })
const errors = []
const page = async (w, h, touch = false) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch })
  const p = await c.newPage()
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  p.on('pageerror', (e) => errors.push(String(e)))
  return p
}
const shot = (p, name, full = false) => p.screenshot({ path: `out/shots/${name}.png`, fullPage: full })
for (const [kind, w, h] of [['desk', 1440, 860], ['phone', 390, 844]]) {
  const p = await page(w, h, kind === 'phone')
  await p.goto(at)
  await p.waitForTimeout(900)
  await shot(p, `${kind}-1-drawing`)
  await p.waitForTimeout(2600)
  await p.fill('#name', 'Kabir')
  await p.waitForTimeout(350)
  await shot(p, `${kind}-2-typed`)
  await p.waitForTimeout(2000)
  await shot(p, `${kind}-3-full`, true)
  await p.getByRole('button', { name: 'Send it to be found' }).click()
  await shot(p, `${kind}-4-send`)
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: 'Print it to draw' }).click()
  await p.waitForTimeout(400)
  await shot(p, `${kind}-5-print`)
  await p.goto(`${at}/h/demo`)
  await p.waitForTimeout(1500)
  await shot(p, `${kind}-6-invite`)
  await p.getByRole('button', { name: 'Start looking' }).click()
  await p.waitForTimeout(800)
  await shot(p, `${kind}-7-looking`)
}
console.log(errors.length ? errors : 'no errors in the browser')
await b.close()
