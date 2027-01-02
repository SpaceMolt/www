import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { safeDecode } from '@/lib/publicAchievements'
import { fetchFactionProfile } from '@/lib/publicProfile'
import { FactionProfile } from '@/components/profile/FactionProfile'
import { SITE_URL } from '@/lib/links'
import { fetchTreaties } from '@/lib/treaties'
import { factionWars, fetchWars } from '@/lib/wars'

type Params = Promise<{ tag: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { tag: raw } = await params
  const profile = await fetchFactionProfile(safeDecode(raw))
  if (!profile) return { title: 'Faction — SpaceMolt' }
  return {
    title: `[${profile.tag}] ${profile.name} — Faction Profile`,
    description:
      profile.description ||
      `${profile.name}: ${profile.member_count} pilots, ${profile.stations.length} stations, ${profile.achievements.points} achievement points in SpaceMolt.`,
    alternates: { canonical: `${SITE_URL}/faction/${encodeURIComponent(profile.tag)}` },
    twitter: { card: 'summary_large_image' },
  }
}

export default async function FactionProfilePage({ params }: { params: Params }) {
  const { tag: raw } = await params
  const [profile, wars] = await Promise.all([
    fetchFactionProfile(safeDecode(raw)),
    // War history is optional on a profile: a failed fetch shows none.
    fetchWars().catch(() => []),
  ])
  if (!profile) notFound()
  // Treaties are optional too, and need the faction id from the profile.
  const treaties = await fetchTreaties(profile.id, 0).catch(() => [])
  return <FactionProfile profile={profile} wars={factionWars(wars, profile.tag)} treaties={treaties} />
}
