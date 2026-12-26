import { afterEach, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import PlayerProfilePage from './page'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('rendering a profile page sends no battle searches to the gameserver', async () => {
  const paths: string[] = []
  globalThis.fetch = (async (input: string | URL | Request) => {
    paths.push(new URL(String(input)).pathname)
    return Response.json({
      username: 'Pilot', empire: 'solarian', created_at: '2026-01-01T00:00:00Z', online: false,
      stats: {}, ranks: [], achievements: { earned: 0, total: 0, points: 0 }, battles: [],
    })
  }) as unknown as typeof fetch
  renderToStaticMarkup(await PlayerProfilePage({ params: Promise.resolve({ name: 'Pilot' }) }))
  expect(paths).toEqual(['/api/players/Pilot'])
})
