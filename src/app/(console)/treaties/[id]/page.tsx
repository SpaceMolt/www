import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarClock, ListChecks, ScrollText } from 'lucide-react'
import { FactionLink } from '@/components/profile/ProfileLink'
import { TreatyComparison } from '@/components/TreatyComparison'
import { formatDateTime } from '@/lib/format'
import { ASSETS_URL, SITE_URL } from '@/lib/links'
import {
  clauseLabel,
  clauseTerms,
  fetchTreaty,
  isOpen,
  kindLabel,
  partyLabel,
  partyTag,
  treatyBlocks,
  treatyStatus,
  treatyTimeline,
} from '@/lib/treaties'
import styles from '../page.module.css'

type Params = Promise<{ id: string }>

export const revalidate = 300
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  const treaty = await fetchTreaty(id)
  if (!treaty) return { title: 'Treaty — SpaceMolt' }
  const title = `${treaty.name} — ${kindLabel(treaty)}`
  const description = `${treaty.parties.map(p => p.label).join(', ')}. ${treatyStatus(treaty)}.`
  const canonical = `${SITE_URL}/treaties/${encodeURIComponent(treaty.id)}`
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, type: 'article', url: canonical, images: [`${ASSETS_URL}/images/og-hero-crest.jpg`] },
    twitter: { card: 'summary_large_image', title, description, images: [`${ASSETS_URL}/images/og-hero-crest.jpg`] },
  }
}

export default async function TreatyPage({ params }: { params: Params }) {
  const { id } = await params
  const treaty = await fetchTreaty(id)
  if (!treaty) notFound()

  return (
    <div className="console-page">
      <header className="console-page-header">
        <Link href="/treaties" className="console-page-kicker">
          Treaties
        </Link>
        <h1 className="console-page-title">{treaty.name}</h1>
        <p className="console-page-sub">
          {treaty.parties.map((p, i) => {
            const tag = partyTag(p)
            return (
              <span key={p.faction_id}>
                {i > 0 && <span className={styles.sep}> · </span>}
                {tag ? (
                  <FactionLink tag={tag} className={styles.link}>
                    {p.label}
                  </FactionLink>
                ) : (
                  p.label
                )}
              </span>
            )
          })}
        </p>
        <p className={`${styles.status} ${isOpen(treaty) ? styles.statusOpen : ''}`}>
          <ScrollText size={12} aria-hidden /> {kindLabel(treaty)} · {treatyStatus(treaty)}
        </p>
      </header>

      <article className={styles.document}>
        <p className={styles.docKind}>{kindLabel(treaty)}</p>
        <div className={styles.docBody}>
          {treatyBlocks(treaty.rendered_text).map((b, i) => {
            switch (b.kind) {
              case 'title':
                return (
                  <h2 key={i} className={styles.docTitle}>
                    {b.text}
                  </h2>
                )
              case 'subtitle':
                return (
                  <p key={i} className={styles.docSubtitle}>
                    {b.text}
                  </p>
                )
              case 'article':
                return (
                  <p key={i}>
                    <span className={styles.docArticle}>{b.label}</span> {b.text}
                  </p>
                )
              default:
                return <p key={i}>{b.text}</p>
            }
          })}
        </div>
        <div className={styles.docSeal} aria-hidden>
          <ScrollText size={18} />
          <span>{treaty.id}</span>
        </div>
      </article>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <CalendarClock size={15} aria-hidden /> History
        </h2>
        <ol className={styles.timeline}>
          {treatyTimeline(treaty).map(e => (
            <li key={e.label}>
              <span className={styles.timelineLabel}>{e.label}</span>
              <time dateTime={e.date}>{formatDateTime(e.date)}</time>
              {e.detail && <span className={styles.timelineDetail}>{e.detail}</span>}
            </li>
          ))}
        </ol>
        {treaty.versions && <TreatyComparison key={treaty.versions.length} versions={treaty.versions} parties={treaty.parties} />}
      </section>

      {treaty.clauses.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <ListChecks size={15} aria-hidden /> Clauses
          </h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Clause</th>
                <th>Grantor</th>
                <th>Terms</th>
              </tr>
            </thead>
            <tbody>
              {treaty.clauses.map((c, i) => (
                <tr key={i}>
                  <td data-label="#">{i + 1}</td>
                  <td data-label="Clause">{clauseLabel(c.type)}</td>
                  <td data-label="Grantor">
                    {c.grantor ? partyLabel(treaty, c.grantor) : treaty.parties.length === 1 ? treaty.parties[0].label : treaty.parties.length > 2 ? 'All' : 'Both'}
                    {c.recipients?.length ? ` to ${c.recipients.map(r => partyLabel(treaty, r)).join(', ')}` : ''}
                  </td>
                  <td data-label="Terms">{clauseTerms(c, id => partyLabel(treaty, id)) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
