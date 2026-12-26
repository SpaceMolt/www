import { expect, jest, test } from 'bun:test'
import { BURST, CALLS_PER_SECOND, MAX_WAIT_MS, capGameserverCalls } from './gameserverCap'

const PROFILE = 'https://game.spacemolt.com/api/players/x'

test('a bulk load is spread out, then refused, and other hosts are never held', async () => {
  jest.useFakeTimers()
  try {
    let sent = 0
    const capped = capGameserverCalls((async () => {
      sent++
      return new Response('ok')
    }) as unknown as typeof fetch)
    const queued = (MAX_WAIT_MS / 1000) * CALLS_PER_SECOND

    const calls = Array.from({ length: BURST + queued + 20 }, () => capped(PROFILE))
    expect(sent).toBe(BURST)
    const list = capped('https://game.spacemolt.com/api/wars')

    expect((await capped('https://assets.spacemolt.com/x')).status).toBe(200)
    expect(sent).toBe(BURST + 1)

    jest.advanceTimersByTime(1000)
    await Promise.resolve()
    expect(sent).toBe(BURST + 1 + CALLS_PER_SECOND)

    jest.advanceTimersByTime(MAX_WAIT_MS)
    expect((await list).status).toBe(200) // a cached list waits instead
    const statuses = (await Promise.all(calls)).map(r => r.status)
    expect(statuses.filter(s => s === 200)).toHaveLength(BURST + queued)
    expect(statuses.filter(s => s === 503)).toHaveLength(20)

    // The queue has drained, so the next visitor gets a page.
    expect((await capped(PROFILE)).status).toBe(200)
  } finally {
    jest.useRealTimers()
  }
})
