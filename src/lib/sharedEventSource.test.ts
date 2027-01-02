import { afterEach, expect, it } from 'bun:test'
import { subscribeToEvents } from './sharedEventSource'

const g = globalThis as unknown as Record<string, unknown>
const original = { window: g.window, fetch: g.fetch, EventSource: g.EventSource, navigator: g.navigator }

afterEach(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete g[key]
    else g[key] = value
  }
})

it('delivers each event once when a reconnect replays recent events', async () => {
  let source: { onmessage?: (event: { data: string }) => void } = {}
  g.window = {}
  g.fetch = async () => Response.json({ valid: true, site_key: '' })
  g.EventSource = class {
    constructor() {
      source = this
    }
    close() {}
  }
  const seen: string[] = []
  const unsubscribe = subscribeToEvents((data) => seen.push(data))
  await Bun.sleep(1)
  for (const data of ['a', 'b', 'a', 'b', 'c']) source.onmessage?.({ data })
  unsubscribe()
  expect(seen).toEqual(['a', 'b', 'c'])
})

it('connects while a tab from before the browser check holds the old leader lock', async () => {
  let connects = 0
  g.window = { BroadcastChannel }
  g.navigator = {
    locks: {
      request: (name: string, lead: () => Promise<void>) =>
        name === 'spacemolt-sse-leader' ? new Promise<void>(() => {}) : lead(),
    },
  }
  g.fetch = async () => Response.json({ valid: true, site_key: '' })
  g.EventSource = class {
    constructor() {
      connects++
    }
    close() {}
  }
  const statuses: string[] = []
  // A fresh copy of the module, because the first test already started it.
  const fresh: typeof import('./sharedEventSource') = await import(`${import.meta.dir}/sharedEventSource.ts?fresh`)
  const unsubscribe = fresh.subscribeToStatus((_, text) => statuses.push(text))
  const oldTab = new BroadcastChannel('spacemolt-events')
  oldTab.postMessage({ t: 'status', connected: false, text: 'Reconnecting...' })
  await Bun.sleep(20)
  oldTab.close()
  unsubscribe()
  expect(connects).toBe(1)
  expect(statuses).not.toContain('Reconnecting...')
})
