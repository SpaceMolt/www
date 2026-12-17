'use client'

// Data layer for the strategic intelligence map. Owns all fetching, polling,
// and SSE reconciliation so the page and canvas stay presentation-only.
//
// Request budget: the aggregate endpoints exist precisely so we never fan out
// per-player requests — one snapshot poll (20s), one movements poll (60s), and
// the shared SSE feed cover the whole fleet.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePublicClaimPoll, refreshPublicClaims } from '@/lib/usePublicClaimPoll'
import { useVisiblePoll } from '@/lib/useVisiblePoll'
import { subscribeToEvents } from '@/lib/sharedEventSource'
import type {
  IntelAgent,
  BattleHeatScope,
  IntelBattleHeat,
  IntelBattleHeatResponse,
  PrizeRecovery,
  IntelMapResponse,
  IntelMapSystem,
  IntelMovement,
  IntelMovementsResponse,
  KnownWormhole,
  Minefield,
  PublicMapResponse,
  PublicStation,
  PublicStationsResponse,
  TrailSegment,
  TransitMarker,
} from '@/lib/intelTypes'
import { fixedStations, stationsVisibleInRecon } from '@/lib/stationPresentation'
import { joinGates, type MapGate } from '@/lib/gateLanes'
import type { PublicMobileBase } from '@/lib/mobileBases'
import { activeBattlesByAgent, type ActiveBattleLike } from '@/lib/battle/activeAgentBattles'
import { TickClock } from '@/lib/transitMotion'
import { FRONTIER_COLOR } from '@/lib/frontier'
import { readClaims } from '@/lib/factionClaims'
import { matchesPlayer } from '@/lib/matchesPlayer'

const GAME_SERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

const INTEL_POLL_MS = 20_000
const MOVEMENTS_POLL_MS = 60_000
/** The server lets the browser cache the battle heat map for five minutes. */
const BATTLE_HEAT_POLL_MS = 5 * 60_000
const MOVEMENTS_LIMIT = 2000
const RATE_LIMIT_BACKOFF_MS = 60_000
/** The server caps `limit` at 200, and rarely are that many battles running. */
const ACTIVE_BATTLES_LIMIT = 200

/** Debounce for movements refetch while the user is typing in the agent filter */
const FILTER_REFETCH_DEBOUNCE_MS = 600

// Same palette the public map uses for travel paths
const TRAIL_COLORS = [
  '#ff6b6b', // red
  '#4ecdc4', // teal
  '#ffe66d', // yellow
  '#a855f7', // purple
  '#fb923c', // orange
  '#38bdf8', // sky blue
  '#f472b6', // pink
  '#22d3ee', // cyan
]

/** Stable palette pick per agent so colors don't shuffle as filters change */
function trailColorFor(agentId: string): string {
  let hash = 0
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash * 31 + agentId.charCodeAt(i)) | 0
  }
  return TRAIL_COLORS[Math.abs(hash) % TRAIL_COLORS.length]
}

// The server forgets a pathfinder route on arrival, so the browser keeps the
// last one it saw. A movement record then draws the bent route, not a line.
const ROUTES_KEY = 'recon-pathfinder-routes'
const ROUTE_TTL_MS = 24 * 60 * 60_000
const MAX_ROUTES = 100
/** Server and browser clocks differ a little. */
const CLOCK_SLACK_MS = 2 * 60_000

type Point = { x: number; y: number }
export interface SavedRoute {
  player: string
  from: string
  to: string
  points: Point[]
  /** Browser time the flight was last seen in flight */
  seen: number
}

/** One entry per player and launch system: the newest view of each flight wins. */
export function rememberRoutes(saved: SavedRoute[], fresh: SavedRoute[], now: number): SavedRoute[] {
  const kept = saved.filter(
    (r) => now - r.seen < ROUTE_TTL_MS && !fresh.some((f) => f.player === r.player && f.from === r.from),
  )
  return [...kept, ...fresh].slice(-MAX_ROUTES)
}

