/** Makes web/public/share.jpg, the picture shown under a shared link. Needs the local site running. */
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH })
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.goto(process.argv[2] ?? 'http://localhost:8787')
await p.fill('#name', 'Aanya')
await p.waitForTimeout(6000)
await p.evaluate(async () => {
  const from = document.querySelector('.stage canvas'), to = document.createElement('canvas')
  to.width = from.width; to.height = from.height
  to.getContext('2d').drawImage(from, 0, 0)
  document.body.innerHTML = '<div id="s"><div><p class="mark">Hide &amp; Henna</p><h1>There is a name hidden in this mehndi.</h1></div></div>'
  const s = document.getElementById('s')
  s.style.cssText = 'position:relative;width:1200px;height:630px;overflow:hidden;background:var(--leaf)'
  s.firstChild.style.cssText = 'position:absolute;left:64px;top:92px;width:560px;display:grid;gap:26px'
  s.querySelector('h1').style.cssText = 'font-size:82px;line-height:1.03'
  s.querySelector('.mark').style.cssText = 'font-size:34px'
  to.style.cssText = 'position:absolute;right:20px;top:26px;width:560px;height:auto'
  s.append(to)
  await document.fonts.ready
})
await p.waitForTimeout(300)
await p.screenshot({ path: 'web/public/share.jpg', type: 'jpeg', quality: 86 })
await b.close()
