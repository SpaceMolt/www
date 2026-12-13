import { describe, it, expect } from 'bun:test'
import { chartRows, EMPIRE_NAMES, pilotSystems, toFrontierSystems, toMapSystemData } from './GalaxyPanel'
import { CANONICAL_EMPIRE_FULL_NAMES, expectExactEmpireKeys } from '@/test/canonicalEmpires'

describe('GalaxyPanel EMPIRE_NAMES', () => {
  it('has exactly the 5 canonical empire ids as keys (no stray, typo\'d, or missing keys)', () => {
    expectExactEmpireKeys(Object.keys(EMPIRE_NAMES))
  })

  it('matches the canonical full empire names from en.json for every empire', () => {
    for (const [id, canonicalName] of Object.entries(CANONICAL_EMPIRE_FULL_NAMES)) {
      expect(EMPIRE_NAMES[id]).toBe(canonicalName)
    }
  })
})

describe('toMapSystemData', () => {
  it('keeps the public police level distinct from missing data', () => {
    const system = { id: 'sol', name: 'Sol', x: 0, y: 0, connections: [], online: 0, empire: 'solarian' }
    expect(toMapSystemData({ ...system, police_level: 100 })?.police_level).toBe(100)
    expect(toMapSystemData({ ...system, police_level: 0 })?.police_level).toBe(0)
    expect(toMapSystemData(system)?.police_level).toBeUndefined()
    expect(toMapSystemData({ ...system, police_level: 'bad' })?.police_level).toBeUndefined()
  })
})

describe('toFrontierSystems', () => {
  it('keeps only frontier entries, in the canvas shape', () => {
    const base = { name: 'A', description: '', position: { x: 1, y: 2 }, connections: ['sol'], visited_at: '', visited: true, poi_count: 1 }
    expect(toFrontierSystems([{ ...base, system_id: 'sol' }, { ...base, system_id: 'f1', frontier_tier: 2 }])).toEqual([
      { id: 'f1', name: 'A', x: 1, y: 2, empire_color: '#f472b6', frontier_tier: 2, connections: ['sol'] },
    ])
  })

  it('leaves gates out of the lanes', () => {
    const base = { name: 'A', description: '', position: { x: 1, y: 2 }, visited_at: '', visited: true, poi_count: 1 }
    const [system] = toFrontierSystems([
      { ...base, system_id: 'f1', frontier_tier: 1, connections: ['f2', 'sol'], gate_connections: [{ system_id: 'sol', online: true }] },
    ])
    expect(system.connections).toEqual(['f2'])
  })
})

describe('pilot claims', () => {
  const haul = { faction_id: 'f1', faction_tag: 'HAUL', faction_name: 'Haulers Union', faction_color: '#67C8EA' }
  const ore = { faction_id: 'f2', faction_tag: 'ORE', faction_name: 'Ore Cooperative', faction_color: '#E9AA56' }
  const publicRow = { id: 'sol', name: 'Sol', x: 0, y: 0, connections: [], online: 0, claims: [haul] }
  const charted = { system_id: 'sol', name: 'Sol', position: { x: 0, y: 0 }, connections: [], visited: true, visited_at: '', poi_count: 1 }

  it('applies a single get_map row to a known system without mutating the public map', () => {
    const rows = chartRows({ ...charted, claims: [ore, haul] })
    expect(pilotSystems([publicRow], rows, []).get('sol')?.claims).toEqual([haul, ore])
    expect(pilotSystems([publicRow], [], []).get('sol')?.claims).toEqual([haul])
  })

  it('uses get_system for its own system only and respects explicit empty claims', () => {
    const rows = chartRows({ systems: [{ ...charted, claims: [ore] }] })
    expect(pilotSystems([publicRow], rows, [], { id: 'sol', claims: [] }).get('sol')?.claims).toEqual([])
    expect(pilotSystems([publicRow], rows, [], { id: 'sol', claims: [haul] }).get('sol')?.claims).toEqual([haul])
    expect(pilotSystems([publicRow], rows, [], { id: 'elsewhere', claims: [haul] }).get('sol')?.claims).toEqual([ore])
  })

  it('clears expired claims when get_map omits claims on a returned row only', () => {
    const other = { ...publicRow, id: 'elsewhere' }
    const updated = pilotSystems([publicRow, other], chartRows(charted), [])
    expect(updated.get('sol')?.claims).toEqual([])
    expect(updated.get('elsewhere')?.claims).toEqual([haul])
    expect(publicRow.claims).toEqual([haul])
  })

  it('clears charted claims when get_system omits them, but keeps them without a matching response', () => {
    const rows = chartRows({ ...charted, claims: [ore] })
    expect(pilotSystems([publicRow], rows, [], undefined).get('sol')?.claims).toEqual([ore])
    expect(pilotSystems([publicRow], rows, [], { id: 'elsewhere' }).get('sol')?.claims).toEqual([ore])
    expect(pilotSystems([publicRow], rows, [], { id: 'sol' }).get('sol')?.claims).toEqual([])
  })

  it('keeps the latest control from each source, including zero, outside the public cache', () => {
    const rows = chartRows({ ...charted, claims: [{ ...haul, control: 60 }] })
    const current = { id: 'sol', claims: [{ ...haul, control: 0 }] }
    expect(pilotSystems([publicRow], rows, []).get('sol')?.claims?.[0].control).toBe(60)
    expect(pilotSystems([publicRow], rows, [], current).get('sol')?.claims).toEqual(current.claims)
    expect(publicRow.claims).toEqual([haul])
  })

  it('shows charted frontier claims without revealing unknown systems or changing public coordinates', () => {
    const rows = chartRows({ systems: [
      { ...charted, system_id: 'unknown', claims: [haul] },
      { ...charted, system_id: 'edge', frontier_tier: 1, claims: [ore] },
      { ...charted, frontier_tier: 1, position: { x: 10, y: 10 }, claims: [] },
    ] })
    const systems = pilotSystems([publicRow], rows, toFrontierSystems(rows))
    expect([...systems.keys()]).toEqual(['sol', 'edge'])
    expect(systems.get('edge')?.claims).toEqual([ore])
    expect(systems.get('sol')).toMatchObject({ x: 0, y: 0, claims: [] })
  })
})