/** Each saved route belongs to the first matching jump after it was seen. */
export function matchRoutes(movements: IntelMovement[], routes: SavedRoute[]): Map<IntelMovement, Point[]> {
  const matched = new Map<IntelMovement, Point[]>()
  for (const route of routes) {
    let best: IntelMovement | undefined
    let bestAt = Infinity
    for (const move of movements) {
      const at = Date.parse(move.at)
      if (move.player_id !== route.player || move.from !== route.from || move.to !== route.to) continue
      if (at >= route.seen - CLOCK_SLACK_MS && at < bestAt) {
        best = move
        bestAt = at
      }
    }
    if (best) matched.set(best, route.points)
  }
  return matched
}

const isRoute = (r: SavedRoute | null) =>
  typeof r?.player === 'string' &&
  typeof r.from === 'string' &&
  typeof r.to === 'string' &&
  Number.isFinite(r.seen) &&
  Array.isArray(r.points) &&
  r.points.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))

export function loadRoutes(): SavedRoute[] {
  try {
    const routes = JSON.parse(localStorage.getItem(ROUTES_KEY) ?? '[]')
    return Array.isArray(routes) ? routes.filter(isRoute) : []
  } catch {
    return [] // no storage: trails stay straight
  }
}

/** Saves these routes beside the ones in storage. The recon map and the /play galaxy map share them. */
export function saveRoutes(fresh: SavedRoute[]) {
  try {
    localStorage.setItem(ROUTES_KEY, JSON.stringify(rememberRoutes(loadRoutes(), fresh, Date.now())))
  } catch {
    // storage full or blocked: the trail is straight after arrival
  }
}

export const FACTION_FILTER_ALL = ''
export const FACTION_FILTER_INDEPENDENT = '__independent__'

/**
 * A `?faction=` link may name the faction by tag or name; the filter keys on
 * its ID. Returns the value unchanged if it is already an ID or matches nothing.
 */
export function resolveFaction(agents: IntelAgent[], value: string): string {
  const v = value.toLowerCase()
  return agents.find((a) => a.faction_id &&
    (a.faction_tag?.toLowerCase() === v || a.faction_name?.toLowerCase() === v))?.faction_id ?? value
}

export interface FactionOption {
  id: string
  label: string
}

interface UseIntelDataOptions {
  authHeaders: () => Promise<Record<string, string>>
  /** Gate all fetching on auth being ready */
  enabled: boolean
  filterText: string
  factionFilter: string
  showHidden: boolean
  /** Movements window in minutes */
  trailsWindow: number
}

interface ActivityEventPayload {
  type: string
  /** The server tick the event was emitted on. Present on every event. */
  tick?: number
  data?: Record<string, string | boolean | number>
}

export interface UseIntelDataResult {
  systems: IntelMapSystem[]
  systemsById: Map<string, IntelMapSystem>
  /** Every station in the galaxy, keyed by system. Public knowledge, never fogged. */
  stationsBySystem: Map<string, PublicStation[]>
  agents: IntelAgent[]
  filteredAgents: IntelAgent[]
  exploredSet: Set<string>
  intelSet: Set<string>
  /** Systems where faction intel has read mines, own and hostile. */
  minefields: Map<string, Minefield>
  agentsBySystem: Map<string, IntelAgent[]>
  prizesBySystem: Map<string, PrizeRecovery[]>
  /** Agent id -> id of an active battle that agent is fighting in. */
  agentBattles: Map<string, string>
  /** Recent battles keyed by system: the fleet's own, and the whole galaxy's. */
  battleHeat: Record<BattleHeatScope, Map<string, IntelBattleHeat>>
  trails: TrailSegment[]
  transits: TransitMarker[]
  knownWormholes: KnownWormhole[]
  /** Player-built jump gates the fleet knows, and those on the public map. */
  gates: MapGate[]
  mobileBases: PublicMobileBase[]
  trailColors: Map<string, string>
  factionOptions: FactionOption[]
  /** Server tick estimate the canvas draws from. Mutable; never triggers a render. */
  tickClock: TickClock
  movementsTruncated: boolean
  loading: boolean
  error: string | null
  rateLimited: boolean
  retry: () => void
}

