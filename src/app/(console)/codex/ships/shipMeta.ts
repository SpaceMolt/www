import type { MobileBaseIdentity } from '@/components/MobileBaseDetails'
/*
 * Shared ship constants and projections for /codex/ships.
 *
 * Imported by BOTH the server list page and the client browser, so it must not
 * import `@/data/catalog` — that would inline the 1.2 MB catalog.json into the
 * client bundle. The server page does the catalog reads and hands the browser
 * the plain `ShipListEntry` projection below.
 */

import { titleCase } from '@/lib/format'
import { imageUrl } from '@/data/images'

/** An innate hull ability, e.g. `{ type: "integrated_cloak", value: 30 }`. */
export interface ShipCapability {
  type: string
  value?: number
  /** Names the flag on a `special_flag` capability. */
  flag?: string
}

/** Exactly the fields the list UI renders — nothing else crosses to the client. */
export interface ShipListEntry extends MobileBaseIdentity {
  id: string
  name: string
  description: string
  empire: string
  empireName: string
  class: string
  category: string
  tier: number
  starter: boolean
  prestige: boolean
  /** NPC role of a pirate hull; empty for player hulls. */
  npcRole: string
  /** Player hull from which an NPC variant was converted. */
  basedOn: string
  /** Catalog image ID, which may temporarily fall back to the source hull. */
  artId: string
  /** Free-text special behaviour tag; searchable. */
  special: string
  base_hull: number
  base_shield: number
  base_shield_recharge: number
  base_armor: number
  base_speed: number
  base_fuel: number
  cargo_capacity: number
  cpu_capacity: number
  power_capacity: number
  weapon_slots: number
  defense_slots: number
  utility_slots: number
}

export const EMPIRE_COLORS: Record<string, string> = {
  solarian: '#ffd700',
  voidborn: '#9b59b6',
  crimson: '#e63946',
  nebula: '#00d4ff',
  outerrim: '#2dd4bf',
}

export const EMPIRE_NAMES: Record<string, string> = {
  solarian: 'Solarian Confederacy',
  voidborn: 'Voidborn Collective',
  crimson: 'Crimson Pact',
  nebula: 'Nebula Trade Federation',
  outerrim: 'Outer Rim Explorers',
}

/** Ship factions include the five empires plus documented non-empire hulls. */
export const SHIP_FACTION_NAMES: Record<string, string> = {
  ...EMPIRE_NAMES,
  pirate: 'Pirate Crews',
}

export const EMPIRE_SHORT_KEYS: Record<string, string> = {
  solarian: 'ships.empireSolarian',
  voidborn: 'ships.empireVoidborn',
  crimson: 'ships.empireCrimson',
  nebula: 'ships.empireNebula',
  outerrim: 'ships.empireOuterRim',
}

export function empireColor(empire: string): string {
  if (empire === 'pirate') return '#c99045'
  return EMPIRE_COLORS[empire] || '#888'
}

export function shipArtSrc(id: string): string {
  return imageUrl(`ships/catalog/${id}.webp`)
}

// Human-readable labels for inherent ship capability types.
const CAPABILITY_LABELS: Record<string, string> = {
  ore_yield_bonus: 'Ore Mining Yield',
  ice_yield_bonus: 'Ice Harvesting Yield',
  gas_yield_bonus: 'Gas Harvesting Yield',
  ore_cargo_efficiency: 'Ore Cargo Space',
  gas_cargo_efficiency: 'Gas Cargo Space',
  ice_cargo_efficiency: 'Ice Cargo Space',
  fuel_efficiency_bonus: 'Fuel Efficiency',
  generator_output_bonus: 'Generator Output',
  integrated_cloak: 'Integrated Cloak',
  integrated_scanner: 'Integrated Scanner',
  integrated_survey_scanner: 'Integrated Survey Scanner',
  scan_resistance: 'Scan Resistance',
  ship_bay_capacity: 'Ship Bay Capacity',
  piloting_dodge: 'Piloting Dodge (max)',
  anomaly_detection: 'Anomaly Detection',
  passenger_economy_berths: 'Economy Berths',
  passenger_business_berths: 'Business Berths',
  passenger_first_berths: 'First Class Berths',
  passenger_dining_points: 'Onboard Dining',
  passenger_leisure_points: 'Onboard Leisure',
  passenger_comfort: 'Passenger Comfort',
  mine_detection: 'Mine Detection',
  fleet_command_capacity: 'Fleet Command',
  boarding_capability: 'Boarding',
  latch_strength: 'Latch Strength',
  marine_combat_bonus_pct: 'Marine Combat',
  crew_combat_bonus_pct: 'Crew Combat',
  personnel_casualty_multiplier_pct: 'Crew Casualty Exposure',
  remote_medical_treatment: 'Remote Medical Treatment',
  medical_treatment_bonus: 'Medical Treatment',
  fleet_triage_bonus_pct: 'Fleet Triage',
  reflect_energy_pct: 'Energy Reflection',
  warp_disrupt: 'Warp Disruption',
}

// Capability types whose value is a percentage of normal: cargo space a
// resource takes (50 = half), or crew casualty exposure (200 = double).
const PERCENT_OF_NORMAL_TYPES = new Set([
  'ore_cargo_efficiency',
  'gas_cargo_efficiency',
  'ice_cargo_efficiency',
  'personnel_casualty_multiplier_pct',
])

// Capability types whose value is a plain percentage.
const PERCENT_TYPES = new Set(['reflect_energy_pct', 'damage_resistance', 'piloting_dodge'])

// Capability types that are on or off; their value is always 1.
const YES_TYPES = new Set(['boarding_capability', 'remote_medical_treatment'])

// Capability types whose value adds a count of something.
const ADDED_UNITS: Record<string, string> = {
  fleet_command_capacity: 'fleet slots',
  medical_treatment_bonus: 'patients treated',
}

// Capability types whose value is a percentage bonus.
const PERCENT_BONUS_TYPES = new Set([
  'ore_yield_bonus',
  'ice_yield_bonus',
  'gas_yield_bonus',
  'fuel_efficiency_bonus',
  'generator_output_bonus',
  'marine_combat_bonus_pct',
  'crew_combat_bonus_pct',
  'fleet_triage_bonus_pct',
])

// What each `special_flag` lets the hull do.
const SPECIAL_FLAG_EFFECTS: Record<string, string> = {
  field_workshop: 'Crafts in space, undocked',
  anomaly_detection: 'Surveys detect anomalies',
  flight_deck: 'Launches and lands ships in battle',
  rad_harvesting: 'Harvests radioactive deposits',
}

export function capabilityLabel(cap: ShipCapability): string {
  if (cap.type === 'special_flag' && cap.flag) return titleCase(cap.flag)
  if (cap.type === 'damage_resistance' && cap.flag) return `${titleCase(cap.flag)} Resistance`
  return CAPABILITY_LABELS[cap.type] || titleCase(cap.type)
}

export function capabilityValue(cap: ShipCapability): string {
  if (cap.value === undefined || YES_TYPES.has(cap.type)) return (cap.flag && SPECIAL_FLAG_EFFECTS[cap.flag]) || 'Yes'
  if (PERCENT_OF_NORMAL_TYPES.has(cap.type)) return `${cap.value}% of normal`
  if (PERCENT_BONUS_TYPES.has(cap.type)) return `+${cap.value}%`
  if (PERCENT_TYPES.has(cap.type)) return `${cap.value}%`
  if (ADDED_UNITS[cap.type]) return `+${cap.value} ${ADDED_UNITS[cap.type]}`
  return cap.value.toLocaleString('en-US')
}
