import { accentFor, safeDecode } from '@/lib/publicAchievements'
import { bossLine, empireLine, fetchFactionRecaps, headlineRows } from '@/lib/wrapped'
import { renderProfileOg } from '@/lib/profileOg'

// Rendered once per faction, then served from the cache.
export const dynamic = 'force-static'
export const revalidate = 3600
export async function generateStaticParams() {
  return []
}

export async function GET(_req: Request, { params }: { params: Promise<{ tag: string }> }) {
  const tag = safeDecode((await params).tag)
  const f = (await fetchFactionRecaps()).find((x) => x.tag === tag)
  if (!f) return new Response('Not found', { status: 404 })
  return renderProfileOg({
    kicker: 'WRAPPED 2026',
    name: `[${f.tag}] ${f.name}`,
    meta: `${empireLine(f.plays_like)} · ${bossLine(f.boss)}`,
    accent: accentFor(f.plays_like),
    stats: headlineRows(f.stats).map(([label, value]) => ({ label, value })),
  })
}
