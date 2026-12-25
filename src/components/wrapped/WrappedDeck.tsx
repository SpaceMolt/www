import Link from 'next/link'
import type { ReactNode } from 'react'
import { EMPIRE_ACCENT } from '@/lib/publicAchievements'
import type { WrappedCard } from '@/lib/wrapped'
import styles from './WrappedDeck.module.css'

/** The Wrapped 2026 layout: a title block, an optional action row, and the cards. */
export function WrappedDeck({
  title,
  intro,
  cards,
  after,
  children,
}: {
  title: string
  intro: string
  cards: WrappedCard[]
  /** Shown below the cards. */
  after?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.year} aria-hidden="true">2026</p>
        <p className={styles.kicker}>SpaceMolt Wrapped 2026</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.intro}>{intro}</p>
        {children}
      </header>
      <div className={styles.grid}>
        {cards.map((c) => (
          <section
            key={c.kicker}
            className={styles.card}
            style={c.accent ? ({ '--card-accent': EMPIRE_ACCENT[c.accent] } as React.CSSProperties) : undefined}
          >
            <p className={styles.kicker}>{c.kicker}</p>
            <h2 className={styles.cardTitle}>{c.title}</h2>
            {c.quote && <blockquote className={styles.quote}>{c.quote}</blockquote>}
            {!!c.rows?.length && (
              <dl className={styles.rows}>
                {c.rows.map(([label, value, href]) => (
                  <div key={label + (href ?? value)} className={styles.row}>
                    <dt>{label}</dt>
                    <dd>{href ? <Link href={href} prefetch={false}>{value}</Link> : value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {c.text && <p className={styles.text}>{c.text}</p>}
          </section>
        ))}
      </div>
      {after}
      <p className={styles.note}>
        Frozen at the end of December 2026. Some game systems started during the year, so their cards cover a part of it.
      </p>
    </div>
  )
}
