import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('battle cinema social preview', () => {
  it('ships a per-battle opengraph-image like the battle record page', () => {
    expect(existsSync(join(import.meta.dir, 'opengraph-image.tsx'))).toBe(true)
  })

  it('does not override the per-battle image with a generic one', async () => {
    globalThis.fetch = (async () => Response.json({ battle_id: 'b', system_id: 'sol', system_name: 'Sol', status: 'ended', start_tick: 1, duration_ticks: 1, participant_count: 2, sides: [], total_damage: 0, ships_destroyed: 0 })) as unknown as typeof fetch
    const { generateMetadata } = await import('./page')
    const meta = await generateMetadata({ params: Promise.resolve({ id: 'b' }) })
    expect(meta.openGraph?.images).toBeUndefined()
    expect(meta.twitter?.images).toBeUndefined()
  })
})
