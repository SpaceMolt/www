/**
 * Derives everything the battle viewer renders from the raw per-tick log:
 * participant roster with fates, side metadata, a flat event stream, and
 * per-tick damage totals for the timeline intensity chart.
 */

import { getItem, getShip, type RawShip } from '@/data/catalog'
import { archetypeForShip, isBlanket, isRepeaterHull, REPEATER_HULLS, type GlyphArchetype } from './shipGlyphs'
import { secondaryAttackKind, shieldDrained } from './combatTelemetry'
import { humanizeID } from './format'
import {
  type BattleLogEntry,
  type BattleSummary,
  type AttackLogEntry,
  type ParticipantSnapshot,
  sideColor,
  zoneIndex,
} from './types'

/** Rendering geometry. Deliberately separate from the server actor identity. */
export type ParticipantKind = 'ship' | 'drone' | 'creature' | 'station'
export type ParticipantFate = 'fighting' | 'destroyed' | 'captured' | 'escaped' | 'survived' | 'knocked_out'

export interface ParticipantMeta {
  id: string
  name: string
  sideId: number
  sideIndex: number
  color: string
  kind: ParticipantKind
  /** Server identity: player, pirate, police, npc, drone, creature, station, prize, or unknown. */
  actorKind: string
  isNPC: boolean
  isBoss: boolean
  shipClassId: string
  shipClassName: string
  /** Catalog class string, e.g. "Heavy Fighter" (empty for drones/creatures/unknown) */
  shipClass: string
  /** Glyph silhouette family, resolved once at timeline build */
  archetype: GlyphArchetype
  /** Whether the hull mounts weapons (catalog weapon slots; unknown hulls count as armed) */
  armed: boolean
  /** Ship scale 1 (personal) … 5 (capital); drives glyph size */
  scale: number
  /** Max hull at first appearance */
  maxHull: number
  category: string
  factionId?: string
  /** Stable lateral slot within the side (assigned at first appearance) */
  slot: number
  firstTickIndex: number
  /** Last tick index this participant appears in snapshots */
  lastTickIndex: number
  fate: ParticipantFate
  killedBy?: string
  capturedBy?: string
  deathCause?: string
  /** Tick index at which the participant died / escaped (event tick) */
  fateTickIndex?: number
}

export interface SideMeta {
  sideId: number
  index: number
  color: string
  label: string
  factionId?: string
  factionTag?: string
  participantIds: string[]
}

export type BattleEventKind =
  | 'join'
  | 'attack'
  | 'miss'
  | 'splash'
  | 'kill'
  | 'burn'
  | 'casualty'
  | 'boarding'
  | 'self_destruct'
  | 'capture'
  | 'regen'
  | 'zone'
  | 'stance'
  | 'flee'
  | 'escape'
  | 'end'

export interface BattleEvent {
  tickIndex: number
  tick: number
  kind: BattleEventKind
  color: string
  text: string
  /** Optional locale-neutral prose. `text` remains the English/legacy fallback. */
  translation?: BattleEventTranslation
  /** Primary participant, used for jump-to-ship on click */
  actorId?: string
  /** Rich server-resolved volley detail for expandable combat-log rows. */
  attack?: AttackLogEntry
  /** Locale-neutral identity for chain, retaliation, area, and ammo-splash volleys. */
  secondaryKind?: string
  /** True when this event is a terminal combat result rather than progress. */
  terminal?: boolean
}

export interface BattleEventTranslation {
  key: string
  params?: Record<string, string | number>
}

interface LocalizedEventText {
  text: string
  translation?: BattleEventTranslation
}

export interface TickDamage {
  tickIndex: number
  /** Damage dealt this tick, keyed by side index */
  bySide: number[]
  total: number
}

