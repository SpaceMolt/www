'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Download, EyeOff, Share2 } from 'lucide-react'
import { WrappedDeck } from '@/components/wrapped/WrappedDeck'
import { useWrapped } from '@/components/wrapped/useWrapped'
import { accountCards } from '@/lib/wrapped'
import { SITE_URL } from '@/lib/links'
import styles from '@/components/wrapped/WrappedDeck.module.css'

export default function MyWrappedPage() {
  const { recap, status, setShared } = useWrapped()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  if (!recap) {
    const intro =
      status === 0 ? 'Loading your year.'
        : status === 401 ? 'Sign in on the dashboard to see your recap.'
          : status === 404 ? 'There is no recap for this account. A recap needs at least 10 jumps in 2026.'
            : 'The recap did not load. Try again in a minute.'
    return (
      <WrappedDeck title="Your year in the Expanse" intro={intro} cards={[]}>
        <div className={styles.actions}>
          <Link href="/dashboard" className={styles.button}>Back to the dashboard</Link>
        </div>
      </WrappedDeck>
    )
  }

  const change = async (share: boolean) => {
    setSaving(true)
    setFailed(false)
    try {
      await setShared(share)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  const path = `/wrapped/a/${recap.share_id}`

  return (
    <WrappedDeck
      title="Your year in the Expanse"
      intro="What your fleet did in 2026. Only you can see this page."
      cards={accountCards(recap.wrapped)}
    >
      <div className={styles.actions}>
        {recap.share_id ? (
          <>
            <Link href={path} className={`${styles.button} ${styles.primary}`}>
              <Share2 size={16} aria-hidden="true" /> Open your share page
            </Link>
            <a href={`${path}/story.png`} download="spacemolt-wrapped-2026.png" className={styles.button}>
              <Download size={16} aria-hidden="true" /> Story image
            </a>
            <button type="button" className={styles.button} onClick={() => change(false)} disabled={saving}>
              <EyeOff size={16} aria-hidden="true" /> Stop sharing
            </button>
            <p className={styles.hint}>
              Anyone with this link can see it: {SITE_URL + path}. If you stop sharing, the old copy can still show for a while.
            </p>
          </>
        ) : (
          <>
            <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => change(true)} disabled={saving}>
              <Share2 size={16} aria-hidden="true" /> Create a share page
            </button>
            <p className={styles.hint}>
              The share page shows every card on this page, with the pilot names on them. It does not show your account name.
            </p>
          </>
        )}
        {failed && <p className={styles.hint} role="alert">That did not work. Try again in a minute.</p>}
      </div>
    </WrappedDeck>
  )
}
