'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fetchPlayerLocation, type PublicPlayerLocation } from '@/lib/publicProfile'
import styles from './PlayerProfile.module.css'

// Loaded in the visitor's browser, not in the page render: the game server
// gives a pilot's position only to a browser that passed its check.
export function LastKnownPosition({ username }: { username: string }) {
  const [location, setLocation] = useState<PublicPlayerLocation | null>()

  useEffect(() => {
    let live = true
    fetchPlayerLocation(username).then(
      (found) => live && setLocation(found),
      () => live && setLocation(null),
    )
    return () => {
      live = false
    }
  }, [username])

  if (!location) {
    return (
      <div className={styles.cardBody}>
        <p className={styles.cardMuted}>{location === undefined ? 'Locating…' : 'Position unknown'}</p>
      </div>
    )
  }
  return (
    <div className={styles.cardBody}>
      <p className={styles.cardMain}>
        <Link href={`/map?system=${encodeURIComponent(location.system_id)}`} className={styles.inlineLink}>
          {location.system_name}
        </Link>
      </p>
      {location.docked_station_id && (
        <p className={styles.cardSub}>
          Docked at{' '}
          <Link href={`/stations/${encodeURIComponent(location.docked_station_id)}`} className={styles.inlineLink}>
            {location.docked_station_name}
          </Link>
        </p>
      )}
    </div>
  )
}
