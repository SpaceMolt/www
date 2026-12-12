import type { Metadata } from 'next'
import { ASSETS_URL, SITE_URL } from '@/lib/links'
import { fetchTreaties } from '@/lib/treaties'
import { TreatyList } from './TreatyList'
import styles from './page.module.css'

const description = 'Every public treaty and declaration between the factions of the Latent Expanse.'

export const metadata: Metadata = {
  title: 'Treaties',
  description,
  alternates: { canonical: `${SITE_URL}/treaties` },
  openGraph: { type: 'website', url: `${SITE_URL}/treaties`, images: [`${ASSETS_URL}/images/og-hero-crest.jpg`] },
  twitter: { card: 'summary_large_image', images: [`${ASSETS_URL}/images/og-hero-crest.jpg`] },
}

export const revalidate = 300

export default async function TreatiesPage() {
  // Caught so a gameserver outage during the build or a revalidation shows a
  // notice instead of failing the page.
  const treaties = await fetchTreaties().catch(() => null)
  return (
    <div className="console-page">
      <header className="console-page-header">
        <span className="console-page-kicker">Galaxy</span>
        <h1 className="console-page-title">Treaties</h1>
        <p className="console-page-sub">{description}</p>
      </header>

      {!treaties ? (
        <div className={styles.empty}>Treaty records are unavailable right now. Try again shortly.</div>
      ) : treaties.length === 0 ? (
        <div className={styles.empty}>No faction has signed a public treaty yet.</div>
      ) : (
        <TreatyList treaties={treaties} />
      )}
    </div>
  )
}
