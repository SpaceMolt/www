'use client'

// Fleet intelligence galaxy canvas. Forked from the /play GalaxyPanel canvas
// core (DPR sizing, pan/zoom, touch, world↔screen transform) but fully
// props-driven: no game-state coupling, no fetching — the page supplies
// topology, fog-of-war sets, agent positions, and trails.

import { useEffect, useLayoutEffect, useRef, useState, useCallback, useImperativeHandle, useMemo, forwardRef } from 'react'
import { drawGateLanes, type MapGate } from '@/lib/gateLanes'
import { stationRingOwner, visibleOnDarkMap } from '@/lib/stationPresentation'
import { createTerritoryLayer } from '@/lib/territory'
import { empirePoliceLabel, showMapTooltip } from '@/lib/mapLabels'
import { drawLawMarker, type LawHighlight } from '@/lib/mapLaws'
import { claimSummary } from '@/lib/factionClaims'
import type {
  IntelAgent,
  IntelBattleHeat,
  IntelLayerState,
  IntelMapSystem,
  KnownWormhole,
  Minefield,
  PrizeRecovery,
  PublicStation,
  TrailSegment,
  TransitMarker,
} from '@/lib/intelTypes'
import {
  driftDirection,
  driftPosition,
  transitProgress,
  type TickClock,
} from '@/lib/transitMotion'
import {
  formatTicksLeft,
  mobileBaseLabel,
  mobileBaseStatus,
  type PublicMobileBase,
} from '@/lib/mobileBases'
import {
  layoutMobileBaseMarkers,
  mobileBaseColor,
  mobileBaseMarkerAt,
  type MobileBaseMarker,
} from '@/components/mobileBaseMarkers'
import { BATTLE_CATEGORY_META } from '@/lib/battle/types'
import styles from './IntelMapCanvas.module.css'

// ── Constants ──────────────────────────────────────────────────────────

const NODE_RADIUS = 6
const DEFAULT_COLOR = '#5a6a7a'
const UNKNOWN_COLOR = '#3a4654'
const PRIZE_COLOR = '#ffd93d' // --warning-yellow
const LINE_COLOR = 'rgba(140, 170, 200, 0.6)'
const UNKNOWN_LINE_COLOR = 'rgba(90, 106, 122, 0.08)'
const INTEL_OUTLINE_COLOR = 'rgba(168, 197, 214, 0.75)'
const SELECTED_COLOR = 'rgba(0, 212, 255, 0.9)'
const WORMHOLE_COLOR = 'rgba(190, 120, 255, 0.85)'
const BATTLE_HEAT_COLOR = BATTLE_CATEGORY_META.pvp.color
const PIRATE_HEAT_COLOR = BATTLE_CATEGORY_META.pirate.color
const OWN_MINES_COLOR = '#2dd4bf'
const HOSTILE_MINES_COLOR = '#ff4d5e'
/** Screen-space hexagon radius of a mobile base marker; agent transit dots are 3. */
const MOBILE_BASE_RADIUS = 7
/** How far a parked mobile base sits from its system node, in screen pixels. */
const MOBILE_BASE_PARK_DISTANCE = 22
const MOBILE_BASE_HIT_RADIUS = MOBILE_BASE_RADIUS + 5
const MIN_ZOOM = 0.001
const MAX_ZOOM = 50
const ZOOM_SENSITIVITY = 0.002
const STAR_COUNT = 800
const ZOOM_EASE_FACTOR = 0.15
const PAN_EASE_FACTOR = 0.12
const DEFAULT_ZOOM = 0.08
// Unexplored systems stay faintly visible so the galaxy keeps its shape at
// any zoom — fog dims, it doesn't erase.
const UNKNOWN_ALPHA = 0.3
// Agent-system labels render well before general labels, but still hide at
// far zoom where a big fleet's labels would collapse into overlapping mush.
const AGENT_LABEL_MIN_ZOOM = 0.045
/** How far a void drift's projection is drawn ahead of the ship, in world units. */
const VOID_PROJECTION_LENGTH = 2_500
export const EMPIRE_NAMES: Record<string, string> = {
  solarian: 'Solarian Confederacy',
  voidborn: 'Voidborn Collective',
  crimson: 'Crimson Pact',
  nebula: 'Nebula Trade Federation',
  outerrim: 'Outer Rim Explorers',
}

const trailConnectionKey = (from: string, to: string) =>
  from < to ? `${from}\u0000${to}` : `${to}\u0000${from}`

export function buildTrailFocus(trails: TrailSegment[], transits: TransitMarker[]) {
  const systems = new Set<string>()
  const connections = new Set<string>()
  const addSegment = (segment: Pick<TrailSegment, 'from' | 'to'>) => {
    systems.add(segment.from)
    if (!segment.to) return // a void drift has no destination
    systems.add(segment.to)
    connections.add(trailConnectionKey(segment.from, segment.to))
  }
  for (const segment of trails) addSegment(segment)
  for (const transit of transits) addSegment(transit)
  return { systems, connections }
}

export function isConnectionTrailFocused(connections: Set<string>, from: string, to: string) {
  return connections.has(trailConnectionKey(from, to))
}

/** The snapshot can outlive a wormhole between refreshes, so re-check expiry at draw time. */
export function isWormholeActive(wormhole: KnownWormhole, nowMs: number) {
  return !wormhole.expires_at || Date.parse(wormhole.expires_at) > nowMs
}

export function shouldDimSystemForTrailFocus(
  enabled: boolean,
  focusedSystems: Set<string>,
  systemId: string,
  isHovered: boolean,
  isSelected: boolean,
) {
  return enabled && !focusedSystems.has(systemId) && !isHovered && !isSelected
}

export function shouldShowSystemLabel(
  namesEnabled: boolean,
  isHovered: boolean,
  isSelected: boolean,
  agentCount: number,
  zoom: number,
) {
  if (!namesEnabled || isHovered) return false
  return isSelected || (agentCount > 0 && zoom > AGENT_LABEL_MIN_ZOOM) || zoom > 0.15
}

