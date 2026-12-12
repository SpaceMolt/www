'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ScrollText, Swords } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { isOpen, kindLabel, treatyStatus, type PublicTreaty } from '@/lib/treaties'
import styles from './page.module.css'

const TABS = [
  { id: 'all', label: 'All', keep: () => true },
  { id: 'active', label: 'In force', keep: isOpen },
  { id: 'ended', label: 'Ended', keep: (t: PublicTreaty) => !isOpen(t) },
] as const

export function TreatyList({ treaties }: { treaties: PublicTreaty[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('all')
  const shown = treaties.filter(TABS.find(t => t.id === tab)!.keep)

  return (
    <>
      <div className={styles.tabs} role="tablist">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`${styles.tab} ${tab === t.id ? styles.tabActive : ''}`}
            onClick={() => setTab(t.id)}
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
            const Icon = t.declaration_type === 'war' ? Swords : ScrollText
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
