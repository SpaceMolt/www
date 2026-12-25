import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { StationTerms } from './StationDetails'

test('services short of upkeep show their condition, and say when they are offline', () => {
  const data = {
    base: { contraband_mode: 'default' },
    services: ['market'],
    degraded_services: { market: 'Orders pile up.', refuel: 'The seals are going.' },
  } as unknown as Parameters<typeof StationTerms>[0]['data']
  const html = renderToStaticMarkup(<StationTerms data={data} />)
  expect(html).toContain('Market: short of upkeep. Orders pile up.')
  expect(html).toContain('Refuel (offline): short of upkeep. The seals are going.')
})
