'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { timeAgo } from '@/lib/format'
import { fetchRecentBattles, type ProfileBattle } from '@/lib/publicProfile'
import styles from './PlayerProfile.module.css'

// Loaded in the visitor's browser, not in the page render: each profile needs
// three battle searches, and a crawler that walks the profiles would send
// thousands of them to the gameserver's database in a few minutes.
export function RecentBattles({ username }: { username: string }) {
  const [battles, setBattles] = useState<ProfileBattle[]>([])

  useEffect(() => {
    let live = true
    fetchRecentBattles(username).then((list) => live && setBattles(list))
    return () => {
      live = false
    }
  }, [username])

  if (battles.length === 0) return null

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Recent Battles</h2>
      <ul className={styles.battleList}>
        {battles.map((b) => (
          <li key={b.battle_id}>
            <Link href={`/battles/${encodeURIComponent(b.battle_id)}`} className={styles.battleRow}>
              <span className={`${styles.battleStatus} ${b.status === 'active' ? styles.battleActive : ''}`}>
                {b.status === 'active' ? 'LIVE' : (b.category || 'battle').toUpperCase()}
              </span>
              <span className={styles.battleSystem}>{b.system_name}</span>
              <span className={styles.battleMeta}>
                {b.participant_count} combatants · {b.ships_destroyed} {b.category === 'arena' ? 'knocked out' : 'destroyed'}
              </span>
              <span className={styles.battleTime}>
                {b.status === 'active' ? 'in progress' : b.ended_at ? timeAgo(b.ended_at) : ''}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
