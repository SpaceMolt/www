import { fetchSharedRecap, bossLine, empireLine, headlineRows } from '@/lib/wrapped'
import { accentFor } from '@/lib/publicAchievements'
import { renderProfileOg } from '@/lib/profileOg'
import { renderWrappedStory } from '@/lib/wrappedStory'

// Rendered once per share page, then served from the cache.
export const dynamic = 'force-static'
export const revalidate = 3600
export async function generateStaticParams() {
  return []
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; image: string }> }) {
  const { id, image } = await params
  const recap = image === 'og.png' || image === 'story.png' ? await fetchSharedRecap(id) : null
  if (!recap) return new Response('Not found', { status: 404 })
  const card = {
    kicker: 'WRAPPED 2026',
    name: empireLine(recap.plays_like),
    meta: bossLine(recap.boss),
    accent: accentFor(recap.plays_like),
    stats: headlineRows(recap.stats).map(([label, value]) => ({ label, value })),
  }
  return image === 'og.png' ? renderProfileOg(card) : renderWrappedStory(card)
}
