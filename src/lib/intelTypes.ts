// Types for the strategic intelligence map (/intel).
//
// Mirrors the gameserver's aggregate intel endpoints:
//   GET /api/intel-map                — fleet-wide snapshot (agents, fog of war, faction intel)
//   GET /api/intel-map/system/{id}    — per-system detail (POIs, contacts, stations, intel entries)
//   GET /api/intel-map/movements      — recent jump history for trail rendering
// plus the public GET /api/map galaxy topology.

import type { MapGate } from './gateLanes'
import type { FactionClaim } from './factionClaims'
import type { PublicMobileBase } from './mobileBases'

// ── Public galaxy topology (GET /api/map) ──────────────────────────────

export interface IntelMapSystem {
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
  /** Non-cloaked players in the system right now — the public map counts these too. */
  online?: number
  /** Set on frontier systems only, private or made public by a gate. */
  frontier_tier?: number
  connections: string[]
}

export interface PublicMapResponse {
  systems: IntelMapSystem[]
  gates?: MapGate[]
}

// ── Stations (GET /api/stations) ───────────────────────────────────────
//
// Public and unauthenticated, and it carries every base in the galaxy: empire
// stations, pirate dens, player stations, and faction outposts. Presentation
// policy decides which of those deserve a galaxy-scale marker.

export interface PublicStation {
  id: string
  type: 'station' | 'outpost'
  name: string
  description?: string
  empire?: string
  empire_name?: string
  faction_id?: string
  faction_name?: string
  faction_tag?: string
  faction_color?: string
  system_id: string
  system_name?: string
  services?: string[]
  condition?: string
  condition_text?: string
  satisfaction_pct?: number
  facility_count?: number
  defense_level?: number
  /** A mobile base; its live position comes from `mobile_bases` on /api/intel-map. */
  mobile?: true
}

export interface PublicStationsResponse {
  stations: PublicStation[]
}

// ── Fleet snapshot (GET /api/intel-map) ────────────────────────────────

/** One leg of a pathfinder drift: the ship is at the origin at start_tick and flies `speed` units per tick along `bearing` (0 = +X, 90 = +Y). */
export interface PathfinderLeg {
  origin_x: number
  origin_y: number
  bearing: number
  speed: number
}

export interface IntelInTransit {
  /**
   * "jump" = system-to-system (from/to are system ids); "pathfinder" = an
   * off-lane drift (from is the launch system, to is the system it will land
   * at, or empty when nothing lies on the heading); "travel" = POI move
   * (from/to are POI ids)
   */
  type: 'jump' | 'pathfinder' | 'travel'
  from: string
  to: string
  /** Both ends of the flight — together they place the agent along it. arrival_tick is 0 for a drift that never lands on its own. */
  start_tick: number
  arrival_tick: number
  /** The current leg of a pathfinder drift. */
  pathfinder?: PathfinderLeg
  /** Every leg origin so far, oldest first, ending at the current leg's origin: the route flown. */
  waypoints?: { x: number; y: number }[]
}

export interface IntelAgent {
  id: string
  username: string
  hidden: boolean
  empire: string
  faction_id?: string
  faction_tag?: string
  faction_name?: string
  system: string
  poi?: string
  docked_at?: string
  online: boolean
  cloaked: boolean
  in_transit?: IntelInTransit
  ship_class: string
  ship_name: string
  fuel: number
  max_fuel: number
  last_active_at: string
  /** Prizes this agent claimed and is flying home, in the get_status shape. */
  prize_recoveries?: PrizeRecovery[]
}

/** A claimed prize hull flying to its destination base (gameserver apiresponses.PrizeRecoveryInfo). */
export interface PrizeRecovery {
  prize_id: string
  actor_id: string
  ship_id: string
  ship_class: string
  ship_name?: string
  status: 'available' | 'claimed' | 'in_transit' | 'delivered' | 'destroyed' | 'expired' | 'recaptured'
  /** Why an in_transit prize is stalled; absent while it moves. */
  wait_reason?: 'no_route' | 'no_fuel' | 'destination_missing' | 'incapacitated' | 'manual_stop'
  destination_base_id: string
  /** While a leg is in flight, the system the leg started from. Can be absent mid-leg; use transit_from_system_id then. */
  system_id?: string
  poi_id?: string
  transit_kind?: 'jump' | 'travel'
  transit_from_system_id?: string
  transit_from_poi_id?: string
  transit_to_system_id?: string
  transit_to_poi_id?: string
  /** Absolute tick the current leg completes on. */
  transit_arrival_tick?: number
  prize_crew_fit: number
  crew_disposition: 'aboard' | 'faction_reserve'
  return_crew_faction_id?: string
  hull: number
  max_hull: number
  fuel: number
  max_fuel: number
}

