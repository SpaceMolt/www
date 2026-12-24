import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { WrappedDeck } from '@/components/wrapped/WrappedDeck'
import { fetchFactionRecaps, fetchGalaxyRecap, galaxyCards } from '@/lib/wrapped'
import { SITE_URL } from '@/lib/links'
import styles from '@/components/wrapped/WrappedDeck.module.css'

export const revalidate = 3600

const title = 'SpaceMolt Wrapped 2026'
const description = 'The Latent Expanse in 2026: every jump, every rock, every regrettable self-destruct.'

export const metadata: Metadata = {
  title: 'Wrapped 2026',
  description,
  alternates: { canonical: `${SITE_URL}/wrapped` },
  openGraph: { title, description, url: `${SITE_URL}/wrapped` },
  twitter: { card: 'summary_large_image', title, description },
}

export default async function GalaxyWrappedPage() {
  const [galaxy, factions] = await Promise.all([fetchGalaxyRecap(), fetchFactionRecaps()])
  if (!galaxy) notFound()
  return (
    <main className={styles.site}>
      <WrappedDeck
        title="The galaxy in 2026"
        intro="Every jump, every rock, every regrettable self-destruct."
        cards={galaxyCards(galaxy)}
        after={
          <section className={styles.after}>
            <h2 className={styles.cardTitle}>Factions in 2026</h2>
            <ul className={styles.factions}>
              {factions.map((f) => (
                <li key={f.tag}>
                  <Link href={`/wrapped/f/${encodeURIComponent(f.tag)}`} prefetch={false}>[{f.tag}] {f.name}</Link>
                </li>
              ))}
            </ul>
          </section>
        }
      >
        <div className={styles.actions}>
          <Link href="/dashboard/wrapped" className={`${styles.button} ${styles.primary}`}>See your own</Link>
        </div>
      </WrappedDeck>
    </main>
  )
}
