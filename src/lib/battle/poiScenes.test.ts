import { expect, test } from 'bun:test'
import type { Poi } from '@/components/play/panels/systemMapBodies'
import { backdropScene } from './poiScenes'

const poi = (fields: Partial<Poi>): Poi => ({ id: 'p', name: 'P', type: 'station', ...fields })

test('a named relic gets its own scene by POI id', () => {
  expect(backdropScene(poi({ id: 'the_threshold', type: 'relic', class: 'megastructure' }))).toBe('the_threshold')
})

test('a body, belt, cloud or relic gets the scene for its type', () => {
  for (const type of ['planet', 'sun', 'asteroid_belt', 'ice_field', 'gas_cloud', 'nebula', 'relic']) expect(backdropScene(poi({ type }))).toBe(type)
})

test('moons, asteroids and wormholes have no scene', () => {
  for (const type of ['moon', 'asteroid', 'wormhole_entrance']) expect(backdropScene(poi({ type }))).toBeUndefined()
})

test('a station picks its scene from what the map says about its base', () => {
  expect(backdropScene(poi({ stronghold: true, station_empire: 'crimson' }))).toBe('stronghold')
  expect(backdropScene(poi({ base_id: 'frontier_station', station_empire: 'outerrim' }))).toBe('frontier')
  expect(backdropScene(poi({ base_type: 'outpost', gate_to_system: 'sol', gate_online: true }))).toBe('gate_online')
  expect(backdropScene(poi({ base_type: 'outpost', gate_to_system: 'sol' }))).toBe('gate_offline')
  expect(backdropScene(poi({ base_type: 'mobile_base', station_faction_id: 'f1' }))).toBe('mobile')
  expect(backdropScene(poi({ base_type: 'outpost', station_faction_id: 'f1' }))).toBe('outpost')
  expect(backdropScene(poi({ base_type: 'station', station_faction_id: 'f1' }))).toBe('faction')
  expect(backdropScene(poi({ station_empire: 'nebula' }))).toBe('nebula_station')
  expect(backdropScene(poi({ station_empire: 'voidborn' }))).toBe('voidborn')
  expect(backdropScene(poi({}))).toBe('outpost')
})