export interface KnownWormhole {
  id: string
  entry_system: string
  entry_poi: string
  exit_system: string
  exit_poi: string
  /** RFC3339; absent when the wormhole never expires. */
  expires_at?: string
}

export interface FactionIntelSource {
  faction_id: string
  tag: string
  name: string
  color?: string
  intel_level: number
  system_count: number
  via_ally_of?: string
}

export interface FactionIntelSystemSummary {
  sources: string[]
  latest_tick: number
  poi_count: number
  has_resources: boolean
  /** Total mines placed by your factions. Absent when none. */
  own_mines?: number
  /** Breakdown of own_mines by faction ID. Older snapshots omit this. */
  mines_by_faction?: Record<string, number>
  /** Every other mine here, ally mines included. Absent when none. */
  hostile_mines?: number
  /** Tick of the oldest ship reading behind hostile_mines. Absent when none. */
  hostile_mines_tick?: number
}

/** One row per owner in a multi-faction view, plus any hostile mines. */
export type Minefield = {
  count: number
  kind: 'own' | 'hostile'
  faction?: FactionIntelSource
  /** Hostile rows: tick of the oldest reading behind the count. */
  tick?: number
}[]

export interface FactionIntel {
  sources: FactionIntelSource[]
  systems: Record<string, FactionIntelSystemSummary>
}

export interface IntelMapResponse {
  generated_at: string
  current_tick: number
  agents: IntelAgent[]
  explored_systems: string[]
  revealed_pois: string[]
  known_wormholes: KnownWormhole[]
  faction_intel: FactionIntel
  /** Public list of faction mobile bases and the Frontier mobile capital; absent on older servers. */
  mobile_bases?: PublicMobileBase[]
  /** Frontier systems the fleet has charted; /api/map leaves them out. */
  frontier_systems?: IntelMapSystem[]
  /** Gates whose two ends are public or charted by the fleet, private frontier included. */
  gates?: MapGate[]
}

// ── System detail (GET /api/intel-map/system/{id}) ─────────────────────

export interface IntelSystemInfo {
  id: string
  name: string
  empire?: string
  description?: string
  police_level?: number
  claims?: FactionClaim[]
  security_status?: string
  is_stronghold?: boolean
  frontier_tier?: number
  connections: string[]
}

/**
 * How fresh a deposit reading is — not who fetched it. 'live' = it describes the
 * deposit as it is right now, whether an agent is standing on it or an L2 intel
 * pool rebuilt it from canonical state. 'faction_intel' = a stored snapshot that
 * may be stale; check resource_age_ticks before trusting the quantity.
 */
export type IntelResourceSource = 'live' | 'faction_intel'

export interface IntelSystemPoi {
  id: string
  name: string
  type: string
  class?: string
  base_id?: string
  description?: string
  /** true = revealed hidden POI (deep core deposit, wormhole mouth, or other hidden site) */
  hidden?: boolean
  x?: number
  y?: number
  online?: number

  station_name?: string
  station_empire?: string
  /** A faction station sits outside empire space, so empire is empty and these carry the owner. */
  station_faction_id?: string
  station_faction_name?: string
  station_faction_tag?: string
  station_faction_color?: string
  station_condition?: string
  station_services?: string[]

  /** Non-cloaked players standing here, exactly as the public map lists them. */
  players?: IntelPoiPlayer[]

  /** Same shape the faction pool reports, whoever took the reading. */
  resources?: IntelEntryResource[]
  resource_source?: IntelResourceSource
  resource_as_of_tick?: number
  /** 0 (or absent) when the reading is live */
  resource_age_ticks?: number
}

export interface IntelPoiPlayer {
  username: string
  clan_tag?: string
  primary_color?: string
  secondary_color?: string
  status?: string
}

export interface NearbyContact {
  player_id: string
  username: string
  status?: string
  clan_tag?: string
  ship_class?: string
  ship_name?: string
  faction_tag?: string
  in_combat?: boolean
  offline?: boolean
}

export interface NearbyByPoi {
  nearby: NearbyContact[]
  pirates: NearbyContact[]
  empire_npcs: NearbyContact[]
  creatures: NearbyContact[]
  count: number
  offline_collapsed: number
  pirate_count: number
  empire_npc_count: number
  creature_count: number
  poi_id: string
  /** Faint cloaked contact hint; may be absent */
  unknown_signature?: boolean
}

export interface StationFacility {
  id: string
  name: string
  description?: string
  category?: string
  level?: number
  service_type?: string
}

