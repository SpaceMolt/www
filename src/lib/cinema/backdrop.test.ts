import { expect, test } from 'bun:test'
import * as THREE from 'three'
import type { Poi } from '@/components/play/panels/systemMapBodies'
import { fetchBattlePoi } from '../battle/fetchBattlePoi'
import { buildBackdrop, cinemaWorld } from './backdrop'
import type { CinemaShip } from './types'

test('old and redacted battle logs do not need a public map entry', async () => {
  const signal = new AbortController().signal
  const record = { battle_id: 'old', system_id: 'sol' }
  expect(await fetchBattlePoi(record, signal)).toBeUndefined()
  expect(await fetchBattlePoi({ ...record, origin_poi_type: 'planet' }, signal))
    .toEqual({ id: 'old', type: 'planet', name: '' })
})

test('the tactical and cinematic worlds agree on special cases', () => {
  const world = (id: string, cls: string) => cinemaWorld({ id, class: cls, type: 'planet', name: id })
  expect(world('saturn', 'jovian').ring).toBeTrue()
  expect(world('uranus', 'ice_giant').ring).toBeTrue()
  expect(world('neptune', 'ice_giant').ring).toBeFalse()
  expect(world('earth', 'terran').style).toBe('EARTH')
  expect(world('other', 'terran').style).toBe('TERRAN')
})

test('sky geometry stays within the former sky, planet and atmosphere budget', () => {
  const build = (poi?: Poi, arena = false, ships: CinemaShip[] = []) => {
    const cleanups: (() => void)[] = []
    const sky = buildBackdrop({ poi, arena, ships }, () => .5, cleanups)
    let triangles = 0, draws = 0
    sky.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      const geometry = node.geometry
      triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3 *
        (node instanceof THREE.InstancedMesh ? node.count : 1)
      draws++
      geometry.dispose()
      node.material.dispose()
      if (node instanceof THREE.InstancedMesh) node.dispose()
    })
    cleanups.forEach(dispose => dispose())
    expect(triangles).toBeLessThanOrEqual(2*(32*19 + 72*47 + 64*31))
    expect(draws).toBeLessThanOrEqual(3)
    return draws
  }
  const saturn = { id: 'saturn', name: 'Saturn', type: 'planet' }
  expect(build()).toBe(2)
  expect(build(saturn)).toBe(3)
  expect(build({ id: 'hole', name: 'Hole', type: 'sun', class: 'BH' })).toBe(3)
  expect(build({ id: 'sol_star', name: 'Sol', type: 'sun' })).toBe(2)
  expect(build({ id: 'exit', name: 'Exit', type: 'wormhole_exit' })).toBe(2)
  // World-space models never get a second copy projected into the sky.
  expect(build({ id: 'sol_central', name: 'Station', type: 'station' })).toBe(1)
  expect(build({ id: 'the_threshold', name: 'Threshold', type: 'relic' })).toBe(1)
  expect(build(saturn, true)).toBe(1)
  expect(build({ id: 'belt', name: 'Belt', type: 'asteroid_belt' })).toBe(3)
  expect(build({ id: 'sol_central', name: 'Station', type: 'station' }, false, [{ kind: 'station' } as CinemaShip])).toBe(2)
})
