'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Megaphone, ScrollText, Swords } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { isOpen, kindLabel, treatyStatus, type PublicTreaty } from '@/lib/treaties'
import styles from './page.module.css'

const TABS = [
  { id: 'all', label: 'All', keep: () => true },
  { id: 'active', label: 'In force', keep: isOpen },
  { id: 'ended', label: 'Ended', keep: (t: PublicTreaty) => !isOpen(t) },
] as const

export function TreatyList({ treaties }: { treaties: PublicTreaty[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0])
  const shown = treaties.filter(tab.keep)

  return (
    <>
      <div className={styles.tabs}>
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t}
            className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`}
            onClick={() => setTab(t)}
          >
            {t.label} <span className={styles.tabCount}>{treaties.filter(t.keep).length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={styles.empty}>No treaties here.</div>
      ) : (
        <ul className={styles.list}>
          {shown.map(t => {
            const Icon = t.declaration_type === 'war' ? Swords : t.declaration_type === 'proclamation' ? Megaphone : ScrollText
            return (
              <li key={t.id}>
                <Link
                  href={`/treaties/${encodeURIComponent(t.id)}`}
                  className={`${styles.row} ${isOpen(t) ? styles.rowOpen : ''}`}
                >
                  <span className={styles.kind}>
                    <Icon size={12} aria-hidden /> {kindLabel(t)}
                  </span>
                  <span className={styles.name}>{t.name}</span>
                  <span className={styles.parties}>{t.parties.map(p => p.label).join(' · ')}</span>
                  <span className={styles.status}>{treatyStatus(t)}</span>
                  <span className={styles.date}>{t.signed_at ? formatDate(t.signed_at) : '—'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
