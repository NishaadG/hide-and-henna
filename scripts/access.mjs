/** Accessibility rules (WCAG 2.2 A and AA) on every screen, on a phone and a desktop. */
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const at = process.argv[2] ?? 'http://localhost:8787', axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH })
let bad = 0
for (const [w, h] of [[1280, 800], [360, 740]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, bypassCSP: true, reducedMotion: 'reduce' })).newPage()
  const check = async (what) => {
    await p.evaluate(axe)
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }))
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    bad += r.violations.length + (wide > 0 ? 1 : 0)
    console.log(`${w}px ${what}: ${r.violations.length ? '' : 'no problems'}${wide > 0 ? ` SCROLLS SIDEWAYS ${wide}px` : ''}`)
    for (const v of r.violations) console.log('   ', v.id, v.impact, v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '').slice(0, 120)).join(' | '))
  }
  await p.goto(at)
  await p.fill('#name', 'Kabir')
  await p.waitForTimeout(1500)
  await check('home')
  for (const n of ['Send it to be found', 'Try it on my hand', 'Print it to draw']) {
    await p.getByRole('button', { name: n }).click()
    await p.waitForTimeout(500)
    await check(n)
    await p.keyboard.press('Escape')
  }
  await p.goto(`${at}/h/demo`)
  await p.waitForTimeout(1200)
  await check('invitation')
  await p.getByRole('button', { name: 'Start looking' }).click()
  await p.waitForTimeout(1200)
  await check('looking')
  await p.goto(`${at}/h/zzzzzzzz`)
  await p.waitForTimeout(800)
  await check('missing hunt')
}
await b.close()
process.exit(bad ? 1 : 0)
