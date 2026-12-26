import { capGameserverCalls } from '@/lib/gameserverCap'

// Next.js runs this before it wraps fetch with its data cache, so the cap counts
// only calls that reach the network, not cache hits.
export function register() {
  globalThis.fetch = capGameserverCalls(globalThis.fetch)
}
