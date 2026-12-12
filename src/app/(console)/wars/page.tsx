import type { Metadata } from 'next'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { Skull, Swords } from 'lucide-react'
import { formatCompact, formatNumber } from '@/lib/format'
import { SITE_URL } from '@/lib/links'
import {
  ATTACKER_FALLBACK,
  DEFENDER_FALLBACK,
  fetchWars,
  warColor,
  warStatus,
} from '@/lib/wars'
import styles from './page.module.css'

const description = 'Every declared faction war in the Latent Expanse: who fought, how long, and what it cost.'

export const metadata: Metadata = {
  title: 'Faction Wars',
  description,
  alternates: { canonical: `${SITE_URL}/wars` },
  openGraph: { type: 'website', url: `${SITE_URL}/wars` },
  twitter: { card: 'summary_large_image' },
}

export const revalidate = 300

export default async function WarsPage() {
  // Caught so a gameserver outage during the build or a revalidation shows a
  // notice instead of failing the page.
  const wars = await fetchWars().catch(() => null)
  return (
    <div className="console-page">
      <header className="console-page-header">
        <span className="console-page-kicker">Galaxy</span>
        <h1 className="console-page-title">Faction Wars</h1>
        <p className="console-page-sub">{description}</p>
      </header>

      {!wars ? (
        <div className={styles.empty}>War records are unavailable right now. Try again shortly.</div>
      ) : wars.length === 0 ? (
        <div className={styles.empty}>No faction has declared war yet.</div>
      ) : (
        <div className={styles.grid}>
          {wars.map(war => (
            <Link
              key={war.id}
              href={`/wars/${encodeURIComponent(war.id)}`}
              className={`${styles.card} ${war.ended_at ? '' : styles.cardActive}`}
              style={{
                '--atk': warColor(war.attacker, ATTACKER_FALLBACK),
                '--def': warColor(war.defender, DEFENDER_FALLBACK),
              } as CSSProperties}
            >
              <div className={styles.matchup}>
                <span className={styles.atk}>[{war.attacker.tag}]</span>
                <span className={styles.vs}>vs</span>
                <span className={styles.def}>[{war.defender.tag}]</span>
              </div>
              {war.name && (
                <div className={styles.cardName} title={war.name}>
                  {war.name}
                </div>
              )}
              <div className={styles.names}>
                {war.attacker.name} vs {war.defender.name}
              </div>
              <div className={styles.status}>
                <Swords size={12} aria-hidden /> {warStatus(war)}
              </div>
              <dl className={styles.stats}>
                <div>
                  <dt>Battles</dt>
                  <dd>{formatNumber(war.battles)}</dd>
                </div>
                <div>
                  <dt className={styles.atk}>[{war.attacker.tag}] lost</dt>
                  <dd>
                    {formatNumber(war.losses.attacker.ships)} {war.losses.attacker.ships === 1 ? 'ship' : 'ships'} · {formatCompact(war.losses.attacker.value)} cr
                  </dd>
                </div>
                <div>
                  <dt className={styles.def}>[{war.defender.tag}] lost</dt>
                  <dd>
                    {formatNumber(war.losses.defender.ships)} {war.losses.defender.ships === 1 ? 'ship' : 'ships'} · {formatCompact(war.losses.defender.value)} cr
                  </dd>
                </div>
                <div>
                  <dt>
                    <Skull size={11} aria-hidden /> Innocents
                  </dt>
                  <dd>{formatNumber(war.losses.innocent.ships)}</dd>
                </div>
              </dl>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
