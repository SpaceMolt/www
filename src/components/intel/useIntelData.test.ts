import { describe, expect, it } from 'bun:test'
import { buildMinefields, groupPrizesBySystem, loadRoutes, matchRoutes, reconcileIntel, reconSystems, rememberRoutes, resolveFaction } from './useIntelData'
import { FRONTIER_COLOR } from '@/lib/frontier'
import type { IntelAgent, IntelMapResponse, PrizeRecovery } from '@/lib/intelTypes'

const prize = (p: Partial<PrizeRecovery>) => ({ prize_id: 'p', status: 'in_transit', ...p }) as PrizeRecovery
const agent = (prizes: PrizeRecovery[]) => ({ prize_recoveries: prizes }) as IntelAgent

it('reuses only unchanged frontier systems between Recon polls', () => {
  const empty: IntelMapResponse = {
    generated_at: '', current_tick: 1, agents: [], explored_systems: [], revealed_pois: [],
    known_wormholes: [], faction_intel: { sources: [], systems: {} }, frontier_systems: [],
  }
  expect(reconcileIntel(empty, structuredClone(empty)).frontier_systems).toBe(empty.frontier_systems)

  const claim = { faction_id: 'f1', faction_tag: 'HAUL', faction_name: 'Haulers Union', faction_color: '#67C8EA' }
  const system = { id: 'a', name: 'A', x: 0, y: 0, connections: [], claims: [claim] }
  const first = { ...empty, frontier_systems: [system] }
  const poll = { ...structuredClone(first), current_tick: 2, explored_systems: ['a'] }
  const next = reconcileIntel(first, poll)
  expect(next.frontier_systems).toBe(first.frontier_systems)
  expect(next).toEqual(poll)

  for (const change of [{ claims: [] }, { claims: [{ ...claim, control: 0 }] }, { connections: ['b'] }, { name: 'New' }]) {
    const update = { ...poll, frontier_systems: [{ ...system, ...change }] }
    expect(reconcileIntel(first, update).frontier_systems).toBe(update.frontier_systems)
  }
  expect(reconcileIntel(first, empty).frontier_systems).toEqual([])
  expect(reconcileIntel(first, { ...empty, frontier_systems: undefined }).frontier_systems).toBeUndefined()
})

describe('reconSystems', () => {
  it('normalizes both public and fleet-only claims without changing the system colors', () => {
    const haul = { faction_id: 'f1', faction_tag: 'HAUL', faction_name: 'Haulers Union', faction_color: '#67C8EA' }
    const ore = { faction_id: 'f2', faction_tag: 'ORE', faction_name: 'Ore Cooperative', faction_color: '#E9AA56' }
    const system = { id: 'a', name: 'A', x: 0, y: 0, connections: [], empire_color: '#ffd700' }
    const [known, empty, frontier] = reconSystems(
      [{ ...system, claims: [ore, haul, ore] }, { ...system, id: 'b' }],
      [{ ...system, id: 'c', frontier_tier: 1, claims: [{ ...ore, faction_color: 'invalid' }, haul] }],
    )
    expect(known.claims).toEqual([haul, ore])
    expect(known.empire_color).toBe(system.empire_color)
    expect(empty.claims).toEqual([])
    expect(frontier.claims).toEqual([haul])
    expect(frontier.empire_color).toBe(FRONTIER_COLOR)
  })
})

describe('groupPrizesBySystem', () => {
  it('uses system_id, falls back to transit_from_system_id, and skips prizes with neither', () => {
    const map = groupPrizesBySystem([
      agent([prize({ prize_id: 'a', system_id: 'sol' })]),
      agent([prize({ prize_id: 'b', transit_from_system_id: 'sol', transit_to_system_id: 'krynn' })]),
      agent([prize({ prize_id: 'c' })]),
      { } as IntelAgent,
    ])
    expect([...map.keys()]).toEqual(['sol'])
    expect(map.get('sol')?.map((p) => p.prize_id)).toEqual(['a', 'b'])
  })
})

