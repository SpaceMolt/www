'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { Heart, Loader2, Check, Unlink } from 'lucide-react'
import { useGameAuth } from '@/lib/useGameAuth'
import styles from './NewsletterSettings.module.css'

const GAME_SERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

interface PatreonStatus {
  available: boolean
  connected: boolean
  supporter: boolean
  authorize_url?: string
}

/**
 * One-row Patreon link control on the dashboard. Patreon sends the owner back
 * to this page with a code, which the gameserver trades for the membership.
 */
export function PatreonSettings() {
  const { authHeaders, isLoaded } = useGameAuth()
  const [status, setStatus] = useState<PatreonStatus | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [linkFailed, setLinkFailed] = useState(false)

  const request = useCallback(async (method: string, body?: object) => {
    setBusy(true)
    setError(null)
    try {
      const headers = await authHeaders()
      const res = await fetch(`${GAME_SERVER}/api/patreon`, {
        method,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || `Server returned ${res.status}`)
      setStatus(data)
      return data as PatreonStatus
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
      return null
    } finally {
      setBusy(false)
    }
  }, [authHeaders])

  useEffect(() => {
    if (!isLoaded) return
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    // Patreon returns code and state, or error and state if the owner declined.
    if (state) {
      for (const key of ['code', 'state', 'error']) url.searchParams.delete(key)
      window.history.replaceState(null, '', url)
    }
    if (code && state) {
      request('POST', { code, state }).then((ok) => setLinkFailed(!ok))
    } else {
      request('GET')
    }
  }, [isLoaded, request])

  const connect = async () => {
    // The link is valid for an hour, so get a new one at the click.
    const fresh = await request('GET')
    if (fresh?.authorize_url) window.location.assign(fresh.authorize_url)
  }

  const disconnect = () => {
    if (confirm('Disconnect Patreon? Your limit goes back to 200 logged-in characters.')) request('DELETE')
  }

  // Nothing to offer while the gameserver has no Patreon keys, but a failed
  // link must say so.
  if (!status?.available && !linkFailed) return null

  return (
    <section className={styles.panel} aria-label="Patreon">
      <Heart size={18} className={styles.icon} />
      <div className={styles.text}>
        <h2 className={styles.title}>
          Patreon
          {status?.supporter
            ? <span className={`${styles.status} ${styles.on}`}><Check size={12} /> Supporter</span>
            : <span className={styles.status}>{status?.connected ? 'Connected, no paid membership' : 'Not connected'}</span>}
        </h2>
        <p className={styles.desc}>
          Supporters can have 300 characters logged in at once from January 15.{' '}
          <Link href="/docs/accounts#connect-patreon">How it works</Link>
        </p>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>

      {status?.connected ? (
        <button className={styles.subtleBtn} onClick={disconnect} disabled={busy} type="button">
          {busy ? <Loader2 size={12} className={styles.spin} /> : <Unlink size={12} />}
          Disconnect
        </button>
      ) : (
        <button className={styles.actionBtn} onClick={connect} disabled={busy} type="button">
          {busy ? <Loader2 size={12} className={styles.spin} /> : <Heart size={12} />}
          Connect Patreon
        </button>
      )}
    </section>
  )
}
