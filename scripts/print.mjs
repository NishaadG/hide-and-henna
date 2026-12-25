/** Prints the pattern to a PDF, the way a visitor would, to check its true size. */
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: process.env.BROWSER_PATH })
const p = await b.newPage()
await p.goto(process.argv[2] ?? 'http://localhost:8787')
await p.fill('#name', 'Kabir')
await p.waitForTimeout(1500)
await p.getByRole('button', { name: 'Print it to draw' }).click()
await p.waitForTimeout(400)
await p.pdf({ path: 'out/print-8cm.pdf', preferCSSPageSize: true })
await p.locator('#cm').fill('10')
await p.getByText('Ring the hidden letters').click()
await p.pdf({ path: 'out/print-10cm.pdf', preferCSSPageSize: true })
await b.close()
