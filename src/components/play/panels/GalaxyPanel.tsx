'use client'

import { useEffect, useRef, useCallback, useImperativeHandle, forwardRef, useMemo, useState } from 'react'
import { Compass, Home, Crosshair } from 'lucide-react'
import { fetchStations, type MapSystem, type MapSystemInfo, type RouteStep } from '@spacemolt/lib'
import { fixedStations, splitStationRegistry } from '@/lib/stationPresentation'
import { FRONTIER_COLOR } from '@/lib/frontier'
import { claimSummary, readClaims, type FactionClaim } from '@/lib/factionClaims'
import { createTerritoryLayer } from '@/lib/territory'
import { drawSystemLabel, empirePoliceLabel, showMapTooltip, type LabelBox } from '@/lib/mapLabels'
import { drawLawMarker, type LawHighlight } from '@/lib/mapLaws'
import { TerritoryLegend } from '@/components/map/TerritoryLegend'
import { drawGateLanes, gatesFromLinks, joinGates, type MapGate } from '@/lib/gateLanes'
import { useAccountStore, useCurrentTick, useLocationState, useMap, usePlayer, useSystem } from '@/lib/spacemolt'
import { alongBearing, bearingTo, dropOut, isSameAim, plotLabel, trackTrail, PATHFINDER_SPEED, type DriveControl } from '../pathfinder'
import { loadRoutes, rememberRoutes, saveRoutes, type SavedRoute } from '@/components/intel/useIntelData'
import type { TelescopeControl } from '../telescope'
import { TelescopeButtons } from './TelescopeButtons'
import type { Point } from './systemMapMath'
import { strokeLine } from '@/lib/canvasLine'
import { fractionalTick } from '../tickEstimate'
import styles from './GalaxyPanel.module.css'

const GAMESERVER_URL = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

// MapCache keeps raw /api/map objects, so narrow fields before drawing them.
function numberField(v: unknown): number {
  return typeof v === 'number' ? v : 0
}
function stringField(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}
function booleanField(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}
function stringArrayField(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

type PublicSystem = MapSystem & { police_level?: unknown; claims?: unknown }
type GetMapSystem = MapSystemInfo & { claims?: unknown }

export function toMapSystemData(raw: PublicSystem): MapSystemData | null {
  const id = stringField(raw.id)
  const name = stringField(raw.name)
  if (!id || !name) return null
  return {
    id,
    name,
    x: numberField(raw.x),
    y: numberField(raw.y),
    empire: stringField(raw.empire),
    empire_color: stringField(raw.empire_color),
    police_level: typeof raw.police_level === 'number' && Number.isFinite(raw.police_level) ? raw.police_level : undefined,
    ...(Array.isArray(raw.claims) && { claims: readClaims(raw.claims) }),
    is_home: booleanField(raw.is_home),
    is_stronghold: booleanField(raw.is_stronghold),
    connections: stringArrayField(raw.connections),
    ...frontierFields(numberField(raw.frontier_tier)),
  }
}

/** A gate makes frontier public; /api/map then lists it with its tier. */
const frontierFields = (frontier_tier: number) => (frontier_tier > 0 ? { empire_color: FRONTIER_COLOR, frontier_tier } : {})

const NO_CHART: GetMapSystem[] = []
const NO_CLAIMS: FactionClaim[] = []

export const chartRows = (response: GetMapSystem | { systems: GetMapSystem[] }) =>
  'systems' in response ? response.systems : [response]

/**
 * Keeps the frontier get_map entries, which /api/map leaves out while they are
 * private. Gates are drawn apart, so they leave the lane list.
 */
export function toFrontierSystems(systems: GetMapSystem[]): MapSystemData[] {
  return systems.flatMap(({ system_id, name, position, connections, frontier_tier, gate_connections = [], claims }) =>
    frontier_tier
      ? [{
          id: system_id,
          name,
          x: position.x,
          y: position.y,
          empire_color: FRONTIER_COLOR,
          frontier_tier,
          ...(Array.isArray(claims) && { claims: readClaims(claims) }),
          connections: connections.filter((id) => !gate_connections.some((gate) => gate.system_id === id)),
        }]
      : [],
  )
}

// Keep pilot data out of the shared public cache. Claims only decorate systems
// already visible on this map. Both pilot endpoints omit claims on unclaimed systems.
export function pilotSystems(
  publicRows: readonly PublicSystem[],
  chart: GetMapSystem[],
  frontier: MapSystemData[],
  current?: { id: string; claims?: unknown },
) {
  const systems = new Map<string, MapSystemData>()
  for (const row of publicRows) {
    const system = toMapSystemData(row)
    if (system) systems.set(system.id, system)
  }
  for (const row of chart) {
    const system = systems.get(row.system_id)
    if (system) system.claims = readClaims(row.claims)
  }
  for (const row of frontier) {
    if (!systems.has(row.id)) systems.set(row.id, { ...row })
  }
  const here = current && systems.get(current.id)
  if (here) here.claims = readClaims(current?.claims)
  return systems
}

/**
 * The pilot's charted frontier systems and gates, from get_map. Refetched on each arrival, so a
 * newly charted system joins the map. Keyed by pilot, so a character switch never shows the last
 * pilot's charts. HUD reads it once for the galaxy map and the telescope.
 */
export function usePilotMap() {
  const store = useAccountStore()
  const playerId = usePlayer()?.id
  const systemId = useLocationState()?.system_id
  const map = useMap()
  // useSystem filters out the transit variant of get_system.
  const system = useSystem().data?.system
  const current = system?.id === systemId ? system : undefined
  const [pilot, setPilot] = useState<{ playerId: string; rows: GetMapSystem[] }>()
  useEffect(() => {
    if (!playerId) return
    let cancelled = false
    store.account.commands.spacemolt.get_map().then(
      ({ structuredContent }) => {
        if (!cancelled && structuredContent) {
          setPilot({ playerId, rows: chartRows(structuredContent) })
        }
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [store.account, playerId, systemId])
  const chart = pilot && pilot.playerId === playerId ? pilot.rows : NO_CHART
  const frontier = useMemo(() => toFrontierSystems(chart), [chart])
  const currentClaims = current && ('claims' in current && Array.isArray(current.claims) ? current.claims : NO_CLAIMS)
  const data = useMemo(() => {
    if (!map.data) return
    const here = systemId && currentClaims ? { id: systemId, claims: currentClaims } : undefined
    const systemsById = pilotSystems(map.data.systems, chart, frontier, here)
    // get_map follows this pilot's arrivals, so its gate state is fresher than the cached /api/map.
    const gates = joinGates(gatesFromLinks(chart), map.data.map.gates ?? [])
    return { systems: [...systemsById.values()], systemsById, gates }
  }, [map.data, chart, frontier, currentClaims, systemId])
  return { data, frontier, current, currentClaims, error: map.error }
}

export type PilotMap = ReturnType<typeof usePilotMap>

// ── Types ──────────────────────────────────────────────────────────────

export interface MapSystemData {
  id: string
  name: string
  x: number
  y: number
  empire?: string
  empire_color?: string
  police_level?: number
  claims?: FactionClaim[]
  is_home?: boolean
  is_stronghold?: boolean
  has_station?: boolean
  /** An outpost of the player's own faction. Other factions' outposts are members-only, so the map leaves them out. */
  has_outpost?: boolean
  frontier_tier?: number
  connections: string[]
}

export interface PlannedRoute {
  /** find_route steps; wormhole hops keep via_wormhole/entrance_poi. */
  route: RouteStep[]
  totalJumps: number
  targetSystem: string
  fuelPerJump: number
  estimatedFuel: number
  fuelAvailable: number
  viaWaypoints?: string[] // user-added intermediate system IDs
  targetPoi?: string // POI to travel to after the last jump
}

interface MapData {
  systems: MapSystemData[]
  systemsById: Map<string, MapSystemData>
  gates: MapGate[]
}

function hasTooltip(system: MapSystemData, territory: boolean, law: LawHighlight | undefined) {
  return !!(law || system.empire || system.is_home || system.has_station || system.has_outpost || system.is_stronghold || (territory && system.claims?.length))
}

export interface GalaxyPanelHandle {
  panToSystem: (systemId: string) => void
  getSystems: () => MapSystemData[]
}

interface Star {
  x: number
  y: number
  size: number
  brightness: number
  twinkleSpeed: number
  twinkleOffset: number
  color: string
}

// ── Constants ──────────────────────────────────────────────────────────

const NODE_RADIUS = 6
const DEFAULT_COLOR = '#5a6a7a'
const LINE_COLOR = 'rgba(140, 170, 200, 0.6)'
const MIN_ZOOM = 0.001
const MAX_ZOOM = 50
const ZOOM_SENSITIVITY = 0.002
const STAR_COUNT = 800
const ZOOM_EASE_FACTOR = 0.15
const PAN_EASE_FACTOR = 0.12
const DEFAULT_ZOOM = 0.08

// Travelling blue dot: a single cyan marker that glides along the jump edge
// while the player is in transit, matching the public galaxy map's transit
// dots. One game tick is ~10s, which sets the animation timeline.
const TRANSIT_TICK_DURATION_MS = 10_000
const TRANSIT_DOT_RADIUS = 5
const TRANSIT_DOT_COLOR = '#67e8f9'
const TRANSIT_DOT_GLOW = '#22d3ee'
const TRANSIT_DOT_GLOW_RADIUS = 14

// ── Client-side BFS pathfinding ────────────────────────────────────────

function findRouteBFS(systems: MapSystemData[], fromId: string, toId: string): string[] | null {
  if (fromId === toId) return [fromId]
  const adj = new Map<string, string[]>()
  for (const sys of systems) {
    adj.set(sys.id, [...sys.connections])
  }
  const queue: string[] = [fromId]
  const visited = new Set<string>([fromId])
  const parent = new Map<string, string>()

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current === toId) {
      const path: string[] = []
      let node: string | undefined = toId
      while (node && node !== fromId) {
        path.unshift(node)
        node = parent.get(node)
      }
      path.unshift(fromId)
      return path
    }
    for (const neighbor of adj.get(current) || []) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor)
        parent.set(neighbor, current)
        queue.push(neighbor)
      }
    }
  }
  return null
}

