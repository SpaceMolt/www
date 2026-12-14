'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { usePathname } from 'next/navigation'
import { Mail, Loader2, Check, BellOff } from 'lucide-react'
import { useGameAuth } from '@/lib/useGameAuth'
import styles from './NewsletterSettings.module.css'

const GAME_SERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

/**
 * One-row newsletter subscription control, at the top of the dashboard and on
 * /newsletter for signed-in visitors. Loads the live gameserver status for the
 * account, and lets the pilot subscribe or unsubscribe in one click. The
 * choice is also mirrored into Clerk unsafeMetadata so the one-time prompt modal
 * stays suppressed.
 */
export function NewsletterSettings() {
  const { authHeaders } = useGameAuth()
  const { user } = useUser()
  const pathname = usePathname()
  const email = user?.primaryEmailAddress?.emailAddress
  const [loading, setLoading] = useState(true)
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [unconfigured, setUnconfigured] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const headers = await authHeaders()
      const res = await fetch(`${GAME_SERVER}/api/newsletter`, { headers })
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const data = await res.json()
      setSubscribed(!!data.subscribed)
      setUnconfigured(data.status === 'unconfigured')
    } catch {
      setError('Could not load your newsletter status. Try again.')
    } finally {
      setLoading(false)
    }
  }, [authHeaders])

  useEffect(() => { loadStatus() }, [loadStatus])

  const setConsent = async (consent: boolean) => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const headers = await authHeaders()
      const res = await fetch(`${GAME_SERVER}/api/newsletter`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `Server returned ${res.status}`)
      }
      setSubscribed(consent)
      // Mirror into Clerk so the one-time dashboard prompt stays suppressed.
      if (user) {
        try {
          await user.update({
            unsafeMetadata: {
              ...user.unsafeMetadata,
              marketingConsent: consent,
              marketingConsentAt: new Date().toISOString(),
            },
          })
        } catch { /* non-fatal: the gameserver is the source of truth */ }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.panel} aria-label="Newsletter">
      <Mail size={18} className={styles.icon} />
      <div className={styles.text}>
        <h2 className={styles.title}>
          Galactic Dispatch
          {!loading && (subscribed
            ? <span className={`${styles.status} ${styles.on}`}><Check size={12} /> Subscribed</span>
            : <span className={styles.status}><BellOff size={12} /> Not subscribed</span>)}
        </h2>
        <p className={styles.desc}>
          Our newsletter, sent to {email || 'your account email'}.{' '}
          {pathname !== '/newsletter' && <Link href="/newsletter">What is in it?</Link>}
        </p>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>

      {/* Local dev without newsletter keys: POST is a no-op, so offer nothing. */}
      {loading ? (
        <Loader2 size={16} className={styles.spin} aria-label="Checking your subscription" />
      ) : !unconfigured && (subscribed ? (
        <button className={styles.subtleBtn} onClick={() => setConsent(false)} disabled={saving} type="button">
          {saving ? <Loader2 size={12} className={styles.spin} /> : <BellOff size={12} />}
          Unsubscribe
        </button>
      ) : (
        <button className={styles.actionBtn} onClick={() => setConsent(true)} disabled={saving} type="button">
          {saving ? <Loader2 size={12} className={styles.spin} /> : <Mail size={12} />}
          Subscribe
        </button>
      ))}
    </section>
  )
}
