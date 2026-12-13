import { describe, expect, test } from 'bun:test'
import { claimSummary, readClaims } from './factionClaims'
import { claimGroups, territoryField } from './territory'

const haul = { faction_id: 'f1', faction_tag: 'HAUL', faction_name: 'Haulers Union', faction_color: '#67C8EA' }
const ore = { faction_id: 'f2', faction_tag: 'ORE', faction_name: 'Ore Cooperative', faction_color: '#E9AA56' }

describe('faction claims', () => {
  test('old maps, empty arrays and malformed rows add nothing', () => {
    for (const raw of [undefined, null, {}, [], [null, {}, { ...haul, faction_id: '' }, { ...ore, faction_color: 'url(bad)' }]]) {
      expect(readClaims(raw)).toEqual([])
      expect(claimSummary(raw)).toBe('')
    }
    expect(claimGroups([{ x: 0, y: 0 }, { x: 400, y: 0, claims: [] }]).groups).toEqual([])
  })

  test('keeps one row per stable ID, even if tags or colors match', () => {
    const other = { ...haul, faction_id: 'f3' }
    expect(readClaims([other, haul, haul])).toEqual([haul, other])
    expect(claimSummary([haul, haul])).toBe('Claimed by [HAUL]')
    expect(claimSummary([ore, haul])).toBe('Contested · [HAUL] [ORE]')
  })

  test('matches adjacent overlaps by ID independently of claim order, police levels and extra fields', () => {
    const a = { x: 0, y: 0, police_level: 100, claims: readClaims([ore, haul]) }
    const b = { x: 600, y: 0, police_level: 0, claims: readClaims([{ ...haul, strength: 10 }, ore]) }
    const c = { x: 900, y: 0, police_level: 0, claims: [haul] }
    const distant = { ...c, x: 5000 }
    const { groups, overlaps } = claimGroups([a, b, c, distant])
    expect(groups.map(g => g.members)).toEqual([[a, b, c], [distant], [a, b]])
    expect(overlaps).toEqual([[0, 2]])
    expect(claimGroups([a, b, c], s => s === c)).toEqual({ groups: [{ claim: haul, members: [c] }], overlaps: [] })
    expect(territoryField([a, b], [c], false).alpha.some(Boolean)).toBe(false)
  })

  test('includes contested systems in both continuous borders, with no separate contested region', () => {
    const left = { x: -650, y: 0, claims: [haul] }
    const shared = { x: 0, y: 0, claims: [haul, ore] }
    const right = { x: 650, y: 0, claims: [ore] }
    const { groups, overlaps } = claimGroups([left, shared, right])
    expect(groups).toEqual([{ claim: haul, members: [left, shared] }, { claim: ore, members: [shared, right] }])
    expect(overlaps).toEqual([[0, 1]])
    for (const group of groups) {
      expect(territoryField(group.members, group.claim === haul ? [right] : [left], false).rings).toHaveLength(1)
    }
    expect(claimGroups([left, shared, right], s => s !== shared).overlaps).toEqual([])
  })

  test('draws three-way stripes last and keeps distant overlaps independent', () => {
    const third = { ...ore, faction_id: 'f3', faction_tag: 'ICE' }
    const systems = [
      { x: 0, y: 0, claims: [third, ore, haul] },
      { x: 500, y: 0, claims: [haul, ore] },
      { x: 5000, y: 0, claims: [ore, haul] },
    ]
    const { groups, overlaps } = claimGroups(systems)
    expect(overlaps.map(ids => ids.map(i => groups[i].claim.faction_id))).toEqual([
      ['f1', 'f2'], ['f1', 'f2'], ['f1', 'f2', 'f3'],
    ])
  })
})
