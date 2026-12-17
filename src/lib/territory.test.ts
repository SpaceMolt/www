import { describe, expect, test } from 'bun:test'
import { territoryField, territoryFields } from './territory'

const outer = { x: -400, y: 0, police_level: 30 }
const core = { x: 400, y: 0, police_level: 100 }
const center = { x: 0, y: 0, police_level: 55 }

function includes({ rings }: ReturnType<typeof territoryField>, point: { x: number; y: number }) {
  let inside = false
  for (const ring of rings) {
    let prev = ring[ring.length - 1]
    for (const p of ring) {
      if ((p.y > point.y) !== (prev.y > point.y) &&
          point.x < p.x + (point.y - p.y) * (prev.x - p.x) / (prev.y - p.y)) inside = !inside
      prev = p
    }
  }
  return inside
}

describe('faction borders', () => {
  const north = { faction_id: 'n', faction_tag: 'N', faction_name: 'North', faction_color: '#9042f5' }
  const south = { ...north, faction_id: 's', faction_tag: 'S', faction_name: 'South' }
  const systems = [
    { id: 'gsc_0019', x: 2831, y: 4755, connections: ['arneb'], claims: [north] },
    { id: 'arneb', x: 3275, y: 4797, claims: [north] },
    { id: 'diphda', x: 2713, y: 5207, connections: ['thuban'], claims: [south] },
    { id: 'thuban', x: 3203, y: 5060, claims: [south] },
  ]

  test('an online gate joins Kochab and Miaplacidus beyond normal lane reach', () => {
    const a = { id: 'kochab', x: -1731, y: -2545, claims: [north] }
    const b = { id: 'miaplacidus', x: -1062, y: -1570, claims: [north] }
    const rival = { id: 'maplevale', x: -899, y: -1802, claims: [south] }
    const gate = { from_system: b.id, to_system: a.id, online: true }
    const map = [a, b, rival]
    const { groups } = territoryFields(map, undefined, [gate])
    expect(groups).toHaveLength(2)
    expect(groups[0].field.rings).toHaveLength(1)
    for (let i = 0; i <= 20; i++) {
      const point = { x: a.x + (b.x - a.x) * i / 20, y: a.y + (b.y - a.y) * i / 20 }
      expect(includes(groups[0].field, point)).toBe(true)
      expect(includes(groups[1].field, point)).toBe(false)
    }
    expect(includes(groups[0].field, rival)).toBe(false)
    expect(territoryFields(map, undefined, [{ ...gate, online: false }]).groups).toHaveLength(3)
    expect(territoryFields(map, s => s !== b, [gate]).groups[0].members).toEqual([a])
    expect(territoryFields([{ ...a, connections: [b.id] }, b]).groups).toHaveLength(2)
    expect(territoryFields([a, { ...b, y: -1400 }], undefined, [gate]).groups).toHaveLength(2)
  })

  test('a gate leaves intervening stars and rival claims clear', () => {
    const a = { id: 'a', x: -400, y: 0, claims: [north] }
    const b = { id: 'b', x: 400, y: 0, claims: [north] }
    const gate = { from_system: a.id, to_system: b.id, online: true }
    const blocked = territoryFields([a, b, center], undefined, [gate])
    expect(includes(blocked.groups[0].field, center)).toBe(false)
    const rivals = territoryFields([a, { ...b, claims: [south] }], undefined, [gate])
    expect(rivals.groups.some(g => includes(g.field, center))).toBe(false)
  })

  test('neighboring lanes have a clean divide even with identical faction colors', () => {
    const { groups, overlaps } = territoryFields(systems)
    expect(overlaps).toHaveLength(0)
    expect(groups).toHaveLength(2)
    for (const s of systems) {
      const owners = groups.filter(g => includes(g.field, s)).map(g => g.claim?.faction_id)
      expect(owners).toEqual([s.claims[0].faction_id])
    }
    for (let x = 2870; x <= 3170; x += 10) {
      let gap = 0
      for (let y = 4800; y <= 5060; y += 5) {
        const count = groups.filter(g => includes(g.field, { x, y })).length
        expect(count).toBeLessThan(2)
        if (!count) gap += 5
      }
      expect(gap).toBeLessThanOrEqual(40)
    }
  })

  test('an empire and a neighboring faction lane also stay separate', () => {
    const map = systems.map(s => s.claims[0] === north
      ? { ...s, claims: [], empire: 'nebula', empire_color: '#9042f5' }
      : s)
    const { groups } = territoryFields(map)
    expect(groups).toHaveLength(2)
    expect(groups[0].field.alpha.some(Boolean)).toBe(true)
    for (let y = 4800; y <= 5060; y += 5) {
      expect(groups.filter(g => includes(g.field, { x: 3040, y })).length).toBeLessThan(2)
    }
  })

  test('a shared star only permits overlap near that star', () => {
    const shared = { id: 'shared', x: 2330, y: 4930, claims: [north, south] }
    const { groups } = territoryFields([...systems, shared])
    expect(groups.filter(g => includes(g.field, shared))).toHaveLength(2)
    for (let y = 4800; y <= 5060; y += 5) {
      expect(groups.filter(g => includes(g.field, { x: 3070, y })).length).toBeLessThan(2)
    }
  })
})