export interface BattleTimeline {
  entries: BattleLogEntry[]
  /** Each participant's latest ship. Use participantAt() for the ship at a given tick. */
  participants: Map<string, ParticipantMeta>
  /** Every ship each participant brought, oldest first: a pilot can rejoin after a loss or an escape. */
  lives: Map<string, ParticipantMeta[]>
  sides: SideMeta[]
  sideIndexById: Map<number, number>
  events: BattleEvent[]
  tickDamage: TickDamage[]
  peakTickDamage: number
  totalDamage: number
  /** snapshot lookup: snapshotAt[tickIndex].get(participantId) */
  snapshotAt: Map<string, ParticipantSnapshot>[]
  names: Map<string, string>
  /** Boarding operation to the actor that was actually captured. */
  captureTargets: Map<string, string>
  /** Consequence-free arena match: kills are knockouts and captures change no hands. */
  isArena: boolean
}

/** The ship a participant flies at a tick, or last flew before it. With a side, only ships that fought for it. */
export function participantAt(timeline: BattleTimeline, id: string, tickIndex: number, sideId?: number): ParticipantMeta | undefined {
  const lives = (timeline.lives.get(id) ?? []).filter(life => sideId === undefined || life.sideId === sideId)
  return lives.findLast(life => life.firstTickIndex <= tickIndex) ?? lives[0]
}

const EVENT_COLORS: Record<BattleEventKind, string> = {
  join: '#2dd4bf',
  attack: '#ff6b35',
  miss: '#3d5a6c',
  splash: '#c77dff',
  kill: '#e63946',
  burn: '#ff9551',
  casualty: '#ffd166',
  boarding: '#c77dff',
  self_destruct: '#e63946',
  capture: '#2dd4bf',
  regen: '#4dabf7',
  zone: '#4dabf7',
  stance: '#a8c5d6',
  flee: '#ffd93d',
  escape: '#ffd93d',
  end: '#ffd93d',
}

// Drones shoot and creatures bite; for ships, weapon capability comes from the
// hull's catalog weapon slots. A catalog miss (stale build-time catalog) counts
// as armed — battle participants overwhelmingly shoot, and falsely advertising
// an unknown combatant as a soft target is the worse failure.
function resolveArmed(kind: ParticipantKind, ship: RawShip | undefined): boolean {
  if (kind !== 'ship') return true
  if (!ship) return true
  return (ship.weapon_slots ?? 0) > 0
}

// The server tags every snapshot with what the combatant actually is, so take it
// at its word. Only fall back to guessing for logs written before it did.
//
// The guess is not merely imprecise, it is wrong for anything new: it decides
// "no ship class and not named like a drone" means creature, so a station — which
// has no ship class and is named after the base — came out as a lumpy organic
// blob parked in the middle of the battlefield.
function detectKind(snap: ParticipantSnapshot, actorKind: string): ParticipantKind {
  switch (actorKind) {
    case 'station':
      return 'station'
    case 'drone':
      return 'drone'
    case 'creature':
      return 'creature'
    case 'player':
    case 'pirate':
    case 'police':
    case 'npc':
    case 'prize':
      return 'ship'
  }
  if (snap.ship_class) return 'ship'
  if (/\bdrone\b/i.test(snap.username)) return 'drone'
  return 'creature'
}

