import { expect, mock, spyOn, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as bindings from '@/lib/spacemolt'
import { roleCan, useStationServices } from './useGates'

const info = {
  roles: [
    { id: 'leader', name: 'Leader', permissions: { invite: true, manage_treasury: true } },
    { id: 'member', name: 'Member', permissions: { invite: false } },
  ],
} as unknown as Parameters<typeof roleCan>[0]

test('reads the permission from the role named by faction_rank', () => {
  expect(roleCan(info, 'leader', 'manage_treasury')).toBe(true)
  expect(roleCan(info, 'member', 'invite')).toBe(false)
  expect(roleCan(info, 'member', 'manage_treasury')).toBe(false)
  expect(roleCan(info, 'Member', 'invite')).toBe(false)
})

test('an unknown role allows, so the server decides', () => {
  expect(roleCan(info, 'custom_role_x', 'kick')).toBe(true)
})

// MLM-56354 built a Reclamation Dock, and /play did not offer Scrap: the directory was older than the dock.
test('a service built after the station directory loaded counts', () => {
  const Services = () => createElement('p', null, useStationServices().join())
  const base = { base: { id: 'my_station' }, services: ['market', 'salvage_yard'] }
  try {
    spyOn(bindings, 'useLocationState').mockReturnValue({ docked_at: 'my_station' } as never)
    spyOn(bindings, 'useStations').mockReturnValue({ data: [{ base_id: 'my_station', services: ['market'] }], error: null } as never)
    const query = spyOn(bindings, 'useCommandQuery').mockImplementation(((_run: unknown, _deps: unknown, options?: { enabled?: boolean }) => (
      { data: options?.enabled === false ? undefined : base }
    )) as never)
    expect(renderToStaticMarkup(createElement(Services))).toBe('<p>market,salvage_yard</p>')
    query.mockReturnValue({ data: undefined } as never)
    expect(renderToStaticMarkup(createElement(Services))).toBe('<p>market</p>')
  } finally {
    mock.restore()
  }
})