function buildRouteFromPath(path: string[], systems: MapSystemData[], fuelPerJump: number, fuelAvailable: number, viaWaypoints?: string[]): PlannedRoute {
  const systemMap = new Map(systems.map((s) => [s.id, s]))
  const totalJumps = path.length - 1
  return {
    route: path.map((id, i) => ({
      system_id: id,
      name: systemMap.get(id)?.name || id,
      jumps: i,
    })),
    totalJumps,
    targetSystem: path[path.length - 1],
    fuelPerJump,
    estimatedFuel: fuelPerJump * totalJumps,
    fuelAvailable,
    viaWaypoints: viaWaypoints?.length ? viaWaypoints : undefined,
  }
}

/**
 * Build a full route through via-points using BFS over map connections for
 * each leg. Map connections exclude wormholes, so this is only for routes the
 * player has edited; an unedited route comes from the server's find_route.
 */
export function buildRouteViaWaypoints(systems: MapSystemData[], startId: string, destId: string, via: string[], fuelPerJump: number, fuelAvailable: number): PlannedRoute | null {
  const stops = [startId, ...via, destId]
  const fullPath: string[] = []
  for (let i = 0; i < stops.length - 1; i++) {
    const leg = findRouteBFS(systems, stops[i], stops[i + 1])
    if (!leg) return null
    if (i === 0) {
      fullPath.push(...leg)
    } else {
      fullPath.push(...leg.slice(1)) // skip duplicate junction
    }
  }
  return buildRouteFromPath(fullPath, systems, fuelPerJump, fuelAvailable, via)
}

export const EMPIRE_NAMES: Record<string, string> = {
  solarian: 'Solarian Confederacy',
  voidborn: 'Voidborn Collective',
  crimson: 'Crimson Pact',
  nebula: 'Nebula Trade Federation',
  outerrim: 'Outer Rim Explorers',
}

// ── Component ──────────────────────────────────────────────────────────

interface AutoTravelProgress {
  completedJumps: number
  totalJumps: number
  phase: string
  route: PlannedRoute
}

interface GalaxyPanelProps {
  territory: boolean
  lawMatches: ReadonlyMap<string, LawHighlight>
  onSystemSelect?: (system: MapSystemData) => void
  plannedRoute?: PlannedRoute | null
  onPlannedRouteChange?: (route: PlannedRoute | null) => void
  autoTravelProgress?: AutoTravelProgress | null
  highlightedSystems?: Set<string> | null
  /** The Pathfinder Drive, when the ship has one fitted. */
  drive?: DriveControl
  /** The telescope overlay, when the ship has a telescope fitted. */
  telescope?: TelescopeControl
  map: PilotMap
}

/** Longer than the galaxy is wide: a heading into the void runs off the map. */
const VOID_REACH_GU = 100_000