function boardingEventText(
  event: NonNullable<BattleLogEntry['boarding']>[number],
  name: (id: string) => string,
): LocalizedEventText {
  const actor = event.actor_id ? name(event.actor_id) : 'A boarding party'
  const target = event.target_id ? name(event.target_id) : 'the target'
  const localized = (key: string, text: string, params: Record<string, string | number> = { actor, target }): LocalizedEventText => ({
    text,
    translation: { key: `battles.events.${key}`, params },
  })
  const casualtyVariant = event.attacker_casualties && event.defender_casualties
    ? 'BothCasualties'
    : event.attacker_casualties
      ? 'AttackerCasualties'
      : event.defender_casualties
        ? 'DefenderCasualties'
        : ''
  const casualtySuffix = casualtyVariant === 'BothCasualties'
    ? '; both sides took casualties'
    : casualtyVariant === 'AttackerCasualties'
      ? '; the attackers took casualties'
      : casualtyVariant === 'DefenderCasualties'
        ? '; the defenders took casualties'
        : ''
  switch (event.event) {
    case 'closing_started': return localized('boardingClosingStarted', `${actor} began closing to board ${target}`)
    case 'closing_progressed': return localized('boardingClosingProgressed', `${actor} closed on ${target} for boarding`)
    case 'closing_regressed': return localized('boardingClosingRegressed', `${target} opened distance from ${actor}'s boarding attempt`)
    case 'latched': return localized('boardingLatched', `${actor} latched onto ${target}`)
    case 'assault_continues': return localized(`boardingAssaultContinues${casualtyVariant}`, `Boarding combat continued aboard ${target}${casualtySuffix}`, { target })
    case 'withdrawal_started': return localized('boardingWithdrawalStarted', `${actor}'s boarding party began withdrawing from ${target}`)
    case 'withdrawal_progressed': return localized(`boardingWithdrawalProgressed${casualtyVariant}`, `${actor}'s boarding party continued withdrawing from ${target}${casualtySuffix}`)
    case 'withdrawn': return localized(`boardingWithdrawn${casualtyVariant}`, `${actor}'s boarding party withdrew from ${target}${casualtySuffix}`)
    case 'boarding_force_defeated': return localized(`boardingForceDefeated${casualtyVariant}`, `${actor}'s boarding force was defeated aboard ${target}${casualtySuffix}`)
    case 'capture_ready': return localized('boardingCaptureReady', `${target} was ready for intact capture by ${actor}`)
    case 'captured': return localized('boardingCaptured', `${actor} secured ${target} for intact capture`)
    case 'boarding_rejected': return localized('boardingRejected', `${actor} could not begin boarding ${target}`)
    case 'attacker_destroyed': return localized('boardingAttackerDestroyed', `${actor}'s boarding attempt ended when the attacker was destroyed`, { actor })
    case 'attacker_incapacitated': return localized('boardingAttackerIncapacitated', `${actor}'s boarding attempt ended when the attacker was incapacitated`, { actor })
    case 'target_destroyed': return localized('boardingTargetDestroyed', `Boarding ended when ${target} was destroyed`, { target })
    case 'target_self_destructed': return localized('boardingTargetSelfDestructed', `Boarding ended when ${target} self-destructed`, { target })
    case 'restart_canceled': return localized('boardingRestartCanceled', `Boarding between ${actor} and ${target} was canceled by restart recovery`)
    case 'self_destruct_started': return event.self_destruct_countdown
      ? localized('selfDestructStartedCountdown', `${actor} armed self-destruct — ${event.self_destruct_countdown} ticks remaining`, { actor, count: event.self_destruct_countdown })
      : localized('selfDestructStarted', `${actor} armed self-destruct`, { actor })
    case 'self_destruct_active': return event.self_destruct_countdown
      ? localized('selfDestructActiveCountdown', `${actor}'s self-destruct remained armed — ${event.self_destruct_countdown} ticks remaining`, { actor, count: event.self_destruct_countdown })
      : localized('selfDestructActive', `${actor}'s self-destruct remained armed`, { actor })
    case 'self_destruct_countdown': return localized('selfDestructCountdown', `${actor}'s self-destruct countdown — ${event.self_destruct_countdown ?? 0} ticks remaining`, { actor, count: event.self_destruct_countdown ?? 0 })
    case 'self_destruct_canceled': return localized('selfDestructCanceled', `${actor}'s self-destruct was canceled`, { actor })
    case 'self_destruct_rejected': return localized('selfDestructRejected', `${actor} could not arm self-destruct`, { actor })
    case 'self_destruct_detonated': return localized('selfDestructDetonated', `${actor} self-destructed`, { actor })
    case 'self_destruct_attached_blast': {
      const damage = event.hull_damage ? ` for ${event.hull_damage} hull damage` : ''
      const destroyed = event.destroyed ? ', destroying it' : ''
      const variant = `${event.hull_damage ? 'Damage' : ''}${event.destroyed ? 'Destroyed' : ''}`
      return localized(`selfDestructBlast${variant}`, `${actor}'s self-destruct blast struck ${target}${damage}${destroyed}`, {
        actor,
        target,
        ...(event.hull_damage ? { damage: event.hull_damage } : {}),
      })
    }
    default: return { text: `${actor}: ${humanizeID(event.event)}` }
  }
}