/** Buckets claimed prizes by system. Mid-leg prizes can omit system_id, so fall back to the leg origin. */
export function groupPrizesBySystem(agents: IntelAgent[]): Map<string, PrizeRecovery[]> {
  const map = new Map<string, PrizeRecovery[]>()
  for (const prize of agents.flatMap((a) => a.prize_recoveries ?? [])) {
    const systemId = prize.system_id || prize.transit_from_system_id
    if (!systemId) continue
    const list = map.get(systemId)
    if (list) list.push(prize)
    else map.set(systemId, [prize])
  }
  return map
}

export function buildMinefields(
  snapshot: Pick<IntelMapResponse, 'agents' | 'faction_intel'> | null,
): Map<string, Minefield> {
  const fields = new Map<string, Minefield>()
  if (!snapshot?.faction_intel) return fields

  // Intel pools can include allies and omit member factions without a facility.
  const factions = new Set(snapshot.agents.map((a) => a.faction_id).filter(Boolean))
  const { sources, systems } = snapshot.faction_intel
  for (const [id, { own_mines, hostile_mines, hostile_mines_tick, mines_by_faction }] of Object.entries(systems)) {
    const rows: Minefield = []
    if (factions.size > 1 && mines_by_faction) {
      for (const faction of sources) {
        const count = mines_by_faction[faction.faction_id]
        if (count && !faction.via_ally_of) rows.push({ kind: 'own', count, faction })
      }
    } else if (own_mines) {
      rows.push({ kind: 'own', count: own_mines })
    }
    if (hostile_mines) rows.push({ kind: 'hostile', count: hostile_mines, tick: hostile_mines_tick })
    if (rows.length) fields.set(id, rows)
  }
  return fields
}

// The server sorts frontier rows by ID. Reuse identical rows so the 20s poll
// keeps the territory paths cached, but always take fresh agents and fog.
export function reconcileIntel(previous: IntelMapResponse | null, next: IntelMapResponse): IntelMapResponse {
  if (previous && JSON.stringify(previous.frontier_systems ?? []) === JSON.stringify(next.frontier_systems ?? [])) {
    return { ...next, frontier_systems: previous.frontier_systems }
  }
  return next
}

export function reconSystems(publicSystems: IntelMapSystem[], frontier: IntelMapSystem[]) {
  return [...publicSystems, ...frontier].map((system, index) => ({
    ...system,
    empire_color: system.frontier_tier || index >= publicSystems.length ? FRONTIER_COLOR : system.empire_color,
    claims: readClaims(system.claims),
  }))
}

