import { expect, test } from 'bun:test'
import { buildShipAppearances } from './appearance'
import { resolveStationAppearance } from './station-appearance'

test('identified stations use construction identity; player and unrecognized bases stay generic', () => {
  expect(resolveStationAppearance('sable_port_station').empire).toBe('pirate')
  expect(resolveStationAppearance('central_nexus').empire).toBe('voidborn')
  for (const id of ['b495c6003fc83e18f6d8cecbe6929133', 'solarian_player_base', '']) {
    const appearance = resolveStationAppearance(id)
    expect(appearance.empire).toBe('neutral')
    expect(appearance.family).toBe('station')
    expect(appearance.length).toBeGreaterThan(35)
  }
})

test('mobile bases keep their own shipyard while a regular ship cannot replace a station', () => {
  const models = buildShipAppearances([
    {id:'siege_foundry', class:'Mobile Base', faction:'crimson', scale:5},
    {id:'mace', class:'Cruiser', faction:'crimson'},
  ])
  const mobile = resolveStationAppearance('fleet_base', undefined, models.siege_foundry)
  expect(mobile.family).toBe('station')
  expect(mobile.mobileHull).toBe('capital')
  expect(mobile.hullEmpire).toBe('crimson')
  expect(resolveStationAppearance('fleet_base', undefined, models.mace).empire).toBe('neutral')
})
