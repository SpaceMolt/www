'use client'

import { useState } from 'react'
import { Flag } from 'lucide-react'
import { errorMessage } from './play/shared/errorMessage'
import styles from './ReportButton.module.css'

/** Flag icon that asks for an optional reason, then calls `send` and shows its reply or error inline. */
export function ReportButton({ send }: { send: (reason: string) => Promise<string> }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ text: string; error?: boolean } | null>(null)

  async function submit() {
    setBusy(true)
    try {
      setResult({ text: await send(reason.trim()) })
      setOpen(false)
      setReason('')
    } catch (err) {
      setResult({ text: errorMessage(err), error: true })
    } finally {
      setBusy(false)
    }
  }

  if (result && !open) {
    return <span className={result.error ? styles.error : styles.done}>{result.text}</span>
  }
  if (!open) {
    return (
      <span className={styles.report}>
        <button type="button" className={styles.flag} onClick={() => setOpen(true)} title="Report" aria-label="Report">
          <Flag size={12} />
        </button>
      </span>
    )
  }
  return (
    <span className={styles.prompt}>
      <input
        className={styles.input}
        placeholder="Reason (optional)"
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') void submit() }}
        autoFocus
      />
      <button type="button" className={styles.btn} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
      <button type="button" className={styles.btn} onClick={() => void submit()} disabled={busy}>Report</button>
    </span>
  )
}

const GAME_SERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

/**
 * Runs report_post / report_message as one of the signed-in user's players, from pages with no game socket.
 * ponytail: needs a gameserver Clerk route POST /api/player/{id}/report that forwards to the command.
 */
export async function reportAsPlayer(
  authHeaders: () => Promise<Record<string, string>>,
  playerId: string,
  params: { command: 'report_post'; post_id: string; reason: string } | { command: 'report_message'; message_id: string; reason: string },
): Promise<string> {
  const res = await fetch(`${GAME_SERVER}/api/player/${playerId}/report`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, reason: params.reason || undefined }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || `Server returned ${res.status}`)
  return data?.message || 'Reported'
}