describe('territory field', () => {
  test('keeps Bluerift and Goldcrest connected past unclaimed Deepwell', () => {
    const bluerift = { id: 'bluerift', x: -919, y: 1674, connections: ['goldcrest', 'deepwell'] }
    const goldcrest = { id: 'goldcrest', x: -613, y: 2169, connections: ['bluerift', 'lhs_1140', 'deepwell'] }
    const lhs = { id: 'lhs_1140', x: -973, y: 2606, connections: ['goldcrest'] }
    const deepwell = { x: -832, y: 2085 }
    const others = [deepwell, { x: -1117, y: 1773 }, { x: -325, y: 1917 }, { x: -534, y: 1263 }]
    const field = territoryField([bluerift, goldcrest, lhs], others, 'f1')
    expect(field.rings).toHaveLength(1)
    for (let i = 0; i <= 20; i++) {
      expect(includes(field, {
        x: bluerift.x + (goldcrest.x - bluerift.x) * i / 20,
        y: bluerift.y + (goldcrest.y - bluerift.y) * i / 20,
      })).toBe(true)
    }
    for (const system of others) expect(includes(field, system)).toBe(false)
  })

  test('joins neighboring systems and shades high police levels more strongly', () => {
    const field = territoryField([outer, core], [])
    expect(field.rings).toHaveLength(1)
    expect(includes(field, center)).toBe(true)
    const row = Math.floor(field.height / 2) * field.width
    const third = Math.floor(field.width / 3)
    expect(field.alpha[row + 2 * third]).toBeGreaterThan(field.alpha[row + third])
  })

  test('only bridges a shared lane and keeps an intervening system clear', () => {
    const claim = { faction_id: 'f1', faction_name: 'Haulers', faction_tag: 'HAUL', faction_color: '#67C8EA' }
    const a = { id: 'a', x: -250, y: 0, claims: [{ ...claim, control: 10 }] }
    const b = { id: 'b', x: 250, y: 0, claims: [{ ...claim, control: 90 }] }
    const nearby = [{ x: 0, y: -150 }, { x: 0, y: 150 }]
    const linked = [a, { ...b, connections: ['a'] }]
    expect(includes(territoryField([a, b], nearby, claim.faction_id), center)).toBe(false)
    const field = territoryField(linked, nearby, claim.faction_id)
    expect(includes(field, center)).toBe(true)
    const middle = Math.floor(field.height / 2) * field.width + Math.floor(field.width / 2)
    expect(field.alpha[middle - 1]).toBeLessThan(field.alpha[middle + 1])
    expect(includes(territoryField(linked, [center], claim.faction_id), center)).toBe(false)
  })

  test('keeps a neutral or hidden star outside tightly packed faction claims after smoothing', () => {
    const pair = [{ id: 'a', x: -170, y: 0, connections: ['b'] }, { id: 'b', x: 170, y: 0 }]
    const triangle = [
      { id: 'a', x: 200, y: 0, connections: ['b', 'c'] },
      { id: 'b', x: -100, y: 174, connections: ['c'] },
      { id: 'c', x: -100, y: -174 },
    ]
    for (const members of [pair, triangle]) {
      const field = territoryField(members, [center], 'f1')
      expect(includes(field, center)).toBe(false)
      for (const member of members) expect(includes(field, member)).toBe(true)
    }
  })

  test('cuts out a neutral or hidden system, even inside an empire', () => {
    const members = [outer, core, { x: 0, y: 400 }, { x: 0, y: -400 }]
    const field = territoryField(members, [center])
    expect(includes(field, center)).toBe(false)
    for (const s of members) expect(includes(field, s)).toBe(true)
  })

  test('does not claim the space between disconnected groups', () => {
    const field = territoryField([outer, { ...core, x: 2200 }], [])
    expect(field.rings).toHaveLength(2)
    expect(includes(field, { x: 1000, y: 0 })).toBe(false)
  })
})
