import { describe, expect, test } from 'bun:test'
import { territoryField } from './territory'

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

describe('territory field', () => {
  test('keeps Bluerift and Goldcrest connected past unclaimed Deepwell', () => {
    const bluerift = { id: 'bluerift', x: -919, y: 1674, connections: ['goldcrest', 'deepwell'] }
    const goldcrest = { id: 'goldcrest', x: -613, y: 2169, connections: ['bluerift', 'lhs_1140', 'deepwell'] }
    const lhs = { id: 'lhs_1140', x: -973, y: 2606, connections: ['goldcrest'] }
    const deepwell = { x: -832, y: 2085 }
    const others = [deepwell, { x: -1117, y: 1773 }, { x: -325, y: 1917 }, { x: -534, y: 1263 }]
    const field = territoryField([bluerift, goldcrest, lhs], others, false)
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
    const a = { id: 'a', x: -250, y: 0 }
    const b = { id: 'b', x: 250, y: 0 }
    const nearby = [{ x: 0, y: -150 }, { x: 0, y: 150 }]
    const linked = [a, { ...b, connections: ['a'] }]
    expect(includes(territoryField([a, b], nearby, false), center)).toBe(false)
    expect(includes(territoryField(linked, nearby, false), center)).toBe(true)
    expect(includes(territoryField(linked, [center], false), center)).toBe(false)
  })

  test('keeps a neutral or hidden star outside tightly packed faction claims after smoothing', () => {
    const pair = [{ id: 'a', x: -170, y: 0, connections: ['b'] }, { id: 'b', x: 170, y: 0 }]
    const triangle = [
      { id: 'a', x: 200, y: 0, connections: ['b', 'c'] },
      { id: 'b', x: -100, y: 174, connections: ['c'] },
      { id: 'c', x: -100, y: -174 },
    ]
    for (const members of [pair, triangle]) {
      const field = territoryField(members, [center], false)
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
