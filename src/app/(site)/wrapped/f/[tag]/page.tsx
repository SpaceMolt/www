import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { WrappedDeck } from '@/components/wrapped/WrappedDeck'
import { safeDecode } from '@/lib/publicAchievements'
import { bossLine, empireLine, factionCards, fetchFactionRecaps } from '@/lib/wrapped'
import { SITE_URL } from '@/lib/links'
import styles from '@/components/wrapped/WrappedDeck.module.css'

type Params = Promise<{ tag: string }>

// Cache each page on its first visit (ISR) instead of rendering on every hit.
export const revalidate = 3600
export async function generateStaticParams() {
  return []
}

async function findFaction(params: Params) {
  const tag = safeDecode((await params).tag)
  return (await fetchFactionRecaps()).find((f) => f.tag === tag)
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const f = await findFaction(params)
  if (!f) return { title: 'Wrapped 2026' }
  const url = `/wrapped/f/${encodeURIComponent(f.tag)}`
  return {
    title: `[${f.tag}] ${f.name} — Wrapped 2026`,
    description: `${empireLine(f.plays_like)}. ${bossLine(f.boss)}. The faction's year in SpaceMolt.`,
    alternates: { canonical: SITE_URL + url },
    openGraph: { images: [{ url: `${url}/og.png`, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', images: [`${url}/og.png`] },
  }
}

export default async function FactionWrappedPage({ params }: { params: Params }) {
  const f = await findFaction(params)
  if (!f) notFound()
  return (
    <main className={styles.site}>
      <WrappedDeck
        title={`[${f.tag}] ${f.name}`}
        intro={`${empireLine(f.plays_like)}. ${bossLine(f.boss)}.`}
        cards={factionCards(f)}
      >
        <div className={styles.actions}>
          <Link href={`/faction/${encodeURIComponent(f.tag)}`} className={styles.button}>Faction profile</Link>
          <Link href="/wrapped" className={styles.button}>The galaxy in 2026</Link>
        </div>
      </WrappedDeck>
    </main>
  )
}
