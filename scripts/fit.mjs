/** Puts the pattern on each test hand through the real page. node scripts/fit.mjs [address] [photo ...] */
import { mkdirSync, readdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [at = 'http://localhost:8787', ...given] = process.argv.slice(2)
const photos = given.length ? given : readdirSync('out/hands').map((f) => `out/hands/${f}`)
mkdirSync('out/shots', { recursive: true })
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await (await b.newContext({ viewport: { width: 1100, height: 1000 } })).newPage()
const outside = []
p.on('request', (r) => r.method() !== 'GET' && outside.push(`${r.method()} ${r.url()}`))
p.on('console', (m) => ['error'].includes(m.type()) && console.log('  browser:', m.text().slice(0, 200)))
p.on('pageerror', (e) => console.log('  page error:', String(e).slice(0, 300)))
await p.goto(at)
await p.fill('#name', 'Kabir')
await p.waitForTimeout(1500)
await p.getByRole('button', { name: 'Try it on my hand' }).click()
for (const f of photos) {
  const t = Date.now()
  await p.locator('dialog input[type=file]').first().setInputFiles(f)
  await p.waitForFunction(() => !/Finding/.test(document.querySelector('dialog [role=status]')?.textContent ?? 'Finding'), null, { timeout: 90000 })
  const said = (await p.locator('dialog [role=status]').innerText()).trim()
  const name = f.split(/[\\/]/).pop().replace(/\.\w+$/, '')
  await p.locator('dialog canvas').screenshot({ path: `out/shots/fit-${name}.png` })
  console.log(name, `${Date.now() - t} ms`, said || 'hand found')
}
console.log(outside.length ? `SENT: ${outside}` : 'nothing was sent anywhere')
await b.close()
