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

  test('preserves valid control, including zero, without adding a score to legacy claims', () => {
    const weak = { ...haul, control: 0 }
    const strong = { ...ore, control: 100 }
    expect(readClaims([strong, weak, haul])).toEqual([weak, strong])
    expect(claimSummary([strong, weak])).toBe('Contested · [HAUL] (0/100) [ORE] (100/100)')
    for (const control of [null, false, '90', 0.5, -1, 101, NaN, Infinity]) {
      expect(readClaims([{ ...haul, control }])).toEqual([haul])
    }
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
    const legacy = territoryField([a, b], [c], haul.faction_id)
    expect(new Set(legacy.alpha)).toEqual(new Set([Math.round(255 * 0.62)]))
  })

  test('shades each faction independently at adjacent contested stars without moving borders', () => {
    const left = { x: -300, y: 0, claims: [{ ...haul, control: 0 }, { ...ore, control: 100 }] }
    const right = { x: 300, y: 0, claims: [{ ...ore, control: 0 }, { ...haul, control: 100 }] }
    const { groups, overlaps } = claimGroups([left, right])
    expect(overlaps).toEqual([[0, 1]])
    const [a, b] = groups.map(g => territoryField(g.members, [], g.claim.faction_id))
    const row = Math.floor(a.height / 2) * a.width
    const weak = row + Math.floor(a.width / 3), strong = row + Math.floor(2 * a.width / 3)
    expect(a.alpha[weak]).toBeGreaterThan(0)
    expect(a.alpha[weak]).toBeLessThan(a.alpha[strong])
    expect(b.alpha[strong]).toBe(a.alpha[weak])
    expect(b.alpha[weak]).toBe(a.alpha[strong])
    const both = territoryField([left, { ...right, claims: [{ ...ore, control: 100 }, right.claims[1]] }], [], haul.faction_id)
    expect(both.alpha).toEqual(a.alpha)
    expect(both.rings).toEqual(a.rings)
    const single = territoryField([left, right].map(s => ({ ...s, claims: s.claims.filter(c => c.faction_id === haul.faction_id) })), [], haul.faction_id)
    expect(single.alpha).toEqual(a.alpha)
    expect(single.rings).toEqual(a.rings)
  })

  test('includes contested systems in both continuous borders, with no separate contested region', () => {
    const left = { x: -650, y: 0, claims: [haul] }
    const shared = { x: 0, y: 0, claims: [haul, ore] }
    const right = { x: 650, y: 0, claims: [ore] }
    const { groups, overlaps } = claimGroups([left, shared, right])
    expect(groups).toEqual([{ claim: haul, members: [left, shared] }, { claim: ore, members: [shared, right] }])
    expect(overlaps).toEqual([[0, 1]])
    for (const group of groups) {
      expect(territoryField(group.members, group.claim === haul ? [right] : [left], group.claim.faction_id).rings).toHaveLength(1)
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
