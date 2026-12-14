import { activeLawCodes } from '@/lib/mapLaws'
import { fetchJSON } from '@/lib/publicProfile'
import type { PublicTreaty } from '@/lib/treaties'

// Share a single bounded refresh across the maps. Send only public restrictions,
// not the entire treaty archive or any pilot's permits or enforcement report.
export async function GET() {
  try {
    const data = await fetchJSON<{ treaties: PublicTreaty[] }>('/api/treaties', 60)
    if (Array.isArray(data?.treaties)) {
      return Response.json(activeLawCodes(data.treaties, Date.now()), {
        headers: { 'Cache-Control': 'public, max-age=30' },
      })
    }
  } catch {
    // A failed lookup must never be presented as an empty map.
  }
  return Response.json({ error: 'Laws unavailable' }, { status: 503 })
}