export interface StationMarketRow {
  item_id: string
  item_name: string
  category?: string
  base_value?: number
  best_bid: number
  best_ask: number
  bid_quantity: number
  ask_quantity: number
  spread?: number
  spread_pct?: number
}

export interface IntelStation {
  base_id: string
  name: string
  type: 'station' | 'outpost'
  faction_id?: string
  faction_name?: string
  faction_tag?: string
  faction_color?: string
  condition?: string
  condition_text?: string
  satisfaction_pct?: number
  services?: string[]
  facilities?: StationFacility[]
  market?: StationMarketRow[]
}

export interface IntelEntryConnection {
  system_id: string
  name: string
  distance?: number
}

export interface IntelEntryResource {
  resource_id: string
  richness?: number | string
  remaining?: number
  remaining_display?: string
  max_remaining?: number
  depletion_percent?: number
}

export interface IntelEntryPoi {
  id: string
  type?: string
  name?: string
  class?: string
  position?: Record<string, number>
  base_id?: string
  base_name?: string
  resources?: IntelEntryResource[]
  /** Mines at this POI as last read, by type. Absent when none were found or nobody read them. */
  mines?: IntelMineGroup[]
  /** Tick a member's ship read the mines. Absent for a hand-submitted, unverified reading. */
  mines_read_at_tick?: number
}

/** Mines of one type a faction member's ship read at a POI. */
export interface IntelMineGroup {
  /** Ammo item the mines were made from. */
  mine_type: string
  count: number
  /** How many of count your faction placed. Absent when none. */
  ours?: number
}

export interface FactionIntelEntryBody {
  system_id: string
  /** Readings shared without charts only identify systems and POIs by ID. */
  name?: string
  description?: string
  empire?: string
  police_level?: number
  connections?: IntelEntryConnection[]
  pois?: IntelEntryPoi[]
  submitted_by?: string
  submitter_name?: string
  submitted_at_tick?: number
  auto_synced?: boolean
}

export interface SystemIntelEntry {
  source_faction_id: string
  source_tag: string
  intel_level: number
  live: boolean
  via_ally_of?: string
  entry: FactionIntelEntryBody
}

export interface IntelSystemDetailResponse {
  system: IntelSystemInfo
  /**
   * false = the fleet knows nothing here beyond what the public map tells
   * anonymous visitors, and the response is that public baseline. The system is
   * still dimmed on the map — this says "no intel", not "no data".
   */
  has_intel: boolean
  pois: IntelSystemPoi[]
  agents_here: string[]
  nearby_by_poi: Record<string, NearbyByPoi>
  stations: IntelStation[]
  intel_entries: SystemIntelEntry[]
}

// ── Movements (GET /api/intel-map/movements) ───────────────────────────

export interface IntelMovement {
  player_id: string
  username: string
  from: string
  to: string
  first_visit: boolean
  at: string
}

export interface IntelMovementsResponse {
  movements: IntelMovement[]
  truncated: boolean
  window_minutes: number
  window_hours: number
}

/**
 * One system on GET /api/intel-map/battles: battles fought there in the last
 * `window_days` days, by kind. Zero counts are omitted.
 */
export interface IntelBattleHeat {
  system_id: string
  pvp?: number
  pirate?: number
  police?: number
  pve?: number
  leviathan?: number
}

export interface IntelBattleHeatResponse {
  /** Battles the user's own agents fought. */
  mine: IntelBattleHeat[]
  /** Every battle in the galaxy; can be up to ten minutes old. */
  all: IntelBattleHeat[]
  window_days: number
}

/** Which battles the heat layer shows. */
export type BattleHeatScope = 'mine' | 'all'

// ── Derived client-side shapes ──────────────────────────────────────────

/** One agent jump rendered as a trail polyline segment */
export interface TrailSegment {
  agentId: string
  color: string
  from: string
  to: string
  /** 0 = newest .. 1 = oldest within the trails window */
  age: number
  /** A pathfinder route this browser saw in flight: leg origins, before `to` */
  waypoints?: { x: number; y: number }[]
}

/** Agent currently mid-jump, rendered as an animated dot on the from→to line — or, for a pathfinder drift, along its leg */
export interface TransitMarker {
  agentId: string
  color: string
  from: string
  to: string
  startTick: number
  arrivalTick: number
  pathfinder?: PathfinderLeg
  waypoints?: { x: number; y: number }[]
}

export interface IntelLayerState {
  fog: boolean
  intel: boolean
  territory: boolean
  names: boolean
  stations: boolean
  trails: boolean
  trailFocus: boolean
  agents: boolean
  wormholes: boolean
  mobileBases: boolean
  battles: boolean
  mines: boolean
}
