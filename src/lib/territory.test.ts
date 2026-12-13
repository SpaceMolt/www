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
  test('joins neighboring systems and shades high police levels more strongly', () => {
    const field = territoryField([outer, core], [])
    expect(field.rings).toHaveLength(1)
    expect(includes(field, center)).toBe(true)
    const row = Math.floor(field.height / 2) * field.width
    const third = Math.floor(field.width / 3)
    expect(field.alpha[row + 2 * third]).toBeGreaterThan(field.alpha[row + third])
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
