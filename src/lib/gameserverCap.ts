// The gameserver does not rate-limit this website's server, so a bulk page load
// here can overload the game (2026-12-26). Every server-side call to it waits
// for a slot: CALLS_PER_SECOND on average, after a burst of BURST calls.
// Browser calls are not affected: the gameserver limits those per visitor.
const GAMESERVER = new URL(process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com').origin

export const CALLS_PER_SECOND = 10
export const BURST = 100
export const MAX_WAIT_MS = 5_000
// Lists and page sections wait longer: their pages turn a failure into an empty
// section and cache it. A page for one subject fails uncached (a battle page keeps a
// generic title for a minute).
const MAX_LIST_WAIT_MS = 60_000
const ONE_SUBJECT = /^\/api\/((players|factions|wars|treaties)\/|battle\/summary)/

const GAP_MS = 1000 / CALLS_PER_SECOND

export function capGameserverCalls(realFetch: typeof fetch): typeof fetch {
  let nextSlot = 0
  const capped = async (input: RequestInfo | URL, init?: RequestInit) => {
    const { origin, pathname } = new URL(input instanceof Request ? input.url : input)
    if (origin !== GAMESERVER) return realFetch(input, init)
    const now = Date.now()
    nextSlot = Math.max(nextSlot, now - (BURST - 1) * GAP_MS)
    const wait = nextSlot - now
    // Pages treat this like any gameserver failure, and Next.js does not cache it.
    if (wait > (ONE_SUBJECT.test(pathname) ? MAX_WAIT_MS : MAX_LIST_WAIT_MS)) return new Response('Too many pages are loading', { status: 503 })
    nextSlot += GAP_MS
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
    return realFetch(input, init)
  }
  return Object.assign(capped, realFetch)
}
