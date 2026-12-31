import { afterEach, expect, it } from 'bun:test'
import { subscribeToEvents } from './sharedEventSource'

const g = globalThis as unknown as Record<string, unknown>
const original = { window: g.window, fetch: g.fetch, EventSource: g.EventSource }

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
