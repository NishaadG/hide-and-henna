import { Hono } from 'hono'
import type { Db } from './db.ts'

const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The same page for every address, but a hunt's link gets its own title for chat previews. */
export function makePages(html: string, getDb: () => Promise<Db>) {
  const app = new Hono()
  const send = (body: string) =>
    new Response(body, {
      headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex',
      },
    })
  app.get('/h/:id', async (c) => {
    let page = html.replace(/(property="og:image" content=")\//, `$1${new URL(c.req.url).protocol === 'http:' && !c.req.header('x-forwarded-proto') ? 'http' : 'https'}://${safe(c.req.header('x-forwarded-host') ?? c.req.header('host') ?? '')}/`)
    try {
      const [h] = await (await getDb()).query<{ sender: string; count: number }>('select sender, cardinality(letters) as count from hunts where id = $1 and (expires_at is null or expires_at > now())', [c.req.param('id')])
      if (h) {
        const title = safe(`${h.sender || 'Someone'} hid a name in this mehndi`), text = safe(`${h.count} letters are lost in the pattern. Can you find them all?`)
        page = page
          .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
          .replace(/(<meta property="og:title" content=")[^"]*/, (_, a) => a + title)
          .replace(/(<meta (?:property="og:description"|name="description") content=")[^"]*/g, (_, a) => a + text)
      }
    } catch (e) {
      console.error('preview text:', (e as Error).message)
    }
    return send(page)
  })
  app.get('/m/:id', () => send(html))
  return app
}
