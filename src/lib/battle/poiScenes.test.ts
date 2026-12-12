import { expect, test } from 'bun:test'
import type { Poi } from '@/components/play/panels/systemMapBodies'
import { backdropOpacity, backdropScene } from './poiScenes'

const poi = (fields: Partial<Poi>): Poi => ({ id: 'p', name: 'P', type: 'station', ...fields })

test('bright stars, cloud decks and wormhole exits stay dimmer than other backdrops', () => {
  const star = (cls: string) => backdropOpacity(poi({ type: 'sun', class: cls }))
  expect(star('B1III')).toBeLessThan(star('G2V'))
  expect(star('G2V')).toBeLessThan(star('M4V'))
  expect(star('BH')).toBe(star('M4V'))
  const earth = backdropOpacity(poi({ id: 'earth', type: 'planet', class: 'terran' }))
  for (const cls of ['jovian', 'hothouse']) {
    expect(backdropOpacity(poi({ type: 'planet', class: cls }))).toBeLessThan(earth)
  }
  expect(backdropOpacity(poi({ type: 'wormhole_exit' }))).toBeLessThan(backdropOpacity(poi({ type: 'wormhole_entrance' })))
})

test('named relics keep their own artwork across empires and the frontier', () => {
  for (const id of ['the_threshold', 'the_spindle', 'blood_arena', 'old_survey_station', 'processing_nodes', 'founders_wreck']) {
    expect(backdropScene(poi({ id, type: 'relic', class: 'megastructure' }))).toBe(id)
  }
  expect(backdropScene(poi({ id: 'the_array', type: 'relic', class: 'alien_artifact' }))).toBe('the_array')
})

test('named stations take priority over generic empire and stronghold scenes', () => {
  for (const [id, station_empire] of [
    ['sol_central', 'solarian'],
    ['node_gamma_relay_station', 'voidborn'],
    ['ironhearth_station', 'crimson'],
    ['traders_rest_resort_station', 'nebula'],
    ['ramens_rest', 'outerrim'],
  ]) {
    expect(backdropScene(poi({ id, station_empire }))).toBe(id)
  }
  expect(backdropScene(poi({ id: 'nyx_nexus', stronghold: true }))).toBe('nyx_nexus')
  expect(backdropScene(poi({ id: 'constructor', stronghold: true }))).toBe('stronghold')
  expect(backdropScene(poi({ id: 'solarian', base_type: 'outpost' }))).toBe('outpost')
})

test('every other POI type gets the scene for its type', () => {
  const types = ['planet', 'moon', 'sun', 'asteroid_belt', 'asteroid', 'ice_field', 'gas_cloud', 'nebula', 'relic', 'wormhole_entrance', 'wormhole_exit', 'wormhole_collapsed']
  for (const type of types) expect(backdropScene(poi({ type }))).toBe(type)
  expect(backdropScene(poi({ type: 'toString' }))).toBeUndefined()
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