function fallbackFactionColor(factionId: string) {
  // FNV-1a gives each id a stable pseudo-random point in a green band between
  // Solarian yellow and Outer Rim teal. Keeping generated hues between 90° and
  // 135° leaves at least 35° of separation from every canonical empire color.
  let hash = 2166136261
  for (let i = 0; i < factionId.length; i++) {
    hash ^= factionId.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const unsigned = hash >>> 0
  const hue = 90 + (unsigned % 46)
  const saturation = 68 + ((unsigned >>> 8) % 20)
  const lightness = 52 + ((unsigned >>> 16) % 14)
  return `hsl(${hue} ${saturation}% ${lightness}%)`
}

/** Split the inner ring between owners. Keep a separate red ring for hostile mines. */
export function minefieldRings(field: Minefield, isHome = false) {
  // Leave room for the system outline even at maximum hover size.
  const innerRadius = isHome ? 3.7 : 2.5
  const owners = field.filter((row) => row.kind === 'own').length
  const turn = 2 * Math.PI
  return field.map(({ count, kind, faction, tick }, i) => {
    if (kind === 'hostile') {
      return { count, tick, label: 'Hostile', color: HOSTILE_MINES_COLOR, radius: innerRadius + 0.8, start: 0, end: turn }
    }
    return {
      count,
      label: faction ? faction.name || faction.tag || faction.faction_id : 'Own',
      color: faction ? visibleOnDarkMap(faction.color || fallbackFactionColor(faction.faction_id)) : OWN_MINES_COLOR,
      radius: innerRadius,
      start: turn * i / owners,
      end: turn * (i + 1) / owners,
    }
  })
}

export function MinefieldSummary({ rings, tickNow = null }: {
  rings: ReturnType<typeof minefieldRings>
  tickNow?: number | null
}) {
  return rings.map(({ color, label, count, radius, start, tick }) => (
    <div className={styles.mineRow} key={`${radius}-${start}`}>
      <i aria-hidden="true" style={{ borderColor: color }} />
      {label}
      <span>
        {count} {count === 1 ? 'mine' : 'mines'}
        {tick && tickNow !== null ? `, read ${formatTicksLeft(tickNow - tick)} ago` : ''}
      </span>
    </div>
  ))
}

/** Mobile base colour: owner colour, hashed faction colour, capital empire colour, else cyan. */
function markerColor(base: PublicMobileBase, systems: Map<string, IntelMapSystem>): string {
  if (base.faction_id && !base.faction_color && !base.wrecked) return fallbackFactionColor(base.faction_id)
  return mobileBaseColor(base, base.system_id ? systems.get(base.system_id)?.empire_color : undefined)
}

export function getStationRingStyle(stations: PublicStation[], systemColor: string) {
  const factionStation = stationRingOwner(stations)
  if (factionStation === 'multiple') return { color: systemColor, dashed: true }
  if (factionStation?.faction_id) {
    return {
      color: visibleOnDarkMap(factionStation.faction_color || fallbackFactionColor(factionStation.faction_id)),
      dashed: true,
    }
  }
  return {
    color: systemColor,
    dashed: false,
  }
}

/** Splits a system's battle counts into the two heat colors. */
export function battleHeatCounts(heat: IntelBattleHeat): { pirate: number; other: number } {
  return {
    pirate: heat.pirate ?? 0,
    other: (heat.pvp ?? 0) + (heat.police ?? 0) + (heat.pve ?? 0) + (heat.leviathan ?? 0),
  }
}

// ── Types ──────────────────────────────────────────────────────────────

export interface IntelMapCanvasHandle {
  panToSystem: (systemId: string) => void
}

interface IntelMapCanvasProps {
  systems: IntelMapSystem[]
  exploredSystems: Set<string>
  intelSystems: Set<string>
  /** Every station in the galaxy, keyed by system. Public knowledge — not fogged. */
  stationsBySystem: Map<string, PublicStation[]>
  agentsBySystem: Map<string, IntelAgent[]>
  /** Claimed prizes, keyed by the system they are in (or the leg origin mid-jump). */
  prizesBySystem: Map<string, PrizeRecovery[]>
  /** Recent battles, keyed by system. */
  battleHeat: Map<string, IntelBattleHeat>
  /** Mines faction intel has read, keyed by system. */
  minefields: Map<string, Minefield>
  lawMatches: ReadonlyMap<string, LawHighlight>
  trails: TrailSegment[]
  transits: TransitMarker[]
  wormholes: KnownWormhole[]
  /** Player-built jump gates. Public knowledge — never hidden by fog. */
  gates: MapGate[]
  /** Faction mobile bases and the mobile capital. Public knowledge — never hidden by fog. */
  mobileBases: PublicMobileBase[]
  /** Server tick estimate; read every frame so in-flight agents advance smoothly */
  tickClock: TickClock
  selectedSystemId: string | null
  layers: IntelLayerState
  onSystemSelect: (id: string) => void
  /** Snap the initial view here once systems are available (e.g. first agent's system) */
  initialFocusSystemId?: string | null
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

type Visibility = 'explored' | 'intel' | 'unknown'

export function systemVisibility(
  id: string,
  layers: Pick<IntelLayerState, 'fog' | 'intel'>,
  explored: ReadonlySet<string>,
  intel: ReadonlySet<string>,
): Visibility {
  if (!layers.fog || explored.has(id)) return 'explored'
  if (layers.intel && intel.has(id)) return 'intel'
  return 'unknown'
}

export const IntelMapCanvas = forwardRef<IntelMapCanvasHandle, IntelMapCanvasProps>(
  function IntelMapCanvas(
    {
      systems,
      exploredSystems,
      intelSystems,
      stationsBySystem,
      agentsBySystem,
      prizesBySystem,
      battleHeat,
      minefields,
      lawMatches,
      trails,
      transits,
      wormholes,
      gates,
      mobileBases,
      tickClock,
      selectedSystemId,
      layers,
      onSystemSelect,
      initialFocusSystemId,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const tooltipRef = useRef<HTMLDivElement>(null)
    const tooltipNameRef = useRef<HTMLDivElement>(null)
    const tooltipEmpireRef = useRef<HTMLDivElement>(null)
    const tooltipTagsRef = useRef<HTMLDivElement>(null)
    const tooltipPoint = useRef({ x: 0, y: 0 })
    const [tooltipSystem, setTooltipSystem] = useState<string>()

    // Mutable canvas state — the RAF loop reads these refs, not React state
    const stateRef = useRef({
      hoveredSystem: null as IntelMapSystem | null,
      hoveredMobileBase: null as PublicMobileBase | null,
      /** Where each mobile base was drawn last frame, for hit testing. */
      mobileBaseMarkers: [] as MobileBaseMarker[],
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
      viewWasSettled: true,
      stars: [] as Star[],
      lastTouchDistance: null as number | null,
      lastPinchCenter: null as { x: number; y: number } | null,
      touchStartTime: 0,
      initialTouchPos: null as { x: number; y: number } | null,
      hasCentered: false,
    })

    // Props mirrored into refs so the render loop always sees current data
    const systemsProp = useRef(systems)
    systemsProp.current = systems
    const systemsById = useMemo(() => new Map(systems.map((s) => [s.id, s])), [systems])
    const systemsByIdRef = useRef(systemsById)
    systemsByIdRef.current = systemsById
    const exploredRef = useRef(exploredSystems)
    exploredRef.current = exploredSystems
    const intelRef = useRef(intelSystems)
    intelRef.current = intelSystems
    const stationsRef = useRef(stationsBySystem)
    stationsRef.current = stationsBySystem
    const agentsBySystemRef = useRef(agentsBySystem)
    agentsBySystemRef.current = agentsBySystem
    const prizesBySystemRef = useRef(prizesBySystem)
    prizesBySystemRef.current = prizesBySystem
    const battleHeatRef = useRef(battleHeat)
    battleHeatRef.current = battleHeat
    const rings = useMemo(
      () => new Map(Array.from(minefields, ([id, field]) => [
        id, minefieldRings(field, systemsById.get(id)?.is_home),
      ])),
      [minefields, systemsById],
    )
    const minefieldsRef = useRef(rings)
    minefieldsRef.current = rings
    const tooltipRings = layers.mines && tooltipSystem ? rings.get(tooltipSystem) : undefined
    const lawMatchesRef = useRef(lawMatches)
    lawMatchesRef.current = lawMatches
    const trailsRef = useRef(trails)
    trailsRef.current = trails
    const transitsRef = useRef(transits)
    transitsRef.current = transits
    const wormholesRef = useRef(wormholes)
    wormholesRef.current = wormholes
    const gatesRef = useRef(gates)
    gatesRef.current = gates
    const mobileBasesRef = useRef(mobileBases)
    mobileBasesRef.current = mobileBases
    const trailFocus = useMemo(() => buildTrailFocus(trails, transits), [trails, transits])
    const trailFocusRef = useRef(trailFocus)
    trailFocusRef.current = trailFocus

    const tickClockRef = useRef(tickClock)
    tickClockRef.current = tickClock
    const selectedRef = useRef(selectedSystemId)
    selectedRef.current = selectedSystemId
    const layersRef = useRef(layers)
    layersRef.current = layers
    const onSystemSelectRef = useRef(onSystemSelect)
    onSystemSelectRef.current = onSystemSelect

    // Galaxy bounds for the dynamic zoom-out floor: at maximum zoom-out the
    // galaxy still fills most of the viewport instead of shrinking to a dot.
    const galaxyBoundsRef = useRef<{ spanX: number; spanY: number } | null>(null)
    useEffect(() => {
      if (systems.length < 2) {
        galaxyBoundsRef.current = null
        return
      }
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (const s of systems) {
        if (s.x < minX) minX = s.x
        if (s.x > maxX) maxX = s.x
        if (s.y < minY) minY = s.y
        if (s.y > maxY) maxY = s.y
      }
      galaxyBoundsRef.current = { spanX: maxX - minX, spanY: maxY - minY }
    }, [systems])

    const effectiveMinZoom = useCallback(() => {
      const canvas = canvasRef.current
      const bounds = galaxyBoundsRef.current
      if (!canvas || !bounds || bounds.spanX <= 0 || bounds.spanY <= 0) return MIN_ZOOM
      const fit = Math.min(
        canvas.clientWidth / (bounds.spanX * 1.3),
        canvas.clientHeight / (bounds.spanY * 1.3),
      )
      return Math.max(MIN_ZOOM, fit)
    }, [])

    // ── Imperative API ─────────────────────────────────────────────────

    // Centre on the system, but leave the zoom where the user put it — yanking
    // them to a fixed zoom level from wherever they were reading is disorienting.
    const panToSystem = useCallback((systemId: string) => {
      const system = systemsByIdRef.current.get(systemId)
      if (!system) return
      const s = stateRef.current
      s.targetViewX = -system.x
      s.targetViewY = -system.y
    }, [])

    useImperativeHandle(ref, () => ({ panToSystem }), [panToSystem])

    // Snap to the initial focus system once, without animation
    useEffect(() => {
      const s = stateRef.current
      if (s.hasCentered || !initialFocusSystemId) return
      const system = systemsByIdRef.current.get(initialFocusSystemId)
      if (!system) return
      s.hasCentered = true
      s.viewX = -system.x
      s.viewY = -system.y
      s.targetViewX = -system.x
      s.targetViewY = -system.y
      s.zoom = 0.35
      s.targetZoom = 0.35
    }, [initialFocusSystemId, systems])

    // ── Coordinate helpers ─────────────────────────────────────────────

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
      return {
        x: canvas.clientWidth / 2 + (wx + s.viewX) * s.zoom,
        y: canvas.clientHeight / 2 + (wy + s.viewY) * s.zoom,
      }
    }, [])

    const screenToWorld = useCallback((sx: number, sy: number) => {
      const canvas = canvasRef.current
      if (!canvas) return { x: 0, y: 0 }
      const s = stateRef.current
      return {
        x: (sx - canvas.clientWidth / 2) / s.zoom - s.viewX,
        y: (sy - canvas.clientHeight / 2) / s.zoom - s.viewY,
      }
    }, [])

    const findSystemAt = useCallback(
      (sx: number, sy: number): IntelMapSystem | null => {
        const hitRadius = NODE_RADIUS * 2.5
        let closest: IntelMapSystem | null = null
        let closestDist = Infinity
        for (const system of systemsProp.current) {
          const pos = worldToScreen(system.x, system.y)
          const dx = pos.x - sx
          const dy = pos.y - sy
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < hitRadius && dist < closestDist) {
            closest = system
            closestDist = dist
          }
        }
        return closest
      },
      [worldToScreen],
    )

    const visibilityOf = useCallback((id: string) =>
      systemVisibility(id, layersRef.current, exploredRef.current, intelRef.current), [])

    // ── Star generation ────────────────────────────────────────────────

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
            Math.random() > 0.92 ? (Math.random() > 0.5 ? '#aaddff' : '#ffddaa') : '#ffffff',
        })
      }
      stateRef.current.stars = stars
    }, [])

    // ── Rendering ──────────────────────────────────────────────────────

    const drawTerritory = useMemo(createTerritoryLayer, [])

    const drawStarfield = useCallback((ctx: CanvasRenderingContext2D) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const s = stateRef.current
      for (const star of s.stars) {
        const x = star.x * canvas.clientWidth
        const y = star.y * canvas.clientHeight
        const twinkle =
          0.5 + 0.5 * Math.sin(s.animationTime * 0.001 * star.twinkleSpeed + star.twinkleOffset)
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
    }, [])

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

    const drawTrails = useCallback(
      (ctx: CanvasRenderingContext2D) => {
        if (!layersRef.current.trails) return
        const byId = systemsByIdRef.current
        ctx.save()
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (const segment of trailsRef.current) {
          const fromSys = byId.get(segment.from)
          const toSys = byId.get(segment.to)
          if (!fromSys || !toSys) continue
          const to = worldToScreen(toSys.x, toSys.y)
          // Newest segments bright, oldest faint
          ctx.globalAlpha = 0.12 + 0.6 * (1 - segment.age)
          ctx.strokeStyle = segment.color
          ctx.beginPath()
          for (const [index, point] of (segment.waypoints ?? [fromSys]).entries()) {
            const screen = worldToScreen(point.x, point.y)
            if (index === 0) ctx.moveTo(screen.x, screen.y)
            else ctx.lineTo(screen.x, screen.y)
          }
          ctx.lineTo(to.x, to.y)
          ctx.stroke()
        }
        ctx.restore()
      },
      [worldToScreen],
    )

    const drawTransits = useCallback(
      (ctx: CanvasRenderingContext2D) => {
        if (!layersRef.current.agents) return
        const tickNow = tickClockRef.current.now()
        if (tickNow === null) return
        const byId = systemsByIdRef.current
        ctx.save()
        for (const transit of transitsRef.current) {
          let x: number
          let y: number
          if (transit.pathfinder) {
            const at = driftPosition(transit.pathfinder, transit.startTick, transit.arrivalTick, tickNow)
            const here = worldToScreen(at.x, at.y)
            x = here.x
            y = here.y

            // The route flown so far: every leg origin, then the ship.
            const waypoints = transit.waypoints?.length
              ? transit.waypoints
              : [{ x: transit.pathfinder.origin_x, y: transit.pathfinder.origin_y }]
            ctx.strokeStyle = transit.color
            ctx.globalAlpha = 0.6
            ctx.lineWidth = 2
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            ctx.beginPath()
            waypoints.forEach((point, index) => {
              const screen = worldToScreen(point.x, point.y)
              if (index === 0) ctx.moveTo(screen.x, screen.y)
              else ctx.lineTo(screen.x, screen.y)
            })
            ctx.lineTo(x, y)
            ctx.stroke()
            ctx.globalAlpha = 1

            // Where the current heading leads: the system it will drop out at,
            // or nothing at all.
            const toSys = byId.get(transit.to)
            let end: { x: number; y: number }
            if (toSys) {
              end = worldToScreen(toSys.x, toSys.y)
            } else {
              const dir = driftDirection(transit.pathfinder)
              end = worldToScreen(
                at.x + dir.x * VOID_PROJECTION_LENGTH,
                at.y + dir.y * VOID_PROJECTION_LENGTH,
              )
            }
            ctx.strokeStyle = toSys ? 'rgba(0, 212, 255, 0.35)' : 'rgba(0, 212, 255, 0.2)'
            ctx.lineWidth = 1.5
            ctx.setLineDash([4, 6])
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(end.x, end.y)
            ctx.stroke()
            ctx.setLineDash([])
            if (toSys) {
              ctx.strokeStyle = 'rgba(0, 212, 255, 0.7)'
              ctx.lineWidth = 1.5
              ctx.beginPath()
              ctx.arc(end.x, end.y, NODE_RADIUS * 2, 0, Math.PI * 2)
              ctx.stroke()
            }
          } else {
            const fromSys = byId.get(transit.from)
            const toSys = byId.get(transit.to)
            if (!fromSys || !toSys) continue
            const from = worldToScreen(fromSys.x, fromSys.y)
            const to = worldToScreen(toSys.x, toSys.y)

            // Faint guide line for the jump in progress
            ctx.strokeStyle = 'rgba(0, 212, 255, 0.25)'
            ctx.lineWidth = 1.5
            ctx.setLineDash([4, 6])
            ctx.beginPath()
            ctx.moveTo(from.x, from.y)
            ctx.lineTo(to.x, to.y)
            ctx.stroke()
            ctx.setLineDash([])

            // Where the agent actually is: the fraction of the flight elapsed.
            const t = transitProgress(transit.startTick, transit.arrivalTick, tickNow)
            x = from.x + (to.x - from.x) * t
            y = from.y + (to.y - from.y) * t
          }

          const glow = ctx.createRadialGradient(x, y, 1, x, y, 10)
          glow.addColorStop(0, 'rgba(0, 212, 255, 0.7)')
          glow.addColorStop(1, 'rgba(0, 212, 255, 0)')
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(x, y, 10, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = 'rgba(0, 212, 255, 1)'
          ctx.beginPath()
          ctx.arc(x, y, 3, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      },
      [worldToScreen],
    )

    // Mobile bases: a hexagon in the owner's colour. Parked ones sit up-right of
    // their system on a thin tether; jumping ones ride the lane with a dashed
    // line to where they are headed. Drawn before transits so an agent docked
    // aboard a jumping base shows as a dot inside its hexagon.
    const drawMobileBases = useCallback(
      (ctx: CanvasRenderingContext2D, nodeScale: number) => {
        const s = stateRef.current
        if (!layersRef.current.mobileBases) {
          s.mobileBaseMarkers = []
          return
        }
        const byId = systemsByIdRef.current
        const scale = Math.max(nodeScale, 0.7)
        const markers = layoutMobileBaseMarkers(
          mobileBasesRef.current,
          tickClockRef.current.now(),
          (id) => byId.get(id),
          worldToScreen,
          MOBILE_BASE_PARK_DISTANCE * scale,
        )
        s.mobileBaseMarkers = markers
        ctx.save()
        for (const { base, x, y, anchorX, anchorY, jumping, angle } of markers) {
          const color = markerColor(base, byId)
          const isHovered = s.hoveredMobileBase?.base_id === base.base_id
          const radius = MOBILE_BASE_RADIUS * scale * (isHovered ? 1.3 : 1)
          ctx.globalAlpha = base.wrecked ? 0.5 : 1
          // Public info, so shown under fog, but as faint as the system it holds in.
          if (!jumping && visibilityOf(base.system_id!) === 'unknown' && !isHovered) {
            ctx.globalAlpha *= 0.55
          }
          ctx.strokeStyle = color
          ctx.lineWidth = 1
          // Jumping: dashed line on to the destination. Parked: tether to the node.
          if (jumping) ctx.setLineDash([4, 6])
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(anchorX, anchorY)
          ctx.stroke()
          ctx.setLineDash([])

          ctx.fillStyle = '#0a1420'
          ctx.lineWidth = 2
          if (!base.wrecked) {
            ctx.shadowColor = color
            ctx.shadowBlur = isHovered ? 14 : 8
          }
          ctx.beginPath()
          for (let i = 0; i < 6; i++) {
            const a = angle + (i * Math.PI) / 3
            if (i === 0) ctx.moveTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius)
            else ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius)
          }
          ctx.closePath()
          ctx.fill()
          // Dark outline keeps the rim visible over same-colour territory.
          ctx.strokeStyle = '#050810'
          ctx.lineWidth = 4
          ctx.stroke()
          ctx.strokeStyle = color
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.shadowBlur = 0

          if (shouldShowSystemLabel(layersRef.current.names, isHovered, false, 0, s.zoom)) {
            ctx.font = '11px "Space Grotesk", sans-serif'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillStyle = color
            ctx.strokeStyle = '#050810'
            ctx.lineWidth = 3
            ctx.strokeText(mobileBaseLabel(base), x + radius + 5, y)
            ctx.fillText(mobileBaseLabel(base), x + radius + 5, y)
          }
        }
        ctx.restore()
      },
      [visibilityOf, worldToScreen],
    )

    const drawAgentBadge = useCallback(
      (ctx: CanvasRenderingContext2D, x: number, y: number, agents: IntelAgent[], nodeScale: number) => {
        const count = agents.length
        const anyOnline = agents.some((a) => a.online)
        const label = count > 99 ? '99+' : String(count)
        const radius = (label.length > 2 ? 11 : label.length > 1 ? 9 : 7) * Math.max(nodeScale, 0.6)
        const bx = x + NODE_RADIUS * nodeScale + radius * 0.9
        const by = y - NODE_RADIUS * nodeScale - radius * 0.9

        ctx.save()
        ctx.fillStyle = anyOnline ? 'rgba(0, 212, 255, 0.95)' : 'rgba(107, 143, 163, 0.9)'
        ctx.strokeStyle = 'rgba(5, 8, 16, 0.9)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(bx, by, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#050810'
        ctx.font = `bold ${Math.max(9, Math.round(radius * 1.1))}px "JetBrains Mono", monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, bx, by)
        ctx.restore()
      },
      [],
    )

    const render = useCallback(
      (ctx?: CanvasRenderingContext2D | null) => {
        const canvas = canvasRef.current
        if (!canvas) return
        if (!ctx) ctx = canvas.getContext('2d')
        if (!ctx) return
        const s = stateRef.current
        const allSystems = systemsProp.current
        if (allSystems.length === 0) return

        ctx.fillStyle = '#050810'
        ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)

        drawStarfield(ctx)
        drawGrid(ctx)
        if (layersRef.current.territory) {
          drawTerritory(ctx, allSystems, worldToScreen, s.zoom, gatesRef.current,
            system => visibilityOf(system.id) !== 'unknown')
        }

        // Connections — dimmed when either endpoint is unknown under fog
        const byId = systemsByIdRef.current
        const trailFocus = trailFocusRef.current
        const drawnConnections = new Set<string>()
        ctx.lineWidth = 1.5
        for (const system of allSystems) {
          const pos1 = worldToScreen(system.x, system.y)
          const vis1 = visibilityOf(system.id)
          for (const connId of system.connections) {
            const connKey = system.id < connId ? `${system.id}-${connId}` : `${connId}-${system.id}`
            if (drawnConnections.has(connKey)) continue
            drawnConnections.add(connKey)
            const connSystem = byId.get(connId)
            if (!connSystem) continue
            const pos2 = worldToScreen(connSystem.x, connSystem.y)
            const vis2 = visibilityOf(connId)
            const offTrail =
              layersRef.current.trailFocus &&
              !isConnectionTrailFocused(trailFocus.connections, system.id, connId)
            ctx.strokeStyle =
              offTrail || vis1 === 'unknown' || vis2 === 'unknown' ? UNKNOWN_LINE_COLOR : LINE_COLOR
            ctx.beginPath()
            ctx.moveTo(pos1.x, pos1.y)
            ctx.lineTo(pos2.x, pos2.y)
            ctx.stroke()
          }
        }

        drawGateLanes(ctx, gatesRef.current, (id) => {
          const system = byId.get(id)
          return system && worldToScreen(system.x, system.y)
        })

        // Known wormholes: dashed entry -> exit links. They are one-way, so a
        // chevron at the midpoint points at the exit.
        if (layersRef.current.wormholes) {
          const now = Date.now()
          ctx.save()
          ctx.strokeStyle = WORMHOLE_COLOR
          ctx.lineWidth = 1.5
          for (const wormhole of wormholesRef.current) {
            if (!isWormholeActive(wormhole, now)) continue
            const entry = byId.get(wormhole.entry_system)
            const exit = byId.get(wormhole.exit_system)
            if (!entry || !exit) continue
            const from = worldToScreen(entry.x, entry.y)
            const to = worldToScreen(exit.x, exit.y)
            ctx.setLineDash([6, 4])
            ctx.beginPath()
            ctx.moveTo(from.x, from.y)
            ctx.lineTo(to.x, to.y)
            ctx.stroke()
            const angle = Math.atan2(to.y - from.y, to.x - from.x)
            const midX = (from.x + to.x) / 2
            const midY = (from.y + to.y) / 2
            ctx.setLineDash([])
            ctx.beginPath()
            ctx.moveTo(midX - 7 * Math.cos(angle - 0.5), midY - 7 * Math.sin(angle - 0.5))
            ctx.lineTo(midX, midY)
            ctx.lineTo(midX - 7 * Math.cos(angle + 0.5), midY - 7 * Math.sin(angle + 0.5))
            ctx.stroke()
          }
          ctx.restore()
        }

        drawTrails(ctx)

        // Scale nodes down when zoomed far out
        const ZOOM_THRESHOLD = 0.06
        const nodeScale = s.zoom < ZOOM_THRESHOLD ? s.zoom / ZOOM_THRESHOLD : 1
        const nr = NODE_RADIUS * nodeScale

        // Battle heat: a glow under each system with recent battles, wider for
        // more of them. Pirate fights glow orange, every other kind red.
        if (layersRef.current.battles) {
          for (const heat of battleHeatRef.current.values()) {
            const system = byId.get(heat.system_id)
            if (!system) continue
            const pos = worldToScreen(system.x, system.y)
            const { pirate, other } = battleHeatCounts(heat)
            for (const [count, color] of [[pirate, PIRATE_HEAT_COLOR], [other, BATTLE_HEAT_COLOR]] as const) {
              if (!count) continue
              const radius = nr * (3 + 2 * Math.log2(1 + count))
              const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radius)
              glow.addColorStop(0, color + '99')
              glow.addColorStop(1, color + '00')
              ctx.fillStyle = glow
              ctx.beginPath()
              ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }

        // Minefields use the same colors as the hover tooltip.
        if (layersRef.current.mines) {
          ctx.save()
          ctx.lineWidth = 1.5
          ctx.setLineDash([3, 3])
          for (const [systemId, field] of minefieldsRef.current) {
            const system = byId.get(systemId)
            if (!system) continue
            const pos = worldToScreen(system.x, system.y)
            for (const { color, radius, start, end } of field) {
              ctx.strokeStyle = color
              ctx.beginPath()
              ctx.arc(pos.x, pos.y, nr * radius, start, end)
              ctx.stroke()
            }
          }
          ctx.restore()
        }

        for (const system of allSystems) {
          const pos = worldToScreen(system.x, system.y)
          const vis = visibilityOf(system.id)
          const isHovered = s.hoveredSystem?.id === system.id
          const isSelected = selectedRef.current === system.id
          const isHomeSystem = system.is_home === true
          const stationsHere = layersRef.current.stations
            ? stationsRef.current.get(system.id) || []
            : []
          const hasStation = stationsHere.length > 0
          const agentsHere = layersRef.current.agents
            ? agentsBySystemRef.current.get(system.id)
            : undefined
          const offTrail = shouldDimSystemForTrailFocus(
            layersRef.current.trailFocus,
            trailFocus.systems,
            system.id,
            isHovered,
            isSelected,
          )

          // Unknown and off-trail systems share the same low-profile treatment.
          if ((vis === 'unknown' && !isHovered && !isSelected) || offTrail) {
            ctx.globalAlpha = UNKNOWN_ALPHA
            ctx.fillStyle = UNKNOWN_COLOR
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nr * 0.8, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalAlpha = 1
            continue
          }

          const systemColor = vis === 'unknown' ? UNKNOWN_COLOR : system.empire_color || DEFAULT_COLOR
          const claimed = layersRef.current.territory && vis !== 'unknown' && system.claims?.length
          const color = claimed && systemColor === DEFAULT_COLOR ? '#b8d3e1' : systemColor
          const outerRing = layersRef.current.mines && minefieldsRef.current.get(system.id)?.at(-1)
          const mineRadius = outerRing ? nr * outerRing.radius : 0

          // Selection ring + glow
          if (isSelected) {
            const glow = ctx.createRadialGradient(pos.x, pos.y, nr, pos.x, pos.y, nr * 5)
            glow.addColorStop(0, 'rgba(0, 212, 255, 0.3)')
            glow.addColorStop(1, 'rgba(0, 212, 255, 0)')
            ctx.fillStyle = glow
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nr * 5, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = SELECTED_COLOR
            ctx.lineWidth = 2.5
            ctx.beginPath()
            const radius = mineRadius ? mineRadius + 4 : nr * 2.4 + 4 * nodeScale
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2)
            ctx.stroke()
          }

          // Hover glow
          if (isHovered) {
            const gradient = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, nr * 4)
            gradient.addColorStop(0, color + 'bb')
            gradient.addColorStop(0.5, color + '40')
            gradient.addColorStop(1, color + '00')
            ctx.fillStyle = gradient
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nr * 4, 0, Math.PI * 2)
            ctx.fill()
          }

          // Separate the node and its name from the stripes of overlapping claims.
          if (claimed) {
            ctx.fillStyle = '#050810'
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nr * (isHovered ? 1.5 : 1) + 1, 0, Math.PI * 2)
            ctx.fill()
          }
          if (vis === 'intel') {
            // Faction intel only — dashed outline, muted fill, never visited
            ctx.fillStyle = color + '55'
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, hasStation ? nr : nr * 0.8, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = INTEL_OUTLINE_COLOR
            ctx.lineWidth = 1.2
            ctx.setLineDash([3, 3])
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nr * 1.5, 0, Math.PI * 2)
            ctx.stroke()
            ctx.setLineDash([])
          } else {
            // Explored (or fog disabled): base node like the public map
            const hoverScale = isHovered ? 1.5 : 1.0
            const nodeRadius = isHomeSystem ? nr * 1.6 : hasStation ? nr : nr * 0.9

            if (system.is_stronghold) {
              const pulsePhase = (s.animationTime * 0.0015 + system.x * 0.002) % (Math.PI * 2)
              const pulseAlpha = 0.2 + Math.sin(pulsePhase) * 0.1
              const gradient = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, nr * 4)
              gradient.addColorStop(0, `rgba(255, 68, 68, ${pulseAlpha})`)
              gradient.addColorStop(1, 'rgba(255, 68, 68, 0)')
              ctx.fillStyle = gradient
              ctx.beginPath()
              ctx.arc(pos.x, pos.y, nr * 4, 0, Math.PI * 2)
              ctx.fill()
            }

            ctx.fillStyle = system.is_stronghold && !system.empire ? '#f97316' : color
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nodeRadius * hoverScale, 0, Math.PI * 2)
            ctx.fill()

            if (isHomeSystem) {
              ctx.strokeStyle = color
              ctx.lineWidth = 2 * nodeScale
              ctx.beginPath()
              ctx.arc(pos.x, pos.y, nodeRadius * hoverScale + 4 * nodeScale, 0, Math.PI * 2)
              ctx.stroke()
            }

            ctx.fillStyle = hasStation ? '#ffffff' : color + 'cc'
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nodeRadius * 0.3 * hoverScale, 0, Math.PI * 2)
            ctx.fill()
          }

          // Match the main galaxy map: a station is a colored circular system
          // node with a single ring, not a separate secondary marker.
          if (hasStation && !isHomeSystem) {
            const hoverScale = isHovered ? 1.5 : 1.0
            const nodeRadius = nr * hoverScale
            const ring = getStationRingStyle(stationsHere, systemColor)
            ctx.save()
            ctx.globalAlpha = 0.67
            ctx.strokeStyle = ring.color
            ctx.lineWidth = 1.5 * nodeScale
            if (ring.dashed) ctx.setLineDash([3, 2])
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, nodeRadius + 3 * nodeScale, 0, Math.PI * 2)
            ctx.stroke()
            ctx.restore()
          }

          const law = vis !== 'unknown' && lawMatchesRef.current.get(system.id)
          if (law) drawLawMarker(ctx, pos.x, pos.y, nr, law)

          // Agent count badge
          if (agentsHere && agentsHere.length > 0) {
            drawAgentBadge(ctx, pos.x, pos.y, agentsHere, nodeScale)
          }

          // Prize recovery: yellow diamond below-left of the node, plus a dashed
          // guide to the next system while a jump leg is in flight.
          const prizesHere = layersRef.current.agents ? prizesBySystemRef.current.get(system.id) : undefined
          if (prizesHere && prizesHere.length > 0) {
            ctx.save()
            ctx.strokeStyle = PRIZE_COLOR
            ctx.lineWidth = 1.5
            ctx.setLineDash([4, 6])
            for (const prize of prizesHere) {
              const toSys = prize.transit_to_system_id ? systemsByIdRef.current.get(prize.transit_to_system_id) : undefined
              if (!toSys || toSys.id === system.id) continue
              const to = worldToScreen(toSys.x, toSys.y)
              ctx.beginPath()
              ctx.moveTo(pos.x, pos.y)
              ctx.lineTo(to.x, to.y)
              ctx.stroke()
            }
            ctx.setLineDash([])
            const d = 5 * Math.max(nodeScale, 0.6)
            const px = pos.x - nr - d
            const py = pos.y + nr + d
            ctx.fillStyle = PRIZE_COLOR
            ctx.beginPath()
            ctx.moveTo(px, py - d)
            ctx.lineTo(px + d, py)
            ctx.lineTo(px, py + d)
            ctx.lineTo(px - d, py)
            ctx.closePath()
            ctx.fill()
            ctx.restore()
          }

          // Hover uses the richer DOM tooltip, so it never duplicates the canvas
          // name. The names layer controls every persistent canvas label.
          const showLabel = shouldShowSystemLabel(
            layersRef.current.names,
            isHovered,
            isSelected,
            agentsHere?.length || 0,
            s.zoom,
          )
          if (showLabel) {
            ctx.font = '13px "Space Grotesk", sans-serif'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'top'
            ctx.fillStyle =
              vis === 'intel' ? 'rgba(168, 197, 214, 0.55)' : 'rgba(168, 197, 214, 0.9)'
            const labelOffset = mineRadius ? mineRadius + (isSelected ? 8 : 4) : nr + 8
            if (claimed) {
              ctx.strokeStyle = '#050810'
              ctx.lineWidth = 3
              ctx.strokeText(system.name, pos.x, pos.y + labelOffset)
            }
            ctx.fillText(system.name, pos.x, pos.y + labelOffset)
          }
        }

        drawMobileBases(ctx, nodeScale)
        drawTransits(ctx)
      },
      [
        drawStarfield,
        drawGrid,
        drawTerritory,
        drawTrails,
        drawMobileBases,
        drawTransits,
        drawAgentBadge,
        visibilityOf,
        worldToScreen,
      ],
    )

    // ── Tooltip ────────────────────────────────────────────────────────

    const updateTooltip = useCallback(
      (system: IntelMapSystem | null, mx: number, my: number) => {
        const tooltip = tooltipRef.current
        if (!tooltip) return
        if (!system) {
          tooltip.className = styles.tooltip
          return
        }
        const vis = visibilityOf(system.id)
        const agentsHere = agentsBySystemRef.current.get(system.id)

        // Avoid replacing text and forcing a new layout on every pixel of movement.
        if (tooltipNameRef.current) {
          if (tooltipNameRef.current.textContent !== system.name) tooltipNameRef.current.textContent = system.name
          tooltipNameRef.current.style.color =
            vis === 'unknown' ? '#6b8fa3' : system.empire_color || '#e8f4f8'
        }
        if (tooltipEmpireRef.current) {
          if (system.empire && vis !== 'unknown') {
            const empire = EMPIRE_NAMES[system.empire] || system.empire
            if (tooltipEmpireRef.current.textContent !== empire) tooltipEmpireRef.current.textContent = empire
            tooltipEmpireRef.current.style.display = 'block'
          } else {
            tooltipEmpireRef.current.style.display = 'none'
          }
        }
        const tooltipTags = tooltipTagsRef.current
        if (tooltipTags) {
          const tags: string[] = []
          if (vis === 'explored' && layersRef.current.fog) tags.push('Explored')
          if (vis === 'intel') tags.push('Faction intel')
          if (vis === 'unknown') tags.push('No intel')
          const claims = vis === 'unknown' ? '' : claimSummary(system.claims)
          if (claims) tags.push(claims)
          const law = vis !== 'unknown' && lawMatchesRef.current.get(system.id)
          if (law) tags.push(law.tooltip ?? law.text)
          if (layersRef.current.territory && vis !== 'unknown' && system.police_level !== undefined) {
            tags.push(empirePoliceLabel(system.police_level))
          }
          if (system.frontier_tier) tags.push(`Frontier tier ${system.frontier_tier}`)
          if (agentsHere && agentsHere.length > 0) {
            tags.push(`${agentsHere.length} agent${agentsHere.length === 1 ? '' : 's'}`)
          }
          const heat = layersRef.current.battles && battleHeatRef.current.get(system.id)
          if (heat) {
            const { pirate, other } = battleHeatCounts(heat)
            if (other) tags.push(`${other} battle${other === 1 ? '' : 's'} (7d)`)
            if (pirate) tags.push(`${pirate} pirate fight${pirate === 1 ? '' : 's'} (7d)`)
          }
          const text = tags.join(' · ')
          if (tooltipTags.textContent !== text) tooltipTags.textContent = text
          tooltipTags.style.display = tags.length ? 'block' : 'none'
        }
        showMapTooltip(tooltip, mx, my, styles.tooltipVisible)
      },
      [visibilityOf],
    )

    const updateMobileBaseTooltip = useCallback((base: PublicMobileBase, mx: number, my: number) => {
      const tooltip = tooltipRef.current
      if (!tooltip) return
      const systemName = (id: string) => systemsByIdRef.current.get(id)?.name || id
      if (tooltipNameRef.current) {
        tooltipNameRef.current.textContent = mobileBaseLabel(base)
        tooltipNameRef.current.style.color = markerColor(base, systemsByIdRef.current)
      }
      if (tooltipEmpireRef.current) {
        const empire = base.empire ? EMPIRE_NAMES[base.empire] || base.empire : ''
        tooltipEmpireRef.current.textContent =
          base.kind === 'capital' ? `${empire} mobile capital`.trim() : 'Faction mobile base'
        tooltipEmpireRef.current.style.display = 'block'
      }
      if (tooltipTagsRef.current) {
        const status = mobileBaseStatus(base, systemName, tickClockRef.current.now())
        tooltipTagsRef.current.textContent = base.system_id
          ? `${status} · ${systemName(base.system_id)}`
          : status
        tooltipTagsRef.current.style.display = 'block'
      }
      showMapTooltip(tooltip, mx, my, styles.tooltipVisible)
    }, [])

    // Fog, chart updates and keyboard toggles can change a stationary tooltip.
    useLayoutEffect(() => {
      const { hoveredSystem, hoveredMobileBase } = stateRef.current
      const { x, y } = tooltipPoint.current
      if (hoveredSystem) updateTooltip(systemsById.get(hoveredSystem.id) ?? null, x, y)
      else if (tooltipRef.current && hoveredMobileBase) showMapTooltip(tooltipRef.current, x, y, styles.tooltipVisible)
    }, [tooltipRings, lawMatches, systemsById, layers, exploredSystems, intelSystems, updateTooltip])

    // ── View controls ──────────────────────────────────────────────────

    const zoomIn = useCallback(() => {
      const s = stateRef.current
      s.targetZoom = Math.min(MAX_ZOOM, s.targetZoom * 1.5)
    }, [])

    const zoomOut = useCallback(() => {
      const s = stateRef.current
      s.targetZoom = Math.max(effectiveMinZoom(), s.targetZoom / 1.5)
    }, [effectiveMinZoom])

    const resetView = useCallback(() => {
      const s = stateRef.current
      s.targetViewX = 0
      s.targetViewY = 0
      s.targetZoom = DEFAULT_ZOOM
    }, [])

    // ── Main effect: canvas lifecycle ──────────────────────────────────

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const s = stateRef.current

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

      generateStars()
      resizeCanvas()

      // Animation loop — always running for twinkle/transit animation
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
          Math.abs(zoomDiff) <= 0.0001 && Math.abs(viewXDiff) <= 0.1 && Math.abs(viewYDiff) <= 0.1

        render(ctx)

        if (viewSettled && !s.viewWasSettled) {
          s.zoom = s.targetZoom
          s.viewX = s.targetViewX
          s.viewY = s.targetViewY
        }
        s.viewWasSettled = viewSettled

        animFrameId = requestAnimationFrame(animationLoop)
      }
      animFrameId = requestAnimationFrame(animationLoop)

      // A mobile base selects the system it holds in, or is jumping to.
      function selectAt(x: number, y: number) {
        const base = mobileBaseMarkerAt(s.mobileBaseMarkers, x, y, MOBILE_BASE_HIT_RADIUS)?.base
        const id = base ? base.system_id || base.to_system : findSystemAt(x, y)?.id
        if (id) onSystemSelectRef.current(id)
      }

      // ── Mouse events ─────────────────────────────────────────────
      function onMouseDown(e: MouseEvent) {
        s.isDragging = true
        s.dragStart = { x: e.clientX, y: e.clientY }
        s.viewStart = { x: s.viewX, y: s.viewY }
      }

      function onMouseMove(e: MouseEvent) {
        if (s.isDragging) {
          const dx = e.clientX - s.dragStart.x
          const dy = e.clientY - s.dragStart.y
          s.viewX = s.viewStart.x + dx / s.zoom
          s.viewY = s.viewStart.y + dy / s.zoom
          s.targetViewX = s.viewX
          s.targetViewY = s.viewY
        } else {
          const pos = canvasCoords(e.clientX, e.clientY)
          const base = mobileBaseMarkerAt(s.mobileBaseMarkers, pos.x, pos.y, MOBILE_BASE_HIT_RADIUS)?.base ?? null
          const system = base ? null : findSystemAt(pos.x, pos.y)
          tooltipPoint.current = pos
          if (s.hoveredSystem?.id !== system?.id) setTooltipSystem(system?.id)
          s.hoveredMobileBase = base
          s.hoveredSystem = system
          if (base) updateMobileBaseTooltip(base, pos.x, pos.y)
          else updateTooltip(system, pos.x, pos.y)
          canvas!.style.cursor = base || system ? 'pointer' : 'grab'
        }
      }

      function onMouseUp(e: MouseEvent) {
        const dx = e.clientX - s.dragStart.x
        const dy = e.clientY - s.dragStart.y
        const wasDrag = Math.abs(dx) > 5 || Math.abs(dy) > 5
        if (!wasDrag) {
          const pos = canvasCoords(e.clientX, e.clientY)
          selectAt(pos.x, pos.y)
        }
        s.isDragging = false
      }

      function onMouseLeave() {
        s.isDragging = false
        setTooltipSystem(undefined)
        s.hoveredSystem = null
        s.hoveredMobileBase = null
        if (tooltipRef.current) tooltipRef.current.className = styles.tooltip
      }

      function onWheel(e: WheelEvent) {
        e.preventDefault()
        const clampedDelta = Math.max(-100, Math.min(100, e.deltaY))
        const zoomFactor = Math.exp(-clampedDelta * ZOOM_SENSITIVITY)
        s.targetZoom = Math.max(effectiveMinZoom(), Math.min(MAX_ZOOM, s.targetZoom * zoomFactor))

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

      // ── Touch events ─────────────────────────────────────────────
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
          s.dragStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          s.initialTouchPos = { x: e.touches[0].clientX, y: e.touches[0].clientY }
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
          const newZoom = Math.max(effectiveMinZoom(), Math.min(MAX_ZOOM, s.zoom * scale))
          s.zoom = newZoom
          s.targetZoom = newZoom
          const newWorldX = (newCenter.x - cx) / s.zoom - s.viewX
          const newWorldY = (newCenter.y - cy) / s.zoom - s.viewY
          s.viewX += newWorldX - worldX
          s.viewY += newWorldY - worldY
          if (s.lastPinchCenter) {
            s.viewX += (newCenter.x - s.lastPinchCenter.x) / s.zoom
            s.viewY += (newCenter.y - s.lastPinchCenter.y) / s.zoom
          }
          s.targetViewX = s.viewX
          s.targetViewY = s.viewY
          s.lastTouchDistance = newDistance
          s.lastPinchCenter = newCenter
        }
      }

      function onTouchEnd(e: TouchEvent) {
        e.preventDefault()
        const wasTap = Date.now() - s.touchStartTime < 300
        if (wasTap && e.changedTouches.length === 1 && s.initialTouchPos) {
          const touch = e.changedTouches[0]
          const dx = touch.clientX - s.initialTouchPos.x
          const dy = touch.clientY - s.initialTouchPos.y
          if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) {
            const tpos = canvasCoords(touch.clientX, touch.clientY)
            selectAt(tpos.x, tpos.y)
          }
        }
        if (e.touches.length === 0) {
          s.isDragging = false
          s.lastTouchDistance = null
          s.lastPinchCenter = null
          s.initialTouchPos = null
        } else if (e.touches.length === 1) {
          s.isDragging = true
          s.dragStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          s.viewStart = { x: s.viewX, y: s.viewY }
          s.lastTouchDistance = null
          s.lastPinchCenter = null
        }
      }

      canvas.addEventListener('mousedown', onMouseDown)
      canvas.addEventListener('mousemove', onMouseMove)
      canvas.addEventListener('mouseup', onMouseUp)
      canvas.addEventListener('mouseleave', onMouseLeave)
      canvas.addEventListener('wheel', onWheel, { passive: false })
      canvas.addEventListener('touchstart', onTouchStart, { passive: false })
      canvas.addEventListener('touchmove', onTouchMove, { passive: false })
      canvas.addEventListener('touchend', onTouchEnd, { passive: false })

      if (containerRef.current) {
        resizeObserver = new ResizeObserver(() => resizeCanvas())
        resizeObserver.observe(containerRef.current)
      }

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
    }, [render, generateStars, canvasCoords, findSystemAt, updateTooltip, updateMobileBaseTooltip])

    // ── JSX ────────────────────────────────────────────────────────────

    return (
      <div ref={containerRef} className={styles.mapContainer}>
        <canvas ref={canvasRef} className={styles.canvas} />

        <div ref={tooltipRef} className={styles.tooltip}>
          <div ref={tooltipNameRef} className={styles.tooltipName} />
          <div ref={tooltipEmpireRef} className={styles.tooltipEmpire} />
          <div ref={tooltipTagsRef} className={styles.tooltipTags} />
          {tooltipRings && <MinefieldSummary rings={tooltipRings} tickNow={tickClock.now()} />}
        </div>

        <div className={styles.zoomControls}>
          <button className={styles.zoomBtn} onClick={resetView} aria-label="Reset view" title="Reset view">
            &#8962;
          </button>
          <button className={styles.zoomBtn} onClick={zoomIn} aria-label="Zoom in">
            +
          </button>
          <button className={styles.zoomBtn} onClick={zoomOut} aria-label="Zoom out">
            {'−'}
          </button>
        </div>
      </div>
    )
  },
)