export const GalaxyPanel = forwardRef<GalaxyPanelHandle, GalaxyPanelProps>(function GalaxyPanel({ territory, lawMatches, onSystemSelect, plannedRoute, onPlannedRouteChange, autoTravelProgress, highlightedSystems, drive, telescope, map }, ref) {
  const player = usePlayer()
  const location = useLocationState()
  const drawTerritory = useMemo(createTerritoryLayer, [])
  const territoryRef = useRef(territory)
  territoryRef.current = territory
  const lawMatchesRef = useRef(lawMatches)
  lawMatchesRef.current = lawMatches
  const [focusedSystemId, setFocusedSystemId] = useState<string | null>(null)
  const focusedSystemRef = useRef<string | null>(null)
  focusedSystemRef.current = focusedSystemId

  // Clear focus highlight after 3 seconds
  useEffect(() => {
    if (!focusedSystemId) return
    const timeout = setTimeout(() => setFocusedSystemId(null), 3000)
    return () => clearTimeout(timeout)
  }, [focusedSystemId])

  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const tooltipNameRef = useRef<HTMLDivElement>(null)
  const tooltipEmpireRef = useRef<HTMLDivElement>(null)
  const tooltipTagsRef = useRef<HTMLDivElement>(null)
  const loadingRef = useRef<HTMLDivElement>(null)

  // Mutable state refs (not React state -- canvas animation loop manages these)
  const stateRef = useRef({
    mapData: null as MapData | null,
    hoveredSystem: null as MapSystemData | null,
    viewX: 0,
    viewY: 0,
    zoom: DEFAULT_ZOOM,
    isDragging: false,
    dragStart: { x: 0, y: 0 },
    viewStart: { x: 0, y: 0 },
    animationTime: 0,
    lastFrameTime: performance.now(),
    targetZoom: DEFAULT_ZOOM,
    targetViewX: 0,
    targetViewY: 0,
    isAnimating: false,
    viewWasSettled: true,
    stars: [] as Star[],
    lastTouchDistance: null as number | null,
    lastPinchCenter: null as { x: number; y: number } | null,
    touchStartTime: 0,
    initialTouchPos: null as { x: number; y: number } | null,
    // Waypoint drag state
    draggingWaypointIdx: -1,
    dragPreviewRoute: null as PlannedRoute | null,
    lastDragSystemId: '',
    // Where the pointer is, for the Pathfinder plot line
    pointer: null as Point | null,
  })
  const stationsRef = useRef<Array<{ system_id: string; type?: string; faction_id?: string }> | null>(null)
  const factionIdRef = useRef<string | undefined>(undefined)
  factionIdRef.current = player?.faction_id

  const plannedRouteRef = useRef<PlannedRoute | null>(null)
  // Only sync from prop when NOT dragging (drag manages its own preview)
  if (stateRef.current.draggingWaypointIdx < 0) {
    plannedRouteRef.current = plannedRoute ?? null
  }

  const highlightedSystemsRef = useRef<Set<string> | null>(null)
  highlightedSystemsRef.current = highlightedSystems ?? null

  const onPlannedRouteChangeRef = useRef(onPlannedRouteChange)
  onPlannedRouteChangeRef.current = onPlannedRouteChange

  const onSystemSelectRef = useRef(onSystemSelect)
  onSystemSelectRef.current = onSystemSelect

  const driveRef = useRef(drive)
  driveRef.current = drive
  const telescopeRef = useRef(telescope)
  telescopeRef.current = telescope

  const autoTravelProgressRef = useRef<AutoTravelProgress | null>(null)
  autoTravelProgressRef.current = autoTravelProgress ?? null

  const currentSystemIdRef = useRef<string | null>(null)
  currentSystemIdRef.current = location?.system_id ?? null

  // Travelling blue dot: derive an ms-based animation timeline for the current
  // jump so the dot glides linearly along the edge. The timeline is pinned once
  // per trip (keyed by origin/destination/arrival) so advancing ticks don't
  // re-sync and jitter the position.
  const currentTick = useCurrentTick()
  const store = useAccountStore()

  const playerId = player?.id
  const systemId = location?.system_id
  const transitAnimRef = useRef<{
    fromId: string
    toId: string
    startedAtMs: number
    durationMs: number
    key: string
  } | null>(null)
  // The server sends an empty system_id during a jump, so the origin is the last system it named.
  // ponytail: a reload mid-jump has no origin, so that jump shows no dot.
  const originRef = useRef('')
  if (location?.system_id) originRef.current = location.system_id
  const origin = originRef.current
  if (
    location?.in_transit &&
    location.transit_type === 'jump' &&
    location.transit_dest_system_id &&
    origin
  ) {
    const arrival = location.transit_arrival_tick
    const elapsed = location.transit_ticks_elapsed ?? 0
    // currentTick is the last tick a server frame carried, so run it forward to now.
    const nowTick = fractionalTick(currentTick, store.getTickObservedAt(), Date.now(), TRANSIT_TICK_DURATION_MS)
    const remaining = arrival != null ? Math.max(0, arrival - nowTick) : 0
    const totalTicks = elapsed + remaining
    const key = `${origin}->${location.transit_dest_system_id}@${arrival ?? 0}`
    if (totalTicks > 0 && transitAnimRef.current?.key !== key) {
      transitAnimRef.current = {
        fromId: origin,
        toId: location.transit_dest_system_id,
        startedAtMs: Date.now() - elapsed * TRANSIT_TICK_DURATION_MS,
        durationMs: totalTicks * TRANSIT_TICK_DURATION_MS,
        key,
      }
    } else if (totalTicks <= 0) {
      transitAnimRef.current = null
    }
  } else {
    transitAnimRef.current = null
  }

  // A Pathfinder drift reports a position and a bearing, never a destination. The marker runs on
  // from the last report at drive speed, so it moves between reports.
  // ponytail: a report is up to one tick old (10 GU), which the galaxy scale hides.
  const driftRef = useRef<(Point & { bearing: number; atMs: number }) | null>(null)
  if (location?.in_transit && location.transit_type === 'pathfinder') {
    // The server omits a zero, so a missing coordinate or bearing is 0.
    const { transit_x: x = 0, transit_y: y = 0, transit_bearing: bearing = 0 } = location
    const last = driftRef.current
    if (last?.x !== x || last.y !== y || last.bearing !== bearing) driftRef.current = { x, y, bearing, atMs: Date.now() }
  } else {
    driftRef.current = null
  }
  // The own drift trail stays on the map after arrival until the ship is at another system.
  // ponytail: after a reload, a trail up to 24 hours old shows again at its drop-out system.
  const trailRef = useRef<SavedRoute | null>(null)
  const lastDriftRef = useRef<typeof driftRef.current>(null)
  const drift = driftRef.current
  useEffect(() => {
    if (!playerId) return
    // The other pilot's drift is no leg of this one. A frame with no drift and no system yet keeps
    // the last drift, so the arrival that follows still ends the trail.
    const last = trailRef.current?.player === playerId ? lastDriftRef.current : null
    if (drift || systemId) lastDriftRef.current = drift
    const trail = trailRef.current?.player === playerId
      ? trailRef.current
      : rememberRoutes(loadRoutes(), [], Date.now()).findLast((r) => r.player === playerId) ?? null
    const origin = drift && !last ? originRef.current : ''
    const originPoint = stateRef.current.mapData?.systems.find((sys) => sys.id === origin)
    const next = trackTrail(trail, last, drift, { player: playerId, origin, originPoint, systemId: systemId ?? '' }, Date.now())
    trailRef.current = next
    if (next && next !== trail) saveRoutes([next])
  }, [drift, playerId, systemId])

  /** The live position of the ship in GU: on its drift, or at its system. */
  const shipPoint = useCallback((): Point | null => {
    const drift = driftRef.current
    if (drift) return alongBearing(drift, drift.bearing, (PATHFINDER_SPEED * (Date.now() - drift.atMs)) / TRANSIT_TICK_DURATION_MS)
    return stateRef.current.mapData?.systems.find((sys) => sys.id === currentSystemIdRef.current) ?? null
  }, [])

  const hasCenteredRef = useRef(false)

  // ── Imperative API for sidebar ─────────────────────────────────────
  useImperativeHandle(ref, () => ({
    panToSystem: (systemId: string) => {
      const s = stateRef.current
      if (!s.mapData) return
      const system = s.mapData.systems.find((sys) => sys.id === systemId)
      if (!system) return
      s.targetViewX = -system.x
      s.targetViewY = -system.y
      s.targetZoom = 0.5
      s.isAnimating = true
    },
    getSystems: () => stateRef.current.mapData?.systems ?? [],
  }))

  // ── Helpers ────────────────────────────────────────────────────────

  // Convert viewport clientX/clientY to canvas-relative coordinates
  const canvasCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: clientX, y: clientY }
    const rect = canvas.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }, [])

  const worldToScreen = useCallback((wx: number, wy: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const s = stateRef.current
    const cx = canvas.clientWidth / 2
    const cy = canvas.clientHeight / 2
    return {
      x: cx + (wx + s.viewX) * s.zoom,
      y: cy + (wy + s.viewY) * s.zoom,
    }
  }, [])

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const s = stateRef.current
    const cx = canvas.clientWidth / 2
    const cy = canvas.clientHeight / 2
    return {
      x: (sx - cx) / s.zoom - s.viewX,
      y: (sy - cy) / s.zoom - s.viewY,
    }
  }, [])

  const findSystemAt = useCallback(
    (sx: number, sy: number): MapSystemData | null => {
      const s = stateRef.current
      if (!s.mapData) return null

      const hitRadius = NODE_RADIUS * 2.5
      let closestSystem: MapSystemData | null = null
      let closestDist = Infinity

      for (const system of s.mapData.systems) {
        const pos = worldToScreen(system.x, system.y)
        const dx = pos.x - sx
        const dy = pos.y - sy
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < hitRadius && dist < closestDist) {
          closestSystem = system
          closestDist = dist
        }
      }
      return closestSystem
    },
    [worldToScreen],
  )

  // ── Star Generation ────────────────────────────────────────────────

  const generateStars = useCallback(() => {
    const stars: Star[] = []
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.3 + Math.random() * 1.5,
        brightness: 0.15 + Math.random() * 0.6,
        twinkleSpeed: 0.3 + Math.random() * 1.5,
        twinkleOffset: Math.random() * Math.PI * 2,
        color:
          Math.random() > 0.92
            ? Math.random() > 0.5
              ? '#aaddff'
              : '#ffddaa'
            : '#ffffff',
      })
    }
    stateRef.current.stars = stars
  }, [])

  // ── Rendering ──────────────────────────────────────────────────────

  const drawStarfield = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const s = stateRef.current

      for (const star of s.stars) {
        const x = star.x * canvas.clientWidth
        const y = star.y * canvas.clientHeight
        const twinkle =
          0.5 +
          0.5 *
            Math.sin(
              s.animationTime * 0.001 * star.twinkleSpeed + star.twinkleOffset,
            )
        const alpha = star.brightness * twinkle

        if (star.color === '#ffffff') {
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
        } else if (star.color.startsWith('#aa')) {
          ctx.fillStyle = `rgba(170, 221, 255, ${alpha})`
        } else {
          ctx.fillStyle = `rgba(255, 221, 170, ${alpha})`
        }
        ctx.beginPath()
        ctx.arc(x, y, star.size, 0, Math.PI * 2)
        ctx.fill()
      }
    },
    [],
  )

  const drawGrid = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const s = stateRef.current

      const gridLevels = [
        { size: 1000, alpha: 0.35 },
        { size: 200, alpha: 0.18 },
        { size: 50, alpha: 0.1 },
        { size: 10, alpha: 0.06 },
        { size: 2, alpha: 0.04 },
      ]

      const startWorld = screenToWorld(0, 0)
      const endWorld = screenToWorld(canvas.clientWidth, canvas.clientHeight)
      ctx.lineWidth = 1

      for (const level of gridLevels) {
        const scaledGrid = level.size * s.zoom
        if (scaledGrid < 25 || scaledGrid > 500) continue

        ctx.strokeStyle = `rgba(90, 106, 122, ${level.alpha})`

        const startX = Math.floor(startWorld.x / level.size) * level.size
        const startY = Math.floor(startWorld.y / level.size) * level.size

        for (let wx = startX; wx <= endWorld.x; wx += level.size) {
          const screen = worldToScreen(wx, 0)
          ctx.beginPath()
          ctx.moveTo(screen.x, 0)
          ctx.lineTo(screen.x, canvas.clientHeight)
          ctx.stroke()
        }

        for (let wy = startY; wy <= endWorld.y; wy += level.size) {
          const screen = worldToScreen(0, wy)
          ctx.beginPath()
          ctx.moveTo(0, screen.y)
          ctx.lineTo(canvas.clientWidth, screen.y)
          ctx.stroke()
        }
      }
    },
    [screenToWorld, worldToScreen],
  )

  const drawPlannedRoute = useCallback(
    (ctx: CanvasRenderingContext2D, pass: 'lines' | 'stops') => {
      // Use auto-travel route if active, otherwise planned route
      const atp = autoTravelProgressRef.current
      const route = atp ? atp.route : plannedRouteRef.current
      if (!route || !route.route || route.route.length < 2) return
      const s = stateRef.current
      if (!s.mapData) return

      const systemMap = s.mapData.systemsById
      const completedJumps = atp ? atp.completedJumps : 0
      const isAutoTravel = !!atp && atp.phase === 'jumping'

      ctx.save()

      if (pass === 'lines') {
        for (let i = 0; i < route.route.length - 1; i++) {
          const fromSys = systemMap.get(route.route[i].system_id)
          const toSys = systemMap.get(route.route[i + 1].system_id)
          if (!fromSys || !toSys) continue

          const from = worldToScreen(fromSys.x, fromSys.y)
          const to = worldToScreen(toSys.x, toSys.y)
          const isCompleted = isAutoTravel && i < completedJumps

          ctx.setLineDash(isCompleted ? [] : [10, 6])
          ctx.lineWidth = isCompleted ? 2 : 3
          ctx.strokeStyle = isCompleted ? 'rgba(0, 212, 255, 0.3)' : 'rgba(0, 212, 255, 0.8)'
          ctx.shadowColor = isCompleted ? 'transparent' : 'rgba(0, 212, 255, 0.6)'
          ctx.shadowBlur = isCompleted ? 0 : 8

          strokeLine(ctx, from, to)
        }
        ctx.restore()
        return
      }

      // Draw numbered waypoint dots
      for (let i = 0; i < route.route.length; i++) {
        const sys = systemMap.get(route.route[i].system_id)
        if (!sys) continue

        const pos = worldToScreen(sys.x, sys.y)
        const isDestination = i === route.route.length - 1
        const isCompleted = isAutoTravel && i <= completedJumps
        const isCurrent = isAutoTravel && i === completedJumps

        // Current position during auto-travel: pulsing ship indicator
        if (isCurrent) {
          const pulse = 0.5 + 0.5 * Math.sin(s.animationTime * 0.004)
          const glowRadius = 16 + pulse * 4
          const gradient = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, glowRadius)
          gradient.addColorStop(0, 'rgba(0, 212, 255, 0.5)')
          gradient.addColorStop(1, 'rgba(0, 212, 255, 0)')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, glowRadius, 0, Math.PI * 2)
          ctx.fill()
        }

        // Destination: pulsing green ring
        if (isDestination && !isCompleted) {
          const pulse = 0.5 + 0.5 * Math.sin(s.animationTime * 0.003)
          const glowRadius = 14 + pulse * 4
          const gradient = ctx.createRadialGradient(pos.x, pos.y, 6, pos.x, pos.y, glowRadius)
          gradient.addColorStop(0, 'rgba(0, 255, 136, 0.4)')
          gradient.addColorStop(1, 'rgba(0, 255, 136, 0)')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, glowRadius, 0, Math.PI * 2)
          ctx.fill()

          ctx.strokeStyle = `rgba(0, 255, 136, ${0.6 + pulse * 0.3})`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, 12, 0, Math.PI * 2)
          ctx.stroke()
        }

        // Filled circle
        let dotColor = 'rgba(0, 212, 255, 0.9)'
        let dotRadius = 8
        if (isDestination && !isCompleted) {
          dotColor = 'rgba(0, 255, 136, 0.95)'
          dotRadius = 10
        } else if (isCompleted && !isCurrent) {
          dotColor = 'rgba(0, 212, 255, 0.35)'
          dotRadius = 6
        } else if (isCurrent) {
          dotColor = 'rgba(0, 212, 255, 1)'
          dotRadius = 9
        }
        ctx.fillStyle = dotColor
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, dotRadius, 0, Math.PI * 2)
        ctx.fill()

        // Number text
        ctx.fillStyle = isCompleted && !isCurrent ? 'rgba(5, 8, 16, 0.5)' : '#050810'
        ctx.font = 'bold 10px "JetBrains Mono", monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), pos.x, pos.y)
      }

      ctx.restore()
    },
    [worldToScreen],
  )

  // Travelling blue dot along the active jump edge.
  const drawTransitDot = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const anim = transitAnimRef.current
      if (!anim) return
      const s = stateRef.current
      if (!s.mapData) return

      const from = s.mapData.systems.find((sys) => sys.id === anim.fromId)
      const to = s.mapData.systems.find((sys) => sys.id === anim.toId)
      if (!from || !to) return

      const progress =
        anim.durationMs > 0
          ? Math.max(0, Math.min(1, (Date.now() - anim.startedAtMs) / anim.durationMs))
          : 1
      if (progress >= 1) return

      const fromPos = worldToScreen(from.x, from.y)
      const toPos = worldToScreen(to.x, to.y)
      const x = fromPos.x + (toPos.x - fromPos.x) * progress
      const y = fromPos.y + (toPos.y - fromPos.y) * progress

      ctx.save()
      ctx.fillStyle = TRANSIT_DOT_COLOR
      ctx.shadowColor = TRANSIT_DOT_GLOW
      ctx.shadowBlur = TRANSIT_DOT_GLOW_RADIUS
      ctx.beginPath()
      ctx.arc(x, y, TRANSIT_DOT_RADIUS, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    },
    [worldToScreen],
  )

  // Telescope: one line per sighted star, in the star's color. A line ends at the one system it
  // can be. With several candidates, or none, it runs off the map.
  const drawTelescope = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const scope = telescopeRef.current
      if (!scope?.on) return
      ctx.save()
      for (const ray of scope.rays) {
        const at = worldToScreen(ray.from.x, ray.from.y)
        const end = ray.match ?? alongBearing(ray.from, ray.bearing, VOID_REACH_GU)
        const to = worldToScreen(end.x, end.y)
        ctx.strokeStyle = ray.color
        ctx.globalAlpha = (ray.pinned ? 0.3 : 0.45) + ray.strength * 0.4
        ctx.lineWidth = 1 + ray.strength * 1.5
        ctx.setLineDash(ray.pinned ? [8, 6] : [])
        strokeLine(ctx, at, to)
        ctx.setLineDash([])
        if (ray.match) {
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(to.x, to.y, 12, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
      ctx.restore()
    },
    [worldToScreen],
  )

  // Pathfinder Drive: the drifting ship with its course, and the course under the pointer in plot mode.
  // Each course ends at the system it is predicted to drop out at, or runs off the map.
  const drawPathfinder = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const s = stateRef.current
      const ship = shipPoint()
      if (!s.mapData || !ship) return
      const drift = driftRef.current
      const at = worldToScreen(ship.x, ship.y)
      const drawCourse = (bearing: number, color: string, dash: number[]) => {
        // From open space every system can catch the ship, the launch system too.
        const hit = dropOut(s.mapData!.systems, ship, bearing, drift ? '' : currentSystemIdRef.current ?? '')
        const end = alongBearing(ship, bearing, hit?.distance ?? VOID_REACH_GU)
        const to = worldToScreen(end.x, end.y)
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.setLineDash(dash)
        strokeLine(ctx, at, to)
        ctx.setLineDash([])
        if (hit) {
          const node = worldToScreen(hit.system.x, hit.system.y)
          ctx.beginPath()
          ctx.arc(node.x, node.y, 14, 0, Math.PI * 2)
          ctx.stroke()
        }
        return hit
      }

      ctx.save()
      const trail = trailRef.current
      const trailEnd = drift ? ship : trail?.to === currentSystemIdRef.current ? s.mapData.systems.find((sys) => sys.id === trail?.to) : undefined
      if (trail && trailEnd) {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)'
        ctx.lineWidth = 2
        ctx.lineJoin = 'round'
        ctx.beginPath()
        for (const point of [...trail.points, trailEnd]) {
          const screen = worldToScreen(point.x, point.y)
          ctx.lineTo(screen.x, screen.y)
        }
        ctx.stroke()
      }
      if (drift) {
        drawCourse(drift.bearing, 'rgba(103, 232, 249, 0.55)', [6, 6])
        ctx.save()
        ctx.fillStyle = TRANSIT_DOT_COLOR
        ctx.shadowColor = TRANSIT_DOT_GLOW
        ctx.shadowBlur = TRANSIT_DOT_GLOW_RADIUS
        ctx.translate(at.x, at.y)
        ctx.rotate((drift.bearing * Math.PI) / 180)
        ctx.beginPath()
        ctx.moveTo(9, 0)
        ctx.lineTo(-5, 6)
        ctx.lineTo(-5, -6)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      if (driveRef.current?.plotting && s.pointer) {
        const bearing = bearingTo(ship, screenToWorld(s.pointer.x, s.pointer.y))
        const label = plotLabel(bearing, drawCourse(bearing, '#ffffff', [2, 5]), TRANSIT_TICK_DURATION_MS / 1000)
        ctx.font = '500 11px "JetBrains Mono", monospace'
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        const width = ctx.measureText(label).width + 12
        const left = Math.min(s.pointer.x + 14, (canvasRef.current?.clientWidth ?? 0) - width - 4)
        ctx.fillStyle = 'rgba(10, 14, 23, 0.92)'
        ctx.fillRect(left, s.pointer.y - 26, width, 18)
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1
        ctx.strokeRect(left + 0.5, s.pointer.y - 25.5, width - 1, 17)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(label, left + 6, s.pointer.y - 16.5)
      }
      ctx.restore()
    },
    [shipPoint, worldToScreen, screenToWorld],
  )

  const render = useCallback(
    (ctx?: CanvasRenderingContext2D | null) => {
      const canvas = canvasRef.current
      if (!canvas) return
      if (!ctx) ctx = canvas.getContext('2d')
      if (!ctx) return
      const s = stateRef.current
      if (!s.mapData) return

      ctx.fillStyle = '#050810'
      ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)

      drawStarfield(ctx)
      drawGrid(ctx)
      if (territoryRef.current) drawTerritory(ctx, s.mapData.systems, worldToScreen, s.zoom, s.mapData.gates)

      // Draw connections
      const hl = highlightedSystemsRef.current
      const hasDimming = hl != null && hl.size > 0
      const drawnConnections = new Set<string>()
      const labelBoxes: LabelBox[] | null = territoryRef.current && s.zoom > 0.15 ? [] : null
      for (const system of s.mapData.systems) {
        const pos1 = worldToScreen(system.x, system.y)
        if (labelBoxes && pos1.x >= 0 && pos1.x <= canvas.clientWidth && pos1.y >= 0 && pos1.y <= canvas.clientHeight) {
          labelBoxes.push({ ...pos1, halfWidth: system.is_home ? 22 : 10 })
        }
        for (const connId of system.connections) {
          const connKey = [system.id, connId].sort().join('-')
          if (drawnConnections.has(connKey)) continue
          drawnConnections.add(connKey)

          const connSystem = s.mapData.systemsById.get(connId)
          if (!connSystem) continue

          const pos2 = worldToScreen(connSystem.x, connSystem.y)
          if (hasDimming && !hl.has(system.id) && !hl.has(connId)) {
            ctx.strokeStyle = 'rgba(140, 170, 200, 0.12)'
          } else {
            ctx.strokeStyle = LINE_COLOR
          }
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(pos1.x, pos1.y)
          ctx.lineTo(pos2.x, pos2.y)
          ctx.stroke()
        }
      }

      drawGateLanes(ctx, s.mapData.gates, (id) => {
        const system = s.mapData?.systemsById.get(id)
        return system && worldToScreen(system.x, system.y)
      })

      drawPlannedRoute(ctx, 'lines')

      // Scale nodes down when zoomed out past threshold
      const ZOOM_THRESHOLD = 0.06
      const nodeScale = s.zoom < ZOOM_THRESHOLD ? s.zoom / ZOOM_THRESHOLD : 1
      const nr = NODE_RADIUS * nodeScale // scaled node radius

      // Draw nodes
      for (const system of s.mapData.systems) {
        const pos = worldToScreen(system.x, system.y)
        const claimed = territoryRef.current && system.claims?.length
        const systemColor = system.empire_color || DEFAULT_COLOR
        const color = claimed && systemColor === DEFAULT_COLOR ? '#b8d3e1' : systemColor
        const isHovered =
          s.hoveredSystem && s.hoveredSystem.id === system.id
        const isHomeSystem = system.is_home === true
        const isStronghold = system.is_stronghold === true
        const isDimmed = hasDimming && !hl.has(system.id)
        const isHighlighted = hasDimming && hl.has(system.id)
        const isFocused = focusedSystemRef.current === system.id

        // Dim non-matching systems when search is active
        if (isDimmed && !isHovered) {
          ctx.globalAlpha = 0.15
        }

        // Highlight glow for matching systems
        if (isHighlighted && !isHovered) {
          const gradient = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, nr * 5)
          gradient.addColorStop(0, 'rgba(255, 170, 50, 0.35)')
          gradient.addColorStop(0.6, 'rgba(255, 170, 50, 0.08)')
          gradient.addColorStop(1, 'rgba(255, 170, 50, 0)')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nr * 5, 0, Math.PI * 2)
          ctx.fill()
        }

        // Focused system pulse (from home/location button)
        if (isFocused) {
          const pulsePhase = (s.animationTime % 1500) / 1500
          const pulseAlpha = 0.5 + 0.5 * Math.sin(pulsePhase * Math.PI * 2)
          const pulseRadius = nr * (4 + 2 * Math.sin(pulsePhase * Math.PI * 2))

          ctx.save()
          ctx.strokeStyle = `rgba(0, 212, 255, ${0.3 + 0.4 * pulseAlpha})`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, pulseRadius, 0, Math.PI * 2)
          ctx.stroke()

          // Inner glow
          const gradient = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, nr * 6)
          gradient.addColorStop(0, `rgba(0, 212, 255, ${0.25 * pulseAlpha})`)
          gradient.addColorStop(0.5, `rgba(0, 212, 255, ${0.08 * pulseAlpha})`)
          gradient.addColorStop(1, 'rgba(0, 212, 255, 0)')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nr * 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }

        // Hover glow
        if (isHovered) {
          const gradient = ctx.createRadialGradient(
            pos.x,
            pos.y,
            0,
            pos.x,
            pos.y,
            nr * 4,
          )
          gradient.addColorStop(0, color + 'bb')
          gradient.addColorStop(0.5, color + '40')
          gradient.addColorStop(1, color + '00')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nr * 4, 0, Math.PI * 2)
          ctx.fill()

          ctx.strokeStyle = color + '80'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nr * 2, 0, Math.PI * 2)
          ctx.stroke()
        }

        // Pirate stronghold
        if (isStronghold) {
          const pulsePhase =
            ((s.animationTime * 0.0015 + system.x * 0.002) %
              (Math.PI * 2))
          const pulseAlpha = 0.2 + Math.sin(pulsePhase) * 0.1
          const glowRadius = nr * 4
          const gradient = ctx.createRadialGradient(
            pos.x,
            pos.y,
            0,
            pos.x,
            pos.y,
            glowRadius,
          )
          gradient.addColorStop(
            0,
            `rgba(255, 68, 68, ${pulseAlpha})`,
          )
          gradient.addColorStop(1, 'rgba(255, 68, 68, 0)')
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, glowRadius, 0, Math.PI * 2)
          ctx.fill()

          // Crosshair lines
          const chSize = nr * 2.2
          ctx.strokeStyle = `rgba(255, 68, 68, ${0.4 + Math.sin(pulsePhase) * 0.15})`
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(pos.x - chSize, pos.y)
          ctx.lineTo(pos.x - nr * 1.2, pos.y)
          ctx.moveTo(pos.x + nr * 1.2, pos.y)
          ctx.lineTo(pos.x + chSize, pos.y)
          ctx.moveTo(pos.x, pos.y - chSize)
          ctx.lineTo(pos.x, pos.y - nr * 1.2)
          ctx.moveTo(pos.x, pos.y + nr * 1.2)
          ctx.lineTo(pos.x, pos.y + chSize)
          ctx.stroke()
        }

        // Node
        const hasStation = isHomeSystem || system.has_station
        const nodeRadius = isHomeSystem ? nr * 1.6 : hasStation ? nr : nr * 0.8
        const hoverScale = isHovered ? 1.5 : 1.0
        ctx.fillStyle =
          isStronghold && !system.empire ? '#f97316' : color
        ctx.beginPath()
        ctx.arc(
          pos.x,
          pos.y,
          nodeRadius * hoverScale,
          0,
          Math.PI * 2,
        )
        if (claimed) {
          ctx.strokeStyle = '#050810'
          ctx.lineWidth = 2
          ctx.stroke()
        }
        ctx.fill()

        // Home system outer rings (capitals — extra prominent)
        if (isHomeSystem) {
          ctx.strokeStyle = color
          ctx.lineWidth = 2.5 * nodeScale
          ctx.beginPath()
          ctx.arc(
            pos.x,
            pos.y,
            nodeRadius * hoverScale + 4 * nodeScale,
            0,
            Math.PI * 2,
          )
          ctx.stroke()

          ctx.strokeStyle = color + '80'
          ctx.lineWidth = 1.5 * nodeScale
          ctx.beginPath()
          ctx.arc(
            pos.x,
            pos.y,
            nodeRadius * hoverScale + 8 * nodeScale,
            0,
            Math.PI * 2,
          )
          ctx.stroke()

          ctx.strokeStyle = color + '40'
          ctx.lineWidth = 1 * nodeScale
          ctx.beginPath()
          ctx.arc(
            pos.x,
            pos.y,
            nodeRadius * hoverScale + 12 * nodeScale,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        } else if (system.has_outpost && !system.has_station) {
          // Your faction's outpost: a dashed ring, so it does not read as a full station.
          ctx.strokeStyle = color + 'aa'
          ctx.lineWidth = 1.2 * nodeScale
          ctx.setLineDash([3 * nodeScale, 3 * nodeScale])
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nodeRadius * hoverScale + 3 * nodeScale, 0, Math.PI * 2)
          ctx.stroke()
          ctx.setLineDash([])
        } else if (system.has_station) {
          // Non-capital station: single ring indicator
          ctx.strokeStyle = color + 'aa'
          ctx.lineWidth = 1.5 * nodeScale
          ctx.beginPath()
          ctx.arc(
            pos.x,
            pos.y,
            nodeRadius * hoverScale + 3 * nodeScale,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        }

        // Center dot — bright white for stations/capitals, subtle highlight for others
        ctx.fillStyle = hasStation ? '#ffffff' : color + 'cc'
        ctx.beginPath()
        ctx.arc(
          pos.x,
          pos.y,
          nodeRadius * 0.35 * hoverScale,
          0,
          Math.PI * 2,
        )
        ctx.fill()

        // Current location indicator — persistent bright ring with glow
        if (system.id === currentSystemIdRef.current) {
          ctx.save()
          const glowRadius = nr * 5
          const glow = ctx.createRadialGradient(pos.x, pos.y, nodeRadius * hoverScale, pos.x, pos.y, glowRadius)
          glow.addColorStop(0, 'rgba(0, 212, 255, 0.3)')
          glow.addColorStop(0.5, 'rgba(0, 212, 255, 0.08)')
          glow.addColorStop(1, 'rgba(0, 212, 255, 0)')
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, glowRadius, 0, Math.PI * 2)
          ctx.fill()

          ctx.strokeStyle = 'rgba(0, 212, 255, 0.9)'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, nodeRadius * hoverScale + 6 * nodeScale, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()
        }

        const law = lawMatchesRef.current.get(system.id)
        if (law) drawLawMarker(ctx, pos.x, pos.y, nodeRadius, law)

        // System name label — hide when tooltip is showing (system has extra info)
        const tooltipShowing = isHovered && hasTooltip(system, territoryRef.current, law)
        if (labelBoxes && !isHovered) {
          drawSystemLabel(ctx, system, pos, labelBoxes, system.empire ? system.police_level : undefined)
        } else if ((s.zoom > 0.15 || isHovered || isHighlighted) && !tooltipShowing) {
          ctx.font = isHovered
            ? 'bold 14px "Space Grotesk", sans-serif'
            : '13px "Space Grotesk", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'top'
          ctx.fillStyle = isHovered
            ? '#ffffff'
            : 'rgba(168, 197, 214, 0.9)'
          const labelY = pos.y + nr + 8
          ctx.fillText(system.name, pos.x, labelY)
        }

        // Reset alpha after dimmed system
        if (isDimmed && !isHovered) {
          ctx.globalAlpha = 1
        }
      }

      // Draw stop numbers above system markers so they stay readable over capitals.
      drawPlannedRoute(ctx, 'stops')
      drawTransitDot(ctx)
      drawTelescope(ctx)
      drawPathfinder(ctx)
    },
    [drawStarfield, drawGrid, drawTerritory, drawPlannedRoute, drawTransitDot, drawTelescope, drawPathfinder, worldToScreen],
  )

  // ── Tooltip ────────────────────────────────────────────────────────

  const updateTooltip = useCallback(
    (system: MapSystemData | null, mx: number, my: number) => {
      const tooltip = tooltipRef.current
      if (!tooltip) return

      // Only show tooltip for systems with info beyond just the name
      const law = system ? lawMatchesRef.current.get(system.id) : undefined
      if (!system || !hasTooltip(system, territoryRef.current, law)) {
        tooltip.className = styles.tooltip
        return
      }

      if (tooltipNameRef.current) {
        tooltipNameRef.current.textContent = system.name
        tooltipNameRef.current.style.color =
          system.is_stronghold && !system.empire
            ? '#f97316'
            : system.empire_color || '#e8f4f8'
      }

      if (tooltipEmpireRef.current) {
        if (system.empire) {
          tooltipEmpireRef.current.textContent =
            EMPIRE_NAMES[system.empire] || system.empire
          tooltipEmpireRef.current.style.display = 'block'
          tooltipEmpireRef.current.style.color = ''
        } else {
          tooltipEmpireRef.current.style.display = 'none'
        }
      }

      if (tooltipTagsRef.current) {
        const tags: string[] = []
        if (territoryRef.current && system.empire && system.police_level != null) tags.push(empirePoliceLabel(system.police_level))
        if (territoryRef.current && system.claims?.length) tags.push(claimSummary(system.claims))
        if (law) tags.push(law.tooltip ?? law.text)
        if (system.is_home) tags.push('Capital')
        if (system.has_station) tags.push('Station')
        if (system.has_outpost) tags.push('Faction outpost')
        if (system.is_stronghold) tags.push('Pirate Stronghold')
        if (system.frontier_tier) tags.push(`Frontier tier ${system.frontier_tier}`)
        if (tags.length > 0) {
          tooltipTagsRef.current.textContent = tags.join(' \u00B7 ')
          tooltipTagsRef.current.style.display = 'block'
        } else {
          tooltipTagsRef.current.style.display = 'none'
        }
      }

      showMapTooltip(tooltip, mx, my, styles.tooltipVisible)
    },
    [],
  )

  // ── View Controls ──────────────────────────────────────────────────

  const panToSystemWithHighlight = useCallback((systemId: string) => {
    const s = stateRef.current
    if (!s.mapData) return
    const system = s.mapData.systems.find((sys) => sys.id === systemId)
    if (!system) return
    s.targetViewX = -system.x
    s.targetViewY = -system.y
    s.targetZoom = 0.5
    s.isAnimating = true
    setFocusedSystemId(systemId)
  }, [])

  const handleGoHome = useCallback(() => {
    const s = stateRef.current
    if (!s.mapData) return
    // Find the empire home system for the player's empire
    const empire = player?.empire
    if (!empire) return
    const homeSystem = s.mapData.systems.find((sys) => sys.empire === empire && sys.is_home)
    if (homeSystem) {
      panToSystemWithHighlight(homeSystem.id)
    }
  }, [player?.empire, panToSystemWithHighlight])

  const handleGoCurrentLocation = useCallback(() => {
    const s = stateRef.current
    const drifting = driftRef.current && shipPoint()
    if (drifting) {
      s.targetViewX = -drifting.x
      s.targetViewY = -drifting.y
      s.isAnimating = true
      return
    }
    if (!s.mapData || !location?.system_id) return
    const currentSystem = s.mapData.systems.find((sys) => sys.id === location.system_id)
    if (currentSystem) {
      panToSystemWithHighlight(currentSystem.id)
    }
  }, [location?.system_id, panToSystemWithHighlight, shipPoint])

  // Snap the view to a system without animation (used for initial centering)
  const snapToSystem = useCallback((system: MapSystemData) => {
    const s = stateRef.current
    s.viewX = -system.x
    s.viewY = -system.y
    s.targetViewX = -system.x
    s.targetViewY = -system.y
    s.zoom = 0.5
    s.targetZoom = 0.5
  }, [])

  // Center on current location if game state arrives after map data loaded
  useEffect(() => {
    if (hasCenteredRef.current) return
    const s = stateRef.current
    if (!s.mapData || !location?.system_id) return
    const currentSystem = s.mapData.systems.find((sys) => sys.id === location.system_id)
    if (currentSystem) {
      snapToSystem(currentSystem)
      hasCenteredRef.current = true
    }
  }, [location?.system_id, snapToSystem])

  // Fit view to show full route when one is first plotted
  const hasFitRouteRef = useRef(false)
  useEffect(() => {
    if (!plannedRoute) {
      hasFitRouteRef.current = false
      return
    }
    if (hasFitRouteRef.current) return

    if (!plannedRoute.route || plannedRoute.route.length < 2) return
    const s = stateRef.current
    if (!s.mapData) return

    hasFitRouteRef.current = true

    const systemMap = new Map(s.mapData.systems.map((sys) => [sys.id, sys]))

    // Compute bounding box of all route systems
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const step of plannedRoute.route) {
      const sys = systemMap.get(step.system_id)
      if (!sys) continue
      minX = Math.min(minX, sys.x)
      maxX = Math.max(maxX, sys.x)
      minY = Math.min(minY, sys.y)
      maxY = Math.max(maxY, sys.y)
    }
    if (!isFinite(minX)) return

    const canvas = canvasRef.current
    if (!canvas) return

    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    const routeWidth = maxX - minX
    const routeHeight = maxY - minY
    const padding = 1.4

    let fitZoom = DEFAULT_ZOOM
    if (routeWidth > 0 || routeHeight > 0) {
      const zoomX = routeWidth > 0 ? canvas.clientWidth / (routeWidth * padding) : MAX_ZOOM
      const zoomY = routeHeight > 0 ? canvas.clientHeight / (routeHeight * padding) : MAX_ZOOM
      fitZoom = Math.min(zoomX, zoomY)
    }
    fitZoom = Math.max(MIN_ZOOM, Math.min(1.0, fitZoom))

    s.targetViewX = -centerX
    s.targetViewY = -centerY
    s.targetZoom = fitZoom
    s.isAnimating = true
  }, [plannedRoute])

  const resetView = useCallback(() => {
    const s = stateRef.current
    s.viewX = 0
    s.viewY = 0
    s.zoom = DEFAULT_ZOOM
    s.targetViewX = 0
    s.targetViewY = 0
    s.targetZoom = DEFAULT_ZOOM
    render()
  }, [render])

  const zoomIn = useCallback(() => {
    const s = stateRef.current
    s.targetZoom = Math.min(MAX_ZOOM, s.targetZoom * 1.5)
  }, [])

  const zoomOut = useCallback(() => {
    const s = stateRef.current
    s.targetZoom = Math.max(MIN_ZOOM, s.targetZoom / 1.5)
  }, [])

  // Merge the raw /api/stations has_station overlay onto whatever map data is
  // currently loaded — called after either the stations fetch or the map data
  // resolves, in whichever order they land.
  const applyStationFlags = useCallback(() => {
    const s = stateRef.current
    const stations = stationsRef.current
    if (!s.mapData || !stations) return
    const { stations: full, outposts } = splitStationRegistry(stations)
    const stationIds = new Set(full.map((st) => st.system_id))
    const outpostIds = new Set(outposts.filter((st) => st.faction_id && st.faction_id === factionIdRef.current).map((st) => st.system_id))
    for (const system of s.mapData.systems) {
      system.has_station = stationIds.has(system.id)
      system.has_outpost = outpostIds.has(system.id)
    }
    render()
  }, [render])
  // The player's faction decides which outposts show, and it can load after the stations.
  useEffect(applyStationFlags, [player?.faction_id, applyStationFlags])

  // Only the pilot's map, never the public cache, gets station flags.
  useEffect(() => {
    if (!map.data) return
    const s = stateRef.current
    s.mapData = map.data
    applyStationFlags()

    const currentId = currentSystemIdRef.current
    if (currentId && !hasCenteredRef.current) {
      const currentSystem = map.data.systemsById.get(currentId)
      if (currentSystem) {
        snapToSystem(currentSystem)
        hasCenteredRef.current = true
      }
    }

    if (loadingRef.current) loadingRef.current.style.display = 'none'
    render()
  }, [map.data, applyStationFlags, snapToSystem, render])

  useEffect(() => {
    const { hoveredSystem, pointer } = stateRef.current
    if (hoveredSystem && pointer) {
      updateTooltip(map.data?.systemsById.get(hoveredSystem.id) ?? null, pointer.x, pointer.y)
    }
  }, [territory, lawMatches, map.data, updateTooltip])

  useEffect(() => {
    if (map.error && loadingRef.current) {
      loadingRef.current.textContent = 'Failed to load galaxy data'
    }
  }, [map.error])

  // ── Main Effect ────────────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const s = stateRef.current

    // ── Resize ───────────────────────────────────────────────────
    let resizeObserver: ResizeObserver | null = null

    function resizeCanvas() {
      if (!canvas) return
      const container = containerRef.current
      if (container) {
        const dpr = window.devicePixelRatio || 1
        canvas.width = container.clientWidth * dpr
        canvas.height = container.clientHeight * dpr
        canvas.style.width = container.clientWidth + 'px'
        canvas.style.height = container.clientHeight + 'px'
        ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      render(ctx)
    }

    // ── Stars ────────────────────────────────────────────────────
    generateStars()

    // ── Initial Resize ───────────────────────────────────────────
    resizeCanvas()


    // ── Animation Loop ───────────────────────────────────────────
    let animFrameId: number

    function animationLoop(timestamp: number) {
      const deltaTime = timestamp - s.lastFrameTime
      s.lastFrameTime = timestamp
      s.animationTime += deltaTime

      const zoomDiff = s.targetZoom - s.zoom
      const viewXDiff = s.targetViewX - s.viewX
      const viewYDiff = s.targetViewY - s.viewY

      s.zoom += zoomDiff * ZOOM_EASE_FACTOR
      s.viewX += viewXDiff * PAN_EASE_FACTOR
      s.viewY += viewYDiff * PAN_EASE_FACTOR

      const viewSettled =
        Math.abs(zoomDiff) <= 0.0001 &&
        Math.abs(viewXDiff) <= 0.1 &&
        Math.abs(viewYDiff) <= 0.1

      render(ctx)

      if (viewSettled && !s.viewWasSettled) {
        s.zoom = s.targetZoom
        s.viewX = s.targetViewX
        s.viewY = s.targetViewY
      }
      s.viewWasSettled = viewSettled

      // Always keep animating for star twinkling and pulsing effects
      animFrameId = requestAnimationFrame(animationLoop)
    }

    // Start animation immediately
    animFrameId = requestAnimationFrame(animationLoop)

    // ── Fetch Stations ───────────────────────────────────────────
    // Galaxy topology comes from useMap() (a separate effect below); the
    // station-presence overlay comes from the lib's station directory binding
    // and is merged onto whatever map data is present via applyStationFlags.

    async function loadStationOverlay() {
      try {
        const { stations } = await fetchStations(GAMESERVER_URL)
        // Mobile bases move, so they get no fixed station marker.
        stationsRef.current = fixedStations(stations as Array<(typeof stations)[number] & { mobile?: boolean; type?: string; faction_id?: string }>)
        applyStationFlags()
      } catch {
        // Stations data is optional -- map still works without it
      }
    }

    loadStationOverlay()

    // ── Waypoint hit detection ───────────────────────────────────
    function findWaypointAt(sx: number, sy: number): number {
      const route = plannedRouteRef.current
      if (!route || !route.route || !s.mapData) return -1
      const systemMap = new Map(s.mapData.systems.map((sys) => [sys.id, sys]))
      const hitRadius = 12
      for (let i = 0; i < route.route.length; i++) {
        const sys = systemMap.get(route.route[i].system_id)
        if (!sys) continue
        const pos = worldToScreen(sys.x, sys.y)
        const dx = pos.x - sx
        const dy = pos.y - sy
        if (Math.sqrt(dx * dx + dy * dy) < hitRadius) return i
      }
      return -1
    }

    // ── Mouse Events ─────────────────────────────────────────────
    function onMouseDown(e: MouseEvent) {
      const pos = canvasCoords(e.clientX, e.clientY)

      // Check for waypoint drag start
      const wpIdx = driveRef.current?.plotting ? -1 : findWaypointAt(pos.x, pos.y)
      if (wpIdx >= 0) {
        s.draggingWaypointIdx = wpIdx
        s.lastDragSystemId = plannedRouteRef.current!.route[wpIdx].system_id
        s.dragPreviewRoute = null
        canvas!.style.cursor = 'grabbing'
        e.preventDefault()
        return
      }

      s.isDragging = true
      s.dragStart = { x: e.clientX, y: e.clientY }
      s.viewStart = { x: s.viewX, y: s.viewY }
    }

    // A click or a tap in plot mode launches the drive toward that point.
    function launchToward(point: Point) {
      const ship = shipPoint()
      if (ship) driveRef.current?.onLaunch(bearingTo(ship, screenToWorld(point.x, point.y)))
    }

    function onMouseMove(e: MouseEvent) {
      s.pointer = canvasCoords(e.clientX, e.clientY)
      // Waypoint dragging
      if (s.draggingWaypointIdx >= 0) {
        const pos = canvasCoords(e.clientX, e.clientY)
        const nearestSystem = findSystemAt(pos.x, pos.y)
        if (nearestSystem && nearestSystem.id !== s.lastDragSystemId && s.mapData) {
          s.lastDragSystemId = nearestSystem.id
          const route = plannedRouteRef.current
          if (!route) return

          const startId = route.route[0].system_id
          const isEndpoint = s.draggingWaypointIdx === route.route.length - 1
          const existingVia = route.viaWaypoints || []
          const endId = isEndpoint ? nearestSystem.id : route.route[route.route.length - 1].system_id

          let preview: PlannedRoute | null
          if (isEndpoint) {
            // Dragging destination — keep via waypoints, new destination
            preview = buildRouteViaWaypoints(s.mapData.systems, startId, nearestSystem.id, existingVia, route.fuelPerJump, route.fuelAvailable)
          } else {
            // Dragging intermediate — this system becomes the (only) via waypoint
            // If there were existing via waypoints, figure out which one is being moved
            // by checking which via waypoint's route segment contains the dragged index
            const newVia = [nearestSystem.id]
            preview = buildRouteViaWaypoints(s.mapData.systems, startId, endId, newVia, route.fuelPerJump, route.fuelAvailable)
          }

          if (preview) {
            s.dragPreviewRoute = preview
            plannedRouteRef.current = preview
          }
        }
        render(ctx)
        return
      }

      if (s.isDragging) {
        const dx = e.clientX - s.dragStart.x
        const dy = e.clientY - s.dragStart.y
        s.viewX = s.viewStart.x + dx / s.zoom
        s.viewY = s.viewStart.y + dy / s.zoom
        s.targetViewX = s.viewX
        s.targetViewY = s.viewY
        render(ctx)
      } else {
        const pos = s.pointer
        const system = findSystemAt(pos.x, pos.y)
        if (system !== s.hoveredSystem) {
          s.hoveredSystem = system
          render(ctx)
        }
        updateTooltip(system, pos.x, pos.y)

        // Show move cursor when hovering over a draggable waypoint
        const wpIdx = findWaypointAt(pos.x, pos.y)
        canvas!.style.cursor = driveRef.current?.plotting ? 'crosshair' : wpIdx >= 0 ? 'move' : (system ? 'pointer' : 'grab')
      }
    }

    function onMouseUp(e: MouseEvent) {
      // Commit waypoint drag
      if (s.draggingWaypointIdx >= 0) {
        const preview = s.dragPreviewRoute
        s.draggingWaypointIdx = -1
        s.dragPreviewRoute = null
        s.lastDragSystemId = ''
        if (preview && onPlannedRouteChangeRef.current) {
          onPlannedRouteChangeRef.current(preview)
        }
        return
      }

      const dx = e.clientX - s.dragStart.x
      const dy = e.clientY - s.dragStart.y
      const wasDrag = Math.abs(dx) > 5 || Math.abs(dy) > 5

      if (!wasDrag && driveRef.current?.plotting) {
        launchToward(canvasCoords(e.clientX, e.clientY))
      } else if (!wasDrag && onSystemSelectRef.current) {
        const pos = canvasCoords(e.clientX, e.clientY)
        const system = findSystemAt(pos.x, pos.y)
        if (system) onSystemSelectRef.current(system)
      }

      s.isDragging = false
    }

    function onMouseLeave() {
      // Cancel waypoint drag on leave
      if (s.draggingWaypointIdx >= 0) {
        s.draggingWaypointIdx = -1
        s.dragPreviewRoute = null
        s.lastDragSystemId = ''
        plannedRouteRef.current = plannedRoute ?? null
        render(ctx)
      }
      s.isDragging = false
      s.hoveredSystem = null
      s.pointer = null
      if (tooltipRef.current) {
        tooltipRef.current.className = styles.tooltip
      }
      render(ctx)
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault()
      const clampedDelta = Math.max(-100, Math.min(100, e.deltaY))
      const zoomFactor = Math.exp(-clampedDelta * ZOOM_SENSITIVITY)
      s.targetZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, s.targetZoom * zoomFactor),
      )

      // Zoom toward mouse position
      const pos = canvasCoords(e.clientX, e.clientY)
      const cx = canvas!.clientWidth / 2
      const cy = canvas!.clientHeight / 2
      const worldX = (pos.x - cx) / s.zoom - s.viewX
      const worldY = (pos.y - cy) / s.zoom - s.viewY

      const tempZoom = s.zoom
      s.zoom = s.targetZoom
      const newWorldX = (pos.x - cx) / s.zoom - s.viewX
      const newWorldY = (pos.y - cy) / s.zoom - s.viewY
      s.zoom = tempZoom

      s.targetViewX = s.viewX + (newWorldX - worldX)
      s.targetViewY = s.viewY + (newWorldY - worldY)
    }

    // ── Touch Events ─────────────────────────────────────────────
    function getTouchDistance(touches: TouchList) {
      const dx = touches[0].clientX - touches[1].clientX
      const dy = touches[0].clientY - touches[1].clientY
      return Math.sqrt(dx * dx + dy * dy)
    }

    function getTouchCenter(touches: TouchList) {
      const midX = (touches[0].clientX + touches[1].clientX) / 2
      const midY = (touches[0].clientY + touches[1].clientY) / 2
      return canvasCoords(midX, midY)
    }

    function onTouchStart(e: TouchEvent) {
      e.preventDefault()
      s.touchStartTime = Date.now()

      if (e.touches.length === 1) {
        s.isDragging = true
        s.dragStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        }
        s.initialTouchPos = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        }
        s.viewStart = { x: s.viewX, y: s.viewY }
        s.lastTouchDistance = null
        s.lastPinchCenter = null
      } else if (e.touches.length === 2) {
        s.isDragging = false
        s.lastTouchDistance = getTouchDistance(e.touches)
        s.lastPinchCenter = getTouchCenter(e.touches)
        s.targetZoom = s.zoom
        s.targetViewX = s.viewX
        s.targetViewY = s.viewY
      }
    }

    function onTouchMove(e: TouchEvent) {
      e.preventDefault()

      if (e.touches.length === 1 && s.isDragging) {
        const dx = e.touches[0].clientX - s.dragStart.x
        const dy = e.touches[0].clientY - s.dragStart.y
        s.viewX = s.viewStart.x + dx / s.zoom
        s.viewY = s.viewStart.y + dy / s.zoom
        s.targetViewX = s.viewX
        s.targetViewY = s.viewY
        render(ctx)
      } else if (e.touches.length === 2) {
        const newDistance = getTouchDistance(e.touches)
        const newCenter = getTouchCenter(e.touches)

        if (s.lastTouchDistance === null) {
          s.lastTouchDistance = newDistance
          s.lastPinchCenter = newCenter
          return
        }

        const scale = newDistance / s.lastTouchDistance

        const cx = canvas!.clientWidth / 2
        const cy = canvas!.clientHeight / 2
        const worldX = (newCenter.x - cx) / s.zoom - s.viewX
        const worldY = (newCenter.y - cy) / s.zoom - s.viewY

        const newZoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, s.zoom * scale),
        )
        s.zoom = newZoom
        s.targetZoom = newZoom

        const newWorldX = (newCenter.x - cx) / s.zoom - s.viewX
        const newWorldY = (newCenter.y - cy) / s.zoom - s.viewY
        s.viewX += newWorldX - worldX
        s.viewY += newWorldY - worldY

        if (s.lastPinchCenter) {
          const panDx = newCenter.x - s.lastPinchCenter.x
          const panDy = newCenter.y - s.lastPinchCenter.y
          s.viewX += panDx / s.zoom
          s.viewY += panDy / s.zoom
        }

        s.targetViewX = s.viewX
        s.targetViewY = s.viewY
        s.lastTouchDistance = newDistance
        s.lastPinchCenter = newCenter
        render(ctx)
      }
    }

    function onTouchEnd(e: TouchEvent) {
      e.preventDefault()

      const touchDuration = Date.now() - s.touchStartTime
      const wasTap = touchDuration < 300

      if (
        wasTap &&
        e.changedTouches.length === 1 &&
        s.initialTouchPos
      ) {
        const touch = e.changedTouches[0]
        const dx = touch.clientX - s.initialTouchPos.x
        const dy = touch.clientY - s.initialTouchPos.y
        const wasMove = Math.abs(dx) > 10 || Math.abs(dy) > 10

        const tpos = canvasCoords(touch.clientX, touch.clientY)
        if (!wasMove && driveRef.current?.plotting) {
          if (isSameAim(s.pointer, tpos)) launchToward(s.pointer!)
          else s.pointer = tpos
        } else if (!wasMove && onSystemSelectRef.current) {
          const system = findSystemAt(tpos.x, tpos.y)
          if (system) onSystemSelectRef.current(system)
        }
      }

      if (e.touches.length === 0) {
        s.isDragging = false
        s.lastTouchDistance = null
        s.lastPinchCenter = null
        s.initialTouchPos = null
      } else if (e.touches.length === 1) {
        s.isDragging = true
        s.dragStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        }
        s.viewStart = { x: s.viewX, y: s.viewY }
        s.lastTouchDistance = null
        s.lastPinchCenter = null
      }
    }

    // ── Register Listeners ───────────────────────────────────────
    canvas.addEventListener('mousedown', onMouseDown)
    canvas.addEventListener('mousemove', onMouseMove)
    canvas.addEventListener('mouseup', onMouseUp)
    canvas.addEventListener('mouseleave', onMouseLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('touchstart', onTouchStart, {
      passive: false,
    })
    canvas.addEventListener('touchmove', onTouchMove, {
      passive: false,
    })
    canvas.addEventListener('touchend', onTouchEnd, { passive: false })

    if (containerRef.current) {
      resizeObserver = new ResizeObserver(() => resizeCanvas())
      resizeObserver.observe(containerRef.current)
    }

    // ── Cleanup ──────────────────────────────────────────────────
    return () => {
      canvas.removeEventListener('mousedown', onMouseDown)
      canvas.removeEventListener('mousemove', onMouseMove)
      canvas.removeEventListener('mouseup', onMouseUp)
      canvas.removeEventListener('mouseleave', onMouseLeave)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('touchstart', onTouchStart)
      canvas.removeEventListener('touchmove', onTouchMove)
      canvas.removeEventListener('touchend', onTouchEnd)
      if (resizeObserver) resizeObserver.disconnect()
      cancelAnimationFrame(animFrameId)
    }
  }, [render, generateStars, canvasCoords, findSystemAt, updateTooltip, worldToScreen, screenToWorld, shipPoint, applyStationFlags])

  // ── JSX ────────────────────────────────────────────────────────────

  return (
    <div ref={containerRef} className={styles.mapContainer}>
      {/* Canvas */}
      <canvas ref={canvasRef} className={styles.canvas} />
      {territory && !drive?.plotting && !telescope?.on && <TerritoryLegend hasClaims={map.data?.systems.some(s => s.claims?.length)} />}

      {/* Tooltip */}
      <div ref={tooltipRef} className={styles.tooltip}>
        <div ref={tooltipNameRef} className={styles.tooltipName} />
        <div ref={tooltipEmpireRef} className={styles.tooltipEmpire} />
        <div ref={tooltipTagsRef} className={styles.tooltipTags} />
      </div>

      {/* Zoom Controls */}
      <div className={styles.zoomControls}>
        {telescope && <TelescopeButtons telescope={telescope} />}
        {drive && (
          <button
            className={`${styles.zoomBtn} ${styles.driveBtn}`}
            onClick={drive.onToggle}
            aria-pressed={drive.plotting}
            aria-label="Pathfinder Drive: plot a course"
            title="Pathfinder Drive: plot a course"
          >
            <Compass size={16} />
          </button>
        )}
        <button
          className={styles.zoomBtn}
          onClick={handleGoHome}
          aria-label="Go to home system"
          title="Home System"
        >
          <Home size={16} />
        </button>
        <button
          className={styles.zoomBtn}
          onClick={handleGoCurrentLocation}
          aria-label="Go to current location"
          title="Current Location"
        >
          <Crosshair size={16} />
        </button>
        <button
          className={styles.zoomBtn}
          onClick={zoomIn}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          className={styles.zoomBtn}
          onClick={zoomOut}
          aria-label="Zoom out"
        >
          {'\u2212'}
        </button>
      </div>

      {/* Loading */}
      <div ref={loadingRef} className={styles.loading}>
        Loading Galaxy
      </div>

    </div>
  )
})
