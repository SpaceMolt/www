import type { Poi } from '@/components/play/panels/systemMapBodies'
import { resolveAppearance, type ShipAppearance, type ShipEmpire } from './appearance'

// Exact public base IDs verified against gameserver/data/galaxy's empire home
// systems and pirate_stations.yaml. Ownership faction IDs do not imply an empire.
const stationEmpires = new Map<string, ShipEmpire>([
  ['confederacy_central_command', 'solarian'],
  ['central_nexus', 'voidborn'],
  ['crimson_war_citadel', 'crimson'],
  ['grand_exchange_station', 'nebula'],
  ['frontier_station', 'outerrim'],
  ['sable_port_station', 'pirate'],
])

// The replay can still identify these capitals while the public map is unavailable.
const capitals = new Map<string, ShipEmpire>([
  ['sol_central', 'solarian'], ['the_core', 'voidborn'], ['war_citadel', 'crimson'],
  ['grand_exchange', 'nebula'], ['mobile_capital', 'outerrim'],
])

export function resolveStationAppearance(baseId: string, poi?: Poi, catalog?: ShipAppearance): ShipAppearance {
  if (catalog?.mobileHull) return catalog
  // Rebuilds can put a new base at the same location as a historical battle.
  if (poi?.base_id && poi.base_id !== baseId) poi = undefined
  const gate = !!poi?.gate_to_system
  const empire = stationEmpires.get(baseId) ?? (poi?.stronghold ? 'pirate' : capitals.get(poi?.id ?? '') ?? poi?.station_empire)
  const appearance = resolveAppearance('station', gate ? 'neutral' : empire, 5, '', 0, 'station')
  if (gate) {
    appearance.gateOnline = !!poi?.gate_online
    appearance.accent = 0x51e7ff
  } else if (poi?.station_faction_color && /^#[0-9a-f]{6}$/i.test(poi.station_faction_color)) {
    appearance.accent = parseInt(poi.station_faction_color.slice(1), 16)
  }
  return appearance
}
