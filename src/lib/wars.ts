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

/** One faction's spell on a side of a war. A war-pact ally joined by a
 * private treaty is not listed. */
export interface WarMember extends WarFaction {
  /** none: it holds war pacts from both leaders and fights for neither. */
  side: 'attacker' | 'defender' | 'none'
  via: 'declared' | 'target' | 'war_pact' | 'conflict'
  joined_at: string
  left_at?: string
  /** Ships it lost in the war's battles; on its first spell only. */
  losses: { ships: number; value: number }
}

export interface WarSummary {
  id: string
  /** The attacker's name for the war; empty for wars declared before names. */
  name?: string
  /** The defender's name, given when it declared war back. */
  counter_name?: string
  attacker: WarFaction
  defender: WarFaction
  /** Leaders first. Older gameservers omit it. */
  members?: WarMember[]
  reason?: string
  started_at: string
  ended_at?: string
  end_reason?: string
  end_treaty_id?: string
  battles: number
  losses: WarLosses
}

export interface WarDead {
  name: string
  ship_class?: string
  group: LossGroup
  value: number
  faction_id?: string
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

/** The war's title: the attacker's name for it, or the matchup for a war
 * declared before names. */
export function warTitle(war: WarSummary): string {
  return war.name || `[${war.attacker.tag}] vs [${war.defender.tag}]`
}

/** The side this faction leads: the declarer, or any target it declared on. A
 * war's later targets are listed only as members. */
export function warLeads(war: WarSummary, tag: string): 'attacker' | 'defender' | undefined {
  if (war.attacker.tag === tag) return 'attacker'
  if (war.defender.tag === tag || war.members?.some(m => m.tag === tag && m.via === 'target')) return 'defender'
}

/** The leader of the other side from this faction's, whether it led its side or
 * joined it by war pact. */
export function warFoe(war: WarSummary, tag: string): WarFaction {
  const attacked =
    war.attacker.tag === tag ||
    (war.defender.tag !== tag && (war.members ?? []).some(m => m.tag === tag && m.side === 'attacker'))
  return attacked ? war.defender : war.attacker
}

/** Wars this faction fought, as a leader or on a side by war pact, split
 * into active and ended. */
export function factionWars(wars: WarSummary[], tag: string) {
  const mine = wars.filter(
    w =>
      w.attacker.tag === tag ||
      w.defender.tag === tag ||
      (w.members ?? []).some(m => m.tag === tag && m.side !== 'none'),
  )
  return { active: mine.filter(w => !w.ended_at), past: mine.filter(w => w.ended_at) }
}
