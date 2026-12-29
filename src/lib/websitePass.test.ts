import { afterEach, expect, test } from 'bun:test'
import { fetchWithPass } from './websitePass'

const g = globalThis as unknown as Record<string, unknown>
const original = { fetch: g.fetch, window: g.window, document: g.document }

afterEach(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete g[key]
    else g[key] = value
  }
})

/** A browser and a game server with the check on. `cookies: false` drops the pass. */
function setup({ cookies }: { cookies: boolean }) {
  const seen = { checks: 0, tokens: [] as unknown[] }
  const button: { onclick?: () => void } = {}
  let hasPass = false
  g.document = {
    createElement: (tag: string) => Object.assign(tag === 'button' ? button : {}, { style: {}, remove() {} }),
    body: { append() {} },
  }
  g.window = {
    turnstile: {
      render(_box: unknown, options: { sitekey: string; callback: (token: string) => void }) {
        seen.checks++
        setTimeout(() => options.callback(`solved ${options.sitekey}`), 5)
        return 'widget'
      },
      remove() {},
    },
  }
  g.fetch = async (input: string, init: RequestInit) => {
    expect(init.credentials).toBe('include')
    if (new URL(input).pathname !== '/api/website-pass') {
      return hasPass ? Response.json({ ok: true }) : Response.json({ error: 'website_only' }, { status: 403 })
    }
    if (init.method !== 'POST') return Response.json({ valid: hasPass, site_key: 'key' })
    seen.tokens.push(JSON.parse(String(init.body)).token)
    hasPass = cookies
    return new Response(null, { status: 204 })
  }
  return { seen, button, allowCookies: () => { cookies = true } }
}

test('requests without a pass share one browser check, then retry', async () => {
  const { seen } = setup({ cookies: true })
  const responses = await Promise.all([fetchWithPass('/api/events'), fetchWithPass('/api/map/activity')])
  expect(responses.map(r => r.status)).toEqual([200, 200])
  expect(seen).toEqual({ checks: 1, tokens: ['solved key'] })
})

test('after a failure the check runs again only when the visitor asks', async () => {
  const { seen, button, allowCookies } = setup({ cookies: false })
  for (let i = 0; i < 3; i++) await expect(fetchWithPass('/api/events')).rejects.toThrow('not stored')
  expect(seen.checks).toBe(1)
  allowCookies()
  button.onclick?.()
  expect((await fetchWithPass('/api/events')).status).toBe(200)
  expect(seen.checks).toBe(2)
})