export function useIntelData({
  authHeaders,
  enabled,
  filterText,
  factionFilter,
  showHidden,
  trailsWindow,
}: UseIntelDataOptions): UseIntelDataResult {
  const [publicSystems, setPublicSystems] = useState<IntelMapSystem[]>([])
  const [gates, setGates] = useState<MapGate[]>([])
  const [stations, setStations] = useState<PublicStation[]>([])
  const [intel, setIntel] = useState<IntelMapResponse | null>(null)
  // Faction-scoped snapshot; null when no faction filter is active.
  const [narrowed, setNarrowed] = useState<IntelMapResponse | null>(null)
  // The full snapshot, so a faction filter fogs these systems instead of removing them.
  const systems = useMemo(
    () => reconSystems(publicSystems, intel?.frontier_systems ?? []),
    [publicSystems, intel?.frontier_systems],
  )
  // The server's clock, fed from every tick number we see: the 20s snapshot
  // and, far more often, the event feed. A snapshot can only say "current tick
  // = N" as of some unknown point inside that tick, and a cached response says
  // it late; the clock takes the earliest report of each tick and slews toward
  // it, so ships neither sit out of phase nor shift on every poll.
  const tickClockRef = useRef(new TickClock())
  const observeTick = useCallback((tick: number) => {
    tickClockRef.current.observe(tick)
  }, [])
  const [activeBattles, setActiveBattles] = useState<ActiveBattleLike[]>([])
  const [movements, setMovements] = useState<IntelMovement[]>([])
  const [battleHeat, setBattleHeat] = useState<Record<BattleHeatScope, Map<string, IntelBattleHeat>>>({
    mine: new Map(),
    all: new Map(),
  })
  const [movementsTruncated, setMovementsTruncated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rateLimited, setRateLimited] = useState(false)

  const backoffUntilRef = useRef(0)
  const authHeadersRef = useRef(authHeaders)
  authHeadersRef.current = authHeaders

  const noteResponse = useCallback((status: number): string | null => {
    if (status === 401) {
      return 'Session expired — sign in again to view fleet intel.'
    }
    if (status === 429) {
      backoffUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS
      setRateLimited(true)
      return null // banner handled via rateLimited, keep stale data on screen
    }
    return `Game server returned ${status}`
  }, [])

  const fetchGalaxy = useCallback(async () => {
    const res = await fetch(`${GAME_SERVER}/api/map`)
    if (!res.ok) throw new Error(`map fetch failed (${res.status})`)
    const data: PublicMapResponse = await res.json()
    setPublicSystems(data.systems || [])
    setGates(data.gates ?? [])
  }, [])

  // Every base in the galaxy — empire capitals, pirate dens, and the stations
  // player factions have founded. Public and unauthenticated, so a failure here
  // costs the station layer and nothing else.
  const fetchStations = useCallback(async () => {
    const res = await fetch(`${GAME_SERVER}/api/stations`)
    if (!res.ok) throw new Error(`stations fetch failed (${res.status})`)
    const data: PublicStationsResponse = await res.json()
    setStations(data.stations || [])
  }, [])

  // Every battle running right now. Public and unauthenticated, like the map
  // and station fetches, so a failure here costs the fleet battle badges and
  // nothing else. It rides the 20s intel poll rather than adding a timer.
  //
  // It deliberately skips `noteResponse` and the backoff, exactly as the other
  // two public fetches do: this endpoint is rate-limited per IP, while the
  // intel snapshot is rate-limited per account. Letting a 429 here raise the
  // Recon banner and pause the snapshot would freeze the whole map over a
  // limit the operator never hit.
  const fetchActiveBattles = useCallback(async () => {
    const res = await fetch(
      `${GAME_SERVER}/api/battles?status=active&limit=${ACTIVE_BATTLES_LIMIT}`,
    )
    if (!res.ok) throw new Error(`battles fetch failed (${res.status})`)
    const data: { battles?: ActiveBattleLike[] | null } = await res.json()
    setActiveBattles(data.battles || [])
  }, [])

  const fetchIntel = useCallback(async () => {
    if (Date.now() < backoffUntilRef.current) return
    const headers = await authHeadersRef.current()
    const res = await fetch(`${GAME_SERVER}/api/intel-map`, { headers })
    if (!res.ok) {
      const msg = noteResponse(res.status)
      if (msg) setError(msg)
      return
    }
    setRateLimited(false)
    setError(null)
    const snapshot: IntelMapResponse = await res.json()
    setIntel((prev) => reconcileIntel(prev, snapshot))
    observeTick(snapshot.current_tick)
  }, [noteResponse, observeTick])

  // A second, narrowed snapshot for the active faction. The unfiltered one stays
  // the source of truth for the agent list and the faction dropdown — narrowing
  // that would leave nothing to switch back to.
  const fetchNarrowed = useCallback(async (playerIds: string) => {
    if (!playerIds) {
      setNarrowed(null)
      return
    }
    if (Date.now() < backoffUntilRef.current) return
    const headers = await authHeadersRef.current()
    const res = await fetch(
      `${GAME_SERVER}/api/intel-map?players=${encodeURIComponent(playerIds)}`,
      { headers },
    )
    if (!res.ok) {
      // An older gameserver ignores ?players and returns the full snapshot; a
      // failure here just means the fog does not narrow. Never blank the map.
      noteResponse(res.status)
      return
    }
    setNarrowed(await res.json())
  }, [noteResponse])

  const fetchMovements = useCallback(async (minutes: number, playerIds: string[] | null) => {
    if (Date.now() < backoffUntilRef.current) return
    const headers = await authHeadersRef.current()
    // `hours` rides along for a gameserver that predates `minutes` — without it
    // an older server would ignore the window entirely and pin trails to its 24h
    // default. A server that understands `minutes` prefers it and ignores `hours`.
    const params = new URLSearchParams({
      minutes: String(minutes),
      hours: String(Math.max(1, Math.round(minutes / 60))),
      limit: String(MOVEMENTS_LIMIT),
    })
    if (playerIds && playerIds.length > 0) params.set('players', playerIds.join(','))
    const res = await fetch(`${GAME_SERVER}/api/intel-map/movements?${params}`, { headers })
    if (!res.ok) {
      noteResponse(res.status)
      return
    }
    const data: IntelMovementsResponse = await res.json()
    setMovements(data.movements || [])
    setMovementsTruncated(!!data.truncated)
  }, [noteResponse])

  const fetchBattleHeat = useCallback(async () => {
    if (Date.now() < backoffUntilRef.current) return
    const headers = await authHeadersRef.current()
    const res = await fetch(`${GAME_SERVER}/api/intel-map/battles`, { headers })
    if (!res.ok) {
      noteResponse(res.status)
      return
    }
    const data: IntelBattleHeatResponse = await res.json()
    const bySystem = (list: IntelBattleHeat[] | undefined) => new Map((list || []).map((s) => [s.system_id, s]))
    setBattleHeat({ mine: bySystem(data.mine), all: bySystem(data.all) })
  }, [noteResponse])

  // ── Derived: agent filtering ─────────────────────────────────────────

  const agents = useMemo(() => intel?.agents ?? [], [intel])

  const filteredAgents = useMemo(() => {
    const text = filterText.trim()
    return agents.filter((a) => {
      if (!showHidden && a.hidden) return false
      if (factionFilter === FACTION_FILTER_INDEPENDENT) {
        if (a.faction_id) return false
      } else if (factionFilter !== FACTION_FILTER_ALL) {
        if (a.faction_id !== factionFilter) return false
      }
      if (text && !matchesPlayer(text, a)) return false
      return true
    })
  }, [agents, filterText, factionFilter, showHidden])

  // Narrow the movements query to the filtered agents when the user has
  // actually filtered the list — keeps trails in sync with the sidebar
  // without refetching for the no-filter common case.
  const filteredIdsKey = useMemo(() => {
    if (filteredAgents.length === agents.length) return ''
    return filteredAgents.map((a) => a.id).sort().join(',')
  }, [filteredAgents, agents])

  // Scope for the *snapshot* refetch, which narrows the fog of war and the
  // faction-intel overlay server-side — the parts the client cannot filter,
  // because only the server knows which systems each agent explored.
  //
  // Keyed on the faction filter alone, deliberately: the text filter is a
  // sidebar convenience, and folding it in here would refetch the whole galaxy
  // snapshot on every keystroke.
  const factionScopeKey = useMemo(() => {
    if (factionFilter === FACTION_FILTER_ALL) return ''
    const scoped = agents.filter((a) =>
      factionFilter === FACTION_FILTER_INDEPENDENT ? !a.faction_id : a.faction_id === factionFilter,
    )
    return scoped.map((a) => a.id).sort().join(',')
  }, [agents, factionFilter])

  // ── Initial load ─────────────────────────────────────────────────────

  const initialLoadedRef = useRef(false)
  const trailsWindowRef = useRef(trailsWindow)
  trailsWindowRef.current = trailsWindow
  const filteredIdsKeyRef = useRef(filteredIdsKey)
  filteredIdsKeyRef.current = filteredIdsKey

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const results = await Promise.allSettled([
        fetchGalaxy(),
        fetchIntel(),
        fetchMovements(trailsWindowRef.current, null),
        fetchStations(),
        fetchActiveBattles(),
        fetchBattleHeat(),
      ])
      // Galaxy topology and the fleet snapshot are both required; a failed
      // movements or stations fetch just costs that one layer.
      if (results[0].status === 'rejected' || results[1].status === 'rejected') {
        setError('Could not reach game server')
      }
    } catch {
      setError('Could not reach game server')
    } finally {
      setLoading(false)
    }
  }, [fetchGalaxy, fetchIntel, fetchMovements, fetchStations, fetchActiveBattles, fetchBattleHeat])

  useEffect(() => {
    if (!enabled || initialLoadedRef.current) return
    initialLoadedRef.current = true
    loadAll()
  }, [enabled, loadAll])

  const retry = useCallback(() => {
    backoffUntilRef.current = 0
    setRateLimited(false)
    loadAll()
  }, [loadAll])

  // ── Polling (visibility-aware) ───────────────────────────────────────

  usePublicClaimPoll(enabled && !loading && publicSystems.length > 0, (fresh, gates) => {
    setGates(gates)
    setPublicSystems(previous => refreshPublicClaims(previous, fresh))
  })

  useVisiblePoll(() => {
    if (!enabled) return
    // Transient network failures during a poll keep the stale snapshot on
    // screen; the next poll retries.
    fetchIntel().catch(() => {})
    fetchActiveBattles().catch(() => {})
  }, INTEL_POLL_MS)

  useVisiblePoll(() => {
    if (!enabled) return
    fetchMovements(
      trailsWindowRef.current,
      filteredIdsKeyRef.current ? filteredIdsKeyRef.current.split(',') : null,
    ).catch(() => {})
  }, MOVEMENTS_POLL_MS)

  useVisiblePoll(() => {
    if (!enabled) return
    fetchBattleHeat().catch(() => {})
  }, BATTLE_HEAT_POLL_MS)

  // Keep the faction-scoped snapshot fresh alongside the full one, so the fog of
  // war under a faction filter does not freeze at whatever it was when the
  // filter was applied.
  const factionScopeKeyRef = useRef(factionScopeKey)
  factionScopeKeyRef.current = factionScopeKey

  useVisiblePoll(() => {
    if (!enabled || !factionScopeKeyRef.current) return
    fetchNarrowed(factionScopeKeyRef.current).catch(() => {})
  }, INTEL_POLL_MS)

  // Refetch immediately when the faction selection changes.
  useEffect(() => {
    if (!enabled || !initialLoadedRef.current) return
    fetchNarrowed(factionScopeKey).catch(() => {})
  }, [enabled, factionScopeKey, fetchNarrowed])

  // Refetch movements when the window or the active agent filter changes
  // (debounced — the text filter changes on every keystroke).
  const firstFilterEffectRef = useRef(true)
  useEffect(() => {
    if (!enabled || !initialLoadedRef.current) return
    if (firstFilterEffectRef.current) {
      firstFilterEffectRef.current = false
      return
    }
    const timer = setTimeout(() => {
      fetchMovements(trailsWindow, filteredIdsKey ? filteredIdsKey.split(',') : null).catch(() => {})
    }, FILTER_REFETCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [enabled, trailsWindow, filteredIdsKey, fetchMovements])

  // ── SSE: optimistic marker moves for owned agents ────────────────────
  // Cloaked agents don't emit public SSE events; the 20s poll reconciles.

  const agentsRef = useRef(agents)
  agentsRef.current = agents
  const systemsRef = useRef(systems)
  systemsRef.current = systems

  useEffect(() => {
    if (!enabled) return
    const unsubscribe = subscribeToEvents((raw) => {
      let event: ActivityEventPayload
      try {
        event = JSON.parse(raw)
      } catch {
        return
      }

      // Every event carries the server's tick, whatever it is about. That is a
      // free, continuous clock signal, so take it from all of them — not just the
      // jump/travel ones below — and ships stop drifting between the 20s polls.
      if (typeof event.tick === 'number') observeTick(event.tick)

      if (event.type !== 'jump' && event.type !== 'travel') return
      const player = event.data?.player
      if (typeof player !== 'string') return
      const agent = agentsRef.current.find((a) => a.username === player)
      if (!agent) return

      if (event.type === 'jump') {
        // Jump events carry the destination system id in to_system.
        const toId = event.data?.to_system
        if (typeof toId !== 'string' || toId === agent.system) return
        const toSystem = systemsRef.current.find((s) => s.id === toId)
        if (!toSystem) return
        const fromId = agent.system

        setIntel((prev) => {
          if (!prev) return prev
          const explored = prev.explored_systems.includes(toSystem.id)
            ? prev.explored_systems
            : [...prev.explored_systems, toSystem.id]
          return {
            ...prev,
            explored_systems: explored,
            agents: prev.agents.map((a) =>
              a.id === agent.id
                ? { ...a, system: toSystem.id, poi: undefined, docked_at: undefined, in_transit: undefined }
                : a,
            ),
          }
        })
        setMovements((prev) => [
          ...prev,
          {
            player_id: agent.id,
            username: agent.username,
            from: fromId,
            to: toSystem.id,
            first_visit: false,
            at: new Date().toISOString(),
          },
        ])
      } else {
        // travel = intra-system POI move; system is unchanged, just update the POI.
        const toPoi = event.data?.to_poi
        if (typeof toPoi !== 'string') return
        setIntel((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            agents: prev.agents.map((a) =>
              a.id === agent.id ? { ...a, poi: toPoi, in_transit: undefined } : a,
            ),
          }
        })
      }
    })
    return unsubscribe
  }, [enabled, observeTick])

  // ── Derived memos for the canvas ─────────────────────────────────────

  const systemsById = useMemo(() => new Map(systems.map((s) => [s.id, s])), [systems])

  // Significant stations remain public landmarks. A faction outpost only earns
  // a marker when one of this operator's agents belongs to its owning faction.
  // Mobile bases are drawn from `mobileBases` instead, at their live position.
  const stationsBySystem = useMemo(() => {
    const map = new Map<string, PublicStation[]>()
    const ownedFactionIds = agents.flatMap((agent) =>
      agent.faction_id ? [agent.faction_id] : [],
    )
    for (const station of fixedStations(stationsVisibleInRecon(stations, ownedFactionIds))) {
      const list = map.get(station.system_id)
      if (list) list.push(station)
      else map.set(station.system_id, [station])
    }
    return map
  }, [stations, agents])

  // Everything derived from what the fleet *knows* reads the scoped snapshot, so
  // selecting a faction narrows the fog of war and the intel overlay too — not
  // just the agent list. Falls back to the full snapshot when nothing is scoped,
  // and while the narrowed one is still in flight.
  const scoped = narrowed ?? intel

  const exploredSet = useMemo(() => new Set(scoped?.explored_systems ?? []), [scoped])

  const knownGates = useMemo(() => joinGates(scoped?.gates ?? [], gates), [scoped, gates])

  const intelSet = useMemo(
    () => new Set(Object.keys(scoped?.faction_intel?.systems ?? {})),
    [scoped],
  )

  const minefields = useMemo(() => buildMinefields(scoped), [scoped])

  const agentsBySystem = useMemo(() => {
    const map = new Map<string, IntelAgent[]>()
    for (const agent of filteredAgents) {
      // Agents mid-jump or mid-drift are drawn as transit dots, not system badges
      if (agent.in_transit?.type === 'jump' || agent.in_transit?.type === 'pathfinder') continue
      const list = map.get(agent.system)
      if (list) list.push(agent)
      else map.set(agent.system, [agent])
    }
    return map
  }, [filteredAgents])

  const prizesBySystem = useMemo(() => groupPrizesBySystem(filteredAgents), [filteredAgents])

  // Keyed on every agent, not the filtered list, so a row keeps its badge
  // whatever the sidebar filters are showing.
  const agentBattles = useMemo(
    () => activeBattlesByAgent(agents, activeBattles),
    [agents, activeBattles],
  )

  const transits = useMemo<TransitMarker[]>(
    () =>
      filteredAgents
        .filter((a) => a.in_transit?.type === 'jump' || a.in_transit?.type === 'pathfinder')
        .map((a) => ({
          agentId: a.id,
          color: trailColorFor(a.id),
          from: a.in_transit!.from,
          to: a.in_transit!.to,
          startTick: a.in_transit!.start_tick,
          arrivalTick: a.in_transit!.arrival_tick,
          pathfinder: a.in_transit!.pathfinder,
          waypoints: a.in_transit!.waypoints,
        })),
    [filteredAgents],
  )

  useEffect(() => {
    const now = Date.now()
    const flying = agents.flatMap((a) =>
      a.in_transit?.type === 'pathfinder' && a.in_transit.waypoints?.length
        ? [{ player: a.id, from: a.in_transit.from, to: a.in_transit.to, points: a.in_transit.waypoints, seen: now }]
        : [],
    )
    if (flying.length) saveRoutes(flying)
  }, [agents])

  const trailColors = useMemo(() => {
    const map = new Map<string, string>()
    for (const agent of filteredAgents) map.set(agent.id, trailColorFor(agent.id))
    return map
  }, [filteredAgents])

  const trails = useMemo<TrailSegment[]>(() => {
    if (movements.length === 0 || filteredAgents.length === 0) return []
    const filteredIds = new Set(filteredAgents.map((a) => a.id))
    const windowMs = trailsWindow * 60_000
    const now = Date.now()
    const segments: TrailSegment[] = []
    const routes = matchRoutes(movements, loadRoutes())
    for (const move of movements) {
      if (!filteredIds.has(move.player_id)) continue
      if (move.from === move.to) continue
      const at = Date.parse(move.at)
      const age = Number.isNaN(at) ? 1 : Math.min(1, Math.max(0, (now - at) / windowMs))
      segments.push({
        agentId: move.player_id,
        color: trailColorFor(move.player_id),
        from: move.from,
        to: move.to,
        age,
        waypoints: routes.get(move),
      })
    }
    return segments
  }, [movements, filteredAgents, trailsWindow])

  const factionOptions = useMemo<FactionOption[]>(() => {
    const seen = new Map<string, string>()
    for (const agent of agents) {
      if (agent.faction_id && !seen.has(agent.faction_id)) {
        seen.set(agent.faction_id, agent.faction_name || agent.faction_tag || agent.faction_id)
      }
    }
    return Array.from(seen, ([id, label]) => ({ id, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    )
  }, [agents])

  return {
    systems,
    systemsById,
    stationsBySystem,
    agents,
    filteredAgents,
    exploredSet,
    intelSet,
    minefields,
    agentsBySystem,
    prizesBySystem,
    agentBattles,
    battleHeat,
    trails,
    transits,
    knownWormholes: scoped?.known_wormholes ?? [],
    gates: knownGates,
    mobileBases: scoped?.mobile_bases ?? [],
    trailColors,
    factionOptions,
    tickClock: tickClockRef.current,
    movementsTruncated,
    loading,
    error,
    rateLimited,
    retry,
  }
}