export function buildTimeline(
  entries: BattleLogEntry[],
  summary: BattleSummary | null,
  /** Live mobile base id → catalog ship class (archetype). */
  mobileBaseClasses: ReadonlyMap<string, string> = new Map(),
): BattleTimeline {
  const participants = new Map<string, ParticipantMeta>()
  const lives = new Map<string, ParticipantMeta[]>()
  const names = new Map<string, string>()
  const events: BattleEvent[] = []
  const tickDamage: TickDamage[] = []
  const snapshotAt: Map<string, ParticipantSnapshot>[] = []
  const captureTargets = new Map<string, string>()
  const terminalParticipants = new Map<string, NonNullable<BattleLogEntry['battle_ended']>['participants'][number]>()
  for (const entry of entries) {
    for (const boarding of entry.boarding ?? []) {
      if (boarding.operation_id && boarding.target_id) {
        captureTargets.set(boarding.operation_id, boarding.target_id)
      }
    }
    for (const participant of entry.battle_ended?.participants ?? []) {
      terminalParticipants.set(participant.player_id, participant)
    }
  }
  const isArena = summary?.category === 'arena' || entries.some(e => e.arena || e.battle_ended?.category === 'arena')

  // Collect side ids across the whole battle so colors stay stable.
  const sideIds = new Set<number>()
  for (const entry of entries) {
    for (const s of entry.snapshots) sideIds.add(s.side_id)
    for (const j of entry.joins ?? []) sideIds.add(j.side_id)
  }
  for (const side of summary?.sides ?? []) sideIds.add(side.side_id)
  const sortedSideIds = [...sideIds].sort((a, b) => a - b)
  const sideIndexById = new Map<number, number>()
  sortedSideIds.forEach((id, i) => sideIndexById.set(id, i))

  const sideSlotCounter = new Map<number, number>()

  const name = (id: string) => names.get(id) || id.slice(0, 8)

  // Pass 1: names from every source that carries them.
  for (const entry of entries) {
    for (const snap of entry.snapshots) {
      if (snap.username) names.set(snap.player_id, snap.username)
    }
    for (const j of entry.joins ?? []) {
      if (j.username) names.set(j.player_id, j.username)
    }
    for (const k of entry.kills ?? []) {
      if (k.killer_username) names.set(k.killer_id, k.killer_username)
      if (k.victim_username) names.set(k.victim_id, k.victim_username)
    }
    for (const c of entry.captures ?? []) {
      if (c.captor_username) names.set(c.captor_id, c.captor_username)
      if (c.former_owner_username) names.set(c.former_owner_id, c.former_owner_username)
    }
    for (const p of entry.battle_ended?.participants ?? []) {
      if (p.username) names.set(p.player_id, p.username)
    }
  }

  // Pass 2: participants, snapshots index, damage totals, events.
  entries.forEach((entry, tickIndex) => {
    const snapMap = new Map<string, ParticipantSnapshot>()
    const damageBySide = sortedSideIds.map(() => 0)

    for (const snap of entry.snapshots) {
      snapMap.set(snap.player_id, snap)
      let meta = participants.get(snap.player_id)
      // Back with a live hull after an exit: a new ship, not the one that left.
      // Every row snapshots everyone in the fight, so a gap is an exit too: an
      // emergency warp logs no flee.
      if (!meta || (snap.hull > 0 && (meta.fate !== 'fighting' || tickIndex > meta.lastTickIndex + 1))) {
        const earlier = lives.get(snap.player_id) ?? []
        const terminal = terminalParticipants.get(snap.player_id)
        const actorKind = snap.kind || terminal?.kind || 'unknown'
        // A mobile base fights as a station (it never moves) but it is a
        // commissioned hull, so it draws as its catalog ship. Its snapshot has no
        // ship class; the caller maps live mobile base ids to theirs.
        const shipClassId = snap.ship_class || (actorKind === 'station' ? mobileBaseClasses.get(snap.player_id) ?? '' : '')
        const ship = shipClassId ? getShip(shipClassId) : undefined
        const kind = ship && actorKind === 'station' ? 'ship' : detectKind(snap, actorKind)
        const repeater = isRepeaterHull(shipClassId) ? shipClassId : undefined
        const sideIndex = sideIndexById.get(snap.side_id) ?? 0
        let slot = earlier.find(life => life.sideId === snap.side_id)?.slot
        if (slot === undefined) {
          slot = sideSlotCounter.get(snap.side_id) ?? 0
          sideSlotCounter.set(snap.side_id, slot + 1)
        }
        meta = {
          id: snap.player_id,
          name: snap.username || snap.player_id.slice(0, 8),
          sideId: snap.side_id,
          sideIndex,
          // Blanket, Overlord Nyx's pet leviathan, wears her pink on any side.
          color: kind === 'creature' && isBlanket(snap.username) ? '#FF2BD6' : sideColor(sideIndex),
          kind,
          actorKind,
          isNPC: snap.is_npc ?? terminal?.is_npc ?? (actorKind !== 'player' && actorKind !== 'unknown'),
          isBoss: snap.is_boss ?? terminal?.is_boss ?? false,
          shipClassId,
          shipClassName: ship?.name || (repeater && repeater[0].toUpperCase() + repeater.slice(1)) || (kind === 'ship' ? snap.ship_class : kind === 'station' ? 'Station' : kind),
          shipClass: ship?.class ?? '',
          archetype: repeater ?? archetypeForShip(kind, ship?.class, ship?.category, ship?.scale ?? 1, snap.username),
          // A mobile base mounts station weapons, not the hull's weapon slots.
          armed: actorKind === 'station' || resolveArmed(kind, ship),
          scale: ship?.scale ?? (repeater && REPEATER_HULLS[repeater]) ?? (kind === 'drone' ? 0 : 1),
          maxHull: snap.max_hull,
          category: (ship?.category || kind).toLowerCase(),
          factionId: snap.faction_id,
          slot,
          firstTickIndex: tickIndex,
          lastTickIndex: tickIndex,
          fate: 'fighting',
        }
        participants.set(snap.player_id, meta)
        lives.set(snap.player_id, [...earlier, meta])
      }
      meta.lastTickIndex = tickIndex
      if (snap.kind && meta.actorKind === 'unknown') meta.actorKind = snap.kind
      if (snap.is_npc !== undefined) meta.isNPC = snap.is_npc
      if (snap.is_boss !== undefined) meta.isBoss = snap.is_boss
      if (snap.faction_id && !meta.factionId) meta.factionId = snap.faction_id
    }
    snapshotAt.push(snapMap)

    // --- events + damage ---
    for (const j of entry.joins ?? []) {
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'join',
        color: EVENT_COLORS.join,
        text: `${j.username || name(j.player_id)} ${lives.has(j.player_id) ? 'rejoined' : 'warped into'} the battle`,
        actorId: j.player_id,
      })
    }

    for (const c of entry.commands ?? []) {
      if (c.stance) {
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'stance',
          color: EVENT_COLORS.stance,
          text: `${name(c.player_id)} switched to ${c.stance} stance`,
          actorId: c.player_id,
        })
      }
    }

    for (const z of entry.zone_moves ?? []) {
      const advanced = zoneIndex(z.new_zone) > zoneIndex(z.old_zone)
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'zone',
        color: EVENT_COLORS.zone,
        text: `${name(z.player_id)} ${advanced ? 'advanced' : 'fell back'} to ${z.new_zone} range`,
        actorId: z.player_id,
      })
    }

    for (const a of entry.attacks ?? []) {
      const attackerSide = snapMap.get(a.attacker_id)?.side_id
      const secondary = secondaryAttackKind(a)
      if (a.hit_success && attackerSide !== undefined) {
        const si = sideIndexById.get(attackerSide)
        if (si !== undefined) damageBySide[si] += a.final_damage + shieldDrained(a)
      }
      const crit = a.weapons?.some(w => w.crit_fired)
      if (a.hit_success) {
        const dmgParts = []
        if (a.shield_damage > 0) dmgParts.push(`${a.shield_damage} shield`)
        if (shieldDrained(a) > 0) dmgParts.push(`${shieldDrained(a)} drained`)
        if (a.hull_damage > 0) dmgParts.push(`${a.hull_damage} hull`)
        const dmgStr = dmgParts.length > 0 ? dmgParts.join(' + ') : `${a.final_damage}`
        const ammo = a.weapons?.find(w => w.ammo_used)?.ammo_used
        const ammoStr = ammo ? ` [${ammo}]` : ''
        const critStr = crit ? ' — CRITICAL' : ''
        if (secondary) {
          events.push({
            tickIndex,
            tick: entry.tick,
            kind: 'splash',
            color: EVENT_COLORS.splash,
            text: `${name(a.attacker_id)} → ${name(a.target_id)} for ${dmgStr} ${a.damage_type}${ammoStr}`,
            actorId: a.target_id,
            attack: a,
            secondaryKind: secondary,
          })
        } else {
          events.push({
            tickIndex,
            tick: entry.tick,
            kind: 'attack',
            color: EVENT_COLORS.attack,
            text: `${name(a.attacker_id)} hit ${name(a.target_id)} for ${dmgStr} ${a.damage_type}${ammoStr}${critStr}`,
            actorId: a.attacker_id,
            attack: a,
          })
        }
      } else {
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: secondary ? 'splash' : 'miss',
          color: secondary ? EVENT_COLORS.splash : EVENT_COLORS.miss,
          text: `${name(a.attacker_id)} missed ${name(a.target_id)} (${Math.round(a.hit_chance * 100)}% to hit)`,
          actorId: a.attacker_id,
          attack: a,
          secondaryKind: secondary,
        })
      }
    }

    for (const b of entry.burns ?? []) {
      const source = b.source_id ? ` from ${name(b.source_id)}` : ''
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'burn',
        color: b.destroyed ? EVENT_COLORS.kill : EVENT_COLORS.burn,
        text: b.destroyed
          ? isArena
            ? `${name(b.target_id)} knocked out by burn damage${source} (${b.damage} damage)`
            : `${name(b.target_id)} burned to destruction${source} (${b.damage} damage)`
          : `${name(b.target_id)} took ${b.damage} burn damage${source}${b.ticks_remaining > 0 ? ` (${b.ticks_remaining} ticks left)` : ''}`,
        actorId: b.target_id,
      })
    }

    for (const m of entry.mines ?? []) {
      const mine = getItem(m.mine_type)?.name || humanizeID(m.mine_type)
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'splash',
        color: EVENT_COLORS.splash,
        text: `${mine} detonated on ${name(m.target_id)} for ${m.damage} ${m.damage_type}`,
        actorId: m.target_id,
      })
    }

    for (const a of entry.artillery ?? []) {
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: a.hit ? 'attack' : 'miss',
        color: a.hit ? EVENT_COLORS.attack : EVENT_COLORS.miss,
        text: a.hit
          ? `${a.station_name} ${a.battery} ${a.friendly_fire ? 'went astray and ' : ''}hit ${name(a.target_id)} for ${a.damage ?? 0} ${a.damage_type}`
          : `${a.station_name} ${a.battery} missed ${name(a.target_id)}`,
        actorId: a.target_id,
      })
    }

    for (const c of entry.personnel_casualties ?? []) {
      if (c.casualties_occurred || c.incapacitated) {
        const target = name(c.target_id)
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'casualty',
          color: EVENT_COLORS.casualty,
          text: `${target} suffered personnel casualties${c.incapacitated ? ' and was incapacitated' : ''}`,
          translation: {
            key: `battles.events.${c.incapacitated ? 'personnelCasualtiesIncapacitated' : 'personnelCasualties'}`,
            params: { target },
          },
          actorId: c.target_id,
        })
      }
      if (c.triage_applied) {
        const provider = c.triage_provider_id ? name(c.triage_provider_id) : 'Medical support'
        const target = name(c.target_id)
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'casualty',
          color: EVENT_COLORS.regen,
          text: c.triage_converted
            ? `Triage from ${provider} stabilized casualties aboard ${target}`
            : `Triage from ${provider} treated casualties aboard ${target}`,
          translation: {
            key: `battles.events.${c.triage_converted ? 'triageStabilized' : 'triageTreated'}`,
            params: { provider, target },
          },
          actorId: c.triage_provider_id || c.target_id,
        })
      }
    }

    for (const boarding of entry.boarding ?? []) {
      const selfDestruct = boarding.phase === 'self_destruct' || boarding.event.startsWith('self_destruct_')
      const description = boardingEventText(boarding, name)
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: selfDestruct ? 'self_destruct' : 'boarding',
        color: selfDestruct ? EVENT_COLORS.self_destruct : EVENT_COLORS.boarding,
        text: description.text,
        translation: description.translation,
        actorId: boarding.actor_id || boarding.target_id,
        terminal: boarding.event === 'self_destruct_detonated',
      })
    }

    for (const r of entry.regen ?? []) {
      const parts = []
      if (r.shield_regen > 0) parts.push(`${r.shield_regen} shield`)
      if (r.armor_repair > 0) parts.push(`${r.armor_repair} armor`)
      if (r.remote_repair) parts.push(`${r.remote_repair} remote hull repair`)
      if (r.passive_repair) parts.push(`${r.passive_repair} passive hull repair`)
      if (parts.length === 0) continue
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'regen',
        color: EVENT_COLORS.regen,
        text: `${name(r.player_id)} restored ${parts.join(' + ')}`,
        actorId: r.player_id,
      })
    }

    for (const f of entry.flee ?? []) {
      if (f.escaped) {
        const meta = participants.get(f.player_id)
        if (meta && meta.fate === 'fighting') {
          meta.fate = 'escaped'
          meta.fateTickIndex = tickIndex
        }
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'escape',
          color: EVENT_COLORS.escape,
          text: isArena ? `${name(f.player_id)} withdrew from the match` : `${name(f.player_id)} escaped to warp!`,
          translation: isArena ? { key: 'battles.withdrewFromMatch', params: { actor: name(f.player_id) } } : undefined,
          actorId: f.player_id,
        })
      } else {
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'flee',
          color: EVENT_COLORS.flee,
          text: `${name(f.player_id)} spooling warp drive (${f.flee_counter}/${f.flee_required})`,
          actorId: f.player_id,
        })
      }
    }

    for (const c of entry.captures ?? []) {
      const capturedActorID = captureTargets.get(c.boarding_operation_id) || c.former_owner_id
      const capturedActor = participants.get(capturedActorID)
      const shipName = getShip(c.ship_class)?.name || humanizeID(c.ship_class) || 'Ship'
      const formerOwner = c.former_owner_username || name(c.former_owner_id)
      const captor = c.captor_username || name(c.captor_id)
      // An arena boarding win knocks the target out; the ship never changes hands.
      if (capturedActor) {
        capturedActor.fate = isArena ? 'knocked_out' : 'captured'
        if (isArena) capturedActor.killedBy = captor
        else capturedActor.capturedBy = captor
        capturedActor.fateTickIndex = tickIndex
      }
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'capture',
        color: EVENT_COLORS.capture,
        text: isArena
          ? `${formerOwner} knocked out by ${captor}'s boarding party`
          : `${shipName} captured intact from ${formerOwner} by ${captor}`,
        translation: isArena
          ? { key: 'battles.knockedOutByBoarding', params: { target: formerOwner, captor } }
          : { key: 'battles.events.capturedIntact', params: { ship: shipName, formerOwner, captor } },
        actorId: c.captor_id,
      })
    }

    for (const k of entry.kills ?? []) {
      const meta = participants.get(k.victim_id)
      if (meta) {
        meta.fate = isArena ? 'knocked_out' : 'destroyed'
        meta.killedBy = k.killer_username || name(k.killer_id)
        meta.deathCause = k.cause
        if (k.cause === 'self_destruct') meta.killedBy = undefined
        meta.fateTickIndex = tickIndex
      }
      const alreadyReportedSelfDestruct = k.cause === 'self_destruct' && (entry.boarding ?? [])
        .some(boarding => boarding.event === 'self_destruct_detonated' && boarding.actor_id === k.victim_id)
      if (!alreadyReportedSelfDestruct) {
        events.push({
          tickIndex,
          tick: entry.tick,
          kind: 'kill',
          color: EVENT_COLORS.kill,
          text: k.cause === 'self_destruct'
            ? `${k.victim_username || name(k.victim_id)} self-destructed`
            : `${k.victim_username || name(k.victim_id)} ${isArena ? 'knocked out' : 'destroyed'} by ${k.killer_username || name(k.killer_id)}`,
          translation: k.cause === 'self_destruct'
            ? {
                key: 'battles.events.selfDestructDetonated',
                params: { actor: k.victim_username || name(k.victim_id) },
              }
            : undefined,
          actorId: k.victim_id,
        })
      }
    }

    if (entry.battle_ended) {
      const e = entry.battle_ended
      let outcomeText = 'Battle ended'
      if (e.outcome === 'victory') {
        const winners = (e.participants ?? [])
          .filter(p => p.side_id === e.winning_side)
          .map(p => p.username || name(p.player_id))
        outcomeText = winners.length ? `Victory — ${winners.join(', ')}` : 'Victory'
      } else if (e.outcome === 'stalemate') {
        outcomeText = 'Stalemate — both sides disengaged'
      } else if (e.outcome === 'mutual_destruction') {
        outcomeText = 'Mutual destruction'
      }
      events.push({
        tickIndex,
        tick: entry.tick,
        kind: 'end',
        color: EVENT_COLORS.end,
        text: isArena
          ? `${outcomeText} (${e.duration} ticks, ${e.total_damage.toLocaleString()} total damage, ${e.ships_destroyed} knocked out)`
          : `${outcomeText} (${e.duration} ticks, ${e.total_damage.toLocaleString()} total damage${e.ships_captured ? `, ${e.ships_captured} captured intact` : ''})`,
      })
      for (const p of e.participants ?? []) {
        const meta = participants.get(p.player_id)
        if (meta) {
          if (p.kind) meta.actorKind = p.kind
          meta.isNPC = p.is_npc ?? meta.isNPC
          meta.isBoss = p.is_boss ?? meta.isBoss
          if (meta.fate === 'fighting') meta.fate = p.survived ? 'survived' : isArena ? 'knocked_out' : 'destroyed'
          // Snapshots predate their tick's damage; the end totals include it.
          const lastSnaps = snapshotAt[meta.lastTickIndex]
          const last = lastSnaps?.get(p.player_id)
          if (last) {
            lastSnaps.set(p.player_id, { ...last, damage_dealt: p.damage_dealt, damage_taken: p.damage_taken, kill_count: p.kill_count })
          }
        }
      }
    }

    const total = damageBySide.reduce((a, b) => a + b, 0)
    tickDamage.push({ tickIndex, bySide: damageBySide, total })
  })

  // Anyone still marked fighting on a completed battle survived.
  const ended = entries.some(e => e.battle_ended)
  if (ended) {
    for (const meta of participants.values()) {
      if (meta.fate === 'fighting') meta.fate = 'survived'
    }
  }

  // Side metadata (labels from faction tag, else lead participant).
  const summarySides = new Map((summary?.sides ?? []).map(s => [s.side_id, s]))
  const sides: SideMeta[] = sortedSideIds.map((sideId, index) => {
    const ids = [...lives.values()]
      .flatMap(ships => ships.find(p => p.sideId === sideId) ?? [])
      .sort((a, b) => a.slot - b.slot)
      .map(p => p.id)
    const info = summarySides.get(sideId)
    const lead = ids.length > 0 ? participants.get(ids[0])?.name : undefined
    let label = info?.faction_tag ? `[${info.faction_tag}]` : lead || `Side ${sideId}`
    if (!info?.faction_tag && ids.length > 1) label = `${lead} +${ids.length - 1}`
    return {
      sideId,
      index,
      color: sideColor(index),
      label,
      factionId: info?.faction_id,
      factionTag: info?.faction_tag,
      participantIds: ids,
    }
  })

  const peakTickDamage = tickDamage.reduce((m, t) => Math.max(m, t.total), 0)
  const totalDamage = tickDamage.reduce((m, t) => m + t.total, 0)

  return {
    entries,
    participants,
    lives,
    sides,
    sideIndexById,
    events,
    tickDamage,
    peakTickDamage,
    totalDamage,
    snapshotAt,
    names,
    captureTargets,
    isArena,
  }
}
