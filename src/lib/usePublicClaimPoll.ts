import { useEffect, useRef } from 'react'
import { readClaims, type FactionClaim } from './factionClaims'
import type { MapGate } from './gateLanes'
import { useVisiblePoll } from './useVisiblePoll'

type ClaimSystem = { id: string; claims?: FactionClaim[] }

// Keep station markers, live activity and the current chart. The canvas caches
// territory by array identity, so only replace the array when a claim changes.
export function refreshPublicClaims<T extends ClaimSystem>(systems: T[], fresh: ClaimSystem[]): T[] {
  const claimsById = new Map(fresh.map(s => [s.id, readClaims(s.claims)]))
  const next = systems.map(s => {
    const claims = claimsById.get(s.id)
    return !claims || JSON.stringify(s.claims ?? []) === JSON.stringify(claims) ? s : { ...s, claims }
  })
  return next.some((s, i) => s !== systems[i]) ? next : systems
}

// /api/map caches claims for five minutes. Leave the faster activity polls
// independent, and never let a delayed response replace a newer snapshot.
export function usePublicClaimPoll(enabled: boolean, update: (systems: ClaimSystem[], gates: MapGate[]) => void) {
  const pending = useRef<AbortController | null>(null)
  const nextPoll = useRef(0)
  useEffect(() => {
    nextPoll.current = Date.now() + 300_000
    return () => pending.current?.abort()
  }, [enabled])
  useVisiblePoll(async () => {
    if (!enabled || pending.current || Date.now() < nextPoll.current) return
    const request = new AbortController()
    pending.current = request
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'}/api/map`,
        { signal: request.signal },
      )
      if (!response.ok) return
      const { systems, gates } = await response.json()
      if (!request.signal.aborted && Array.isArray(systems) && systems.length) update(systems, gates ?? [])
    } catch {
      // Keep the last good claims until the next poll.
    } finally {
      nextPoll.current = Date.now() + 300_000
      pending.current = null
    }
  }, 15_000)
}
