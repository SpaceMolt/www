import { describe, it, expect } from 'bun:test'
import { EMPIRE_NAMES, toFrontierSystems, toMapSystemData } from './GalaxyPanel'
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
