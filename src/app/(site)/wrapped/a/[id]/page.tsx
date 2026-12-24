import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { WrappedDeck } from '@/components/wrapped/WrappedDeck'
import { accountCards, bossLine, empireLine, fetchSharedRecap } from '@/lib/wrapped'
import styles from '@/components/wrapped/WrappedDeck.module.css'

type Params = Promise<{ id: string }>

// Cache each page on its first visit (ISR) instead of rendering on every hit.
export const revalidate = 3600
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  const recap = await fetchSharedRecap(id)
  if (!recap) return { title: 'Wrapped 2026' }
  return {
    title: `${empireLine(recap.plays_like)} — Wrapped 2026`,
    description: `${bossLine(recap.boss)}. See this fleet's year in SpaceMolt.`,
    // A share link is for the people who get it, not for search results.
    robots: { index: false },
    openGraph: { images: [{ url: `/wrapped/a/${id}/og.png`, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', images: [`/wrapped/a/${id}/og.png`] },
  }
}

export default async function SharedWrappedPage({ params }: { params: Params }) {
  const recap = await fetchSharedRecap((await params).id)
  if (!recap) notFound()
  return (
    <main className={styles.site}>
      <WrappedDeck
        title={empireLine(recap.plays_like)}
        intro={`${bossLine(recap.boss)}. One fleet's year in the Latent Expanse.`}
        cards={accountCards(recap)}
      >
        <div className={styles.actions}>
          <Link href="/dashboard/wrapped" className={`${styles.button} ${styles.primary}`}>See your own</Link>
          <Link href="/wrapped" className={styles.button}>The galaxy in 2026</Link>
        </div>
      </WrappedDeck>
    </main>
  )
}