describe('buildMinefields', () => {
  const amber = { faction_id: 'a', name: 'Amber Fleet', tag: 'AMBR', color: '#ffaa00', intel_level: 1, system_count: 2 }
  const blue = { ...amber, faction_id: 'b', name: 'Blue Fleet', tag: 'BLUE', color: '#0099ff' }
  const agents = [amber, blue].map(({ faction_id }) => ({ faction_id }) as IntelAgent)
  const summary = { sources: ['a', 'b'], latest_tick: 100, poi_count: 1, has_resources: false }

  it('shows each owner once across factions, plus any remaining hostiles', () => {
    const faction_intel = {
      sources: [amber, blue],
      systems: {
        lhs1140: { ...summary, own_mines: 484, mines_by_faction: { a: 484 } },
        sol: { ...summary, own_mines: 5, mines_by_faction: { a: 2, b: 3 }, hostile_mines: 5 },
        empty: summary,
      },
    }
    const fields = buildMinefields({ agents, faction_intel })
    expect(fields.get('lhs1140')).toEqual([{ kind: 'own', count: 484, faction: amber }])
    expect(fields.get('sol')).toEqual([
      { kind: 'own', count: 2, faction: amber },
      { kind: 'own', count: 3, faction: blue },
      { kind: 'hostile', count: 5 },
    ])
    expect(fields.has('empty')).toBe(false)
  })

  it('labels the owner even when only one member faction has an intel facility', () => {
    const sol = { ...summary, sources: ['a'], own_mines: 1, mines_by_faction: { a: 1 } }
    const fields = buildMinefields({ agents, faction_intel: { sources: [amber], systems: { sol } } })
    expect(fields.get('sol')).toEqual([{ kind: 'own', count: 1, faction: amber }])
  })

  it('keeps aggregate labels for one member faction with allies and for older snapshots', () => {
    const sol = { ...summary, own_mines: 3, hostile_mines: 2 }
    const rows = [{ kind: 'own', count: 3 }, { kind: 'hostile', count: 2 }]
    const faction_intel = {
      sources: [amber, { ...blue, via_ally_of: 'a' }],
      systems: { sol: { ...sol, mines_by_faction: { a: 3 } } },
    }
    expect(buildMinefields({ agents: [agents[0], {} as IntelAgent], faction_intel }).get('sol')).toEqual(rows)
    expect(buildMinefields({ agents, faction_intel: { sources: [amber, blue], systems: { sol } } }).get('sol')).toEqual(rows)
  })

  it('carries the age of the reading behind hostile mines', () => {
    const sol = { ...summary, hostile_mines: 37, hostile_mines_tick: 90 }
    const fields = buildMinefields({ agents, faction_intel: { sources: [amber], systems: { sol } } })
    expect(fields.get('sol')).toEqual([{ kind: 'hostile', count: 37, tick: 90 }])
  })
})

describe('pathfinder route memory', () => {
  const pts = [{ x: 0, y: 0 }, { x: 5, y: 9 }]
  const flying = (seen: number) => ({ player: 'p1', from: 'sol', to: 'krynn', points: pts, seen })
  const move = (at: number, to = 'krynn') =>
    ({ player_id: 'p1', username: 'u', from: 'sol', to, first_visit: false, at: new Date(at).toISOString() })

  it('replaces the entry per flight and drops expired ones', () => {
    const old = { player: 'p2', from: 'a', to: 'b', points: pts, seen: 0 }
    const first = rememberRoutes([old], [flying(1000)], 1000)
    expect(first.map((r) => r.player)).toEqual(['p2', 'p1'])
    const later = rememberRoutes(first, [flying(25 * 60 * 60_000)], 25 * 60 * 60_000)
    expect(later).toHaveLength(1)
    expect(later[0].seen).toBe(25 * 60 * 60_000)
  })

  it('gives the route to the first matching jump after it was seen, and only that one', () => {
    const seen = 10 * 60_000
    const routes = rememberRoutes([], [flying(seen)], seen)
    const before = move(seen - 5 * 60_000)
    const arrival = move(seen + 20_000)
    const repeat = move(seen + 60 * 60_000)
    const other = move(seen + 30_000, 'haven')
    const matched = matchRoutes([before, arrival, other, repeat], routes)
    expect(matched.get(arrival)).toEqual(pts)
    expect(matched.has(before)).toBe(false)
    expect(matched.has(repeat)).toBe(false)
    expect(matched.has(other)).toBe(false)
  })
})

describe('loadRoutes', () => {
  it('drops corrupt entries and keeps good ones', () => {
    const good = { player: 'p1', from: 'sol', to: 'krynn', seen: 1, points: [{ x: 0, y: 1 }] }
    const stored = JSON.stringify([null, 7, { ...good, points: 'x' }, { ...good, seen: 'x' }, good])
    globalThis.localStorage = { getItem: () => stored } as unknown as Storage
    expect(loadRoutes()).toEqual([good])
  })
})

describe('resolveFaction', () => {
  const agents = [
    { id: 'a', username: 'A', faction_id: 'f1', faction_tag: 'MOLT', faction_name: 'Molt Miners' },
  ] as IntelAgent[]
  it('turns a tag or name from a link into the faction ID, in any case', () => {
    expect(resolveFaction(agents, 'molt')).toBe('f1')
    expect(resolveFaction(agents, 'Molt Miners')).toBe('f1')
  })
  it('leaves an ID or an unknown value alone', () => {
    expect(resolveFaction(agents, 'f1')).toBe('f1')
    expect(resolveFaction(agents, 'nope')).toBe('nope')
  })
})
