// Client for the gameserver's faction war API. See gameserver
// internal/server/wars_api.go.

import { formatDate } from '@/lib/format'
import { fetchJSON, safeAccent } from '@/lib/publicProfile'

export interface WarFaction {
  id: string
  name: string
  tag: string
  primary_color?: string
  secondary_color?: string
}

export type LossGroup = 'attacker' | 'defender' | 'ally' | 'innocent' | 'pirate' | 'police' | 'other_npc'

/** Ships destroyed and their value in credits. */
export type WarLosses = Record<LossGroup, { ships: number; value: number }>

export interface WarSummary {
  id: string
  attacker: WarFaction
  defender: WarFaction
  reason?: string
  started_at: string
  ended_at?: string
  end_reason?: string
  battles: number
  losses: WarLosses
}

export interface WarDead {
  name: string
  ship_class?: string
  group: LossGroup
  value: number
}

export interface WarBattle {
  battle_id: string
  ended_at: string
  system_id?: string
  system_name: string
  outcome: 'attacker' | 'defender' | 'other' | 'draw'
  losses: WarLosses
  dead: WarDead[]
  replay_available: boolean
}

export interface WarDetail extends WarSummary {
  battle_list: WarBattle[]
}

// Five minutes: a war page should pick up new battles without a crawl of
// every war page becoming an ISR write each minute.
const REVALIDATE = 300

export async function fetchWars(revalidate = REVALIDATE): Promise<WarSummary[]> {
  return (await fetchJSON<{ wars: WarSummary[] }>('/api/wars', revalidate))?.wars ?? []
}

export function fetchWar(id: string) {
  return fetchJSON<WarDetail>(`/api/wars/${encodeURIComponent(id)}`, REVALIDATE)
}

/** Faction color on the dark theme, or the side's theme color when it has none. */
export function warColor(f: WarFaction, fallback: string): string {
  return f.primary_color ? safeAccent(f.primary_color) : fallback
}

export const ATTACKER_FALLBACK = 'var(--plasma-cyan)'
export const DEFENDER_FALLBACK = 'var(--shell-orange)'

/** "At war 12 days" while active, "Ended by peace on Dec 3, 2026" once over. */
export function warStatus(war: WarSummary, now = Date.now()): string {
  if (war.ended_at) return `Ended by ${war.end_reason || 'peace'} on ${formatDate(war.ended_at)}`
  const days = Math.max(0, Math.floor((now - Date.parse(war.started_at)) / 86_400_000))
  return `At war ${days} day${days === 1 ? '' : 's'}`
}

/** The winning faction's tag, or "Draw" / "Other". */
export function outcomeLabel(war: WarSummary, outcome: WarBattle['outcome']): string {
  if (outcome === 'attacker') return `[${war.attacker.tag}]`
  if (outcome === 'defender') return `[${war.defender.tag}]`
  return outcome === 'draw' ? 'Draw' : 'Other'
}

/** Wars this faction fought, split into active and ended. */
export function factionWars(wars: WarSummary[], tag: string) {
  const mine = wars.filter(w => w.attacker.tag === tag || w.defender.tag === tag)
  return { active: mine.filter(w => !w.ended_at), past: mine.filter(w => w.ended_at) }
}
