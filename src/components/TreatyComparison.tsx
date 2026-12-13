'use client'

import { useState } from 'react'
import { treatyDiff, type Version } from '@/lib/treatyDiff'
import type { TreatyParty } from '@/lib/treaties'
import styles from './TreatyComparison.module.css'

interface Props {
  versions: Version[]
  parties: TreatyParty[]
  amendment?: Version
}

export function TreatyComparison({ versions, parties, amendment }: Props) {
  const history = versions.filter(v => v.signed_at)
  if (amendment) history.push(amendment)
  const [to, setTo] = useState(history.length - 1)
  const [from, setFrom] = useState(to - 1)
  if (history.length < 2) return null

  const labels = new Map(parties.map(p => [p.faction_id, p.label]))
  for (const v of history) {
    for (const p of [...(v.added ?? []), ...(v.left ?? [])]) labels.set(p.faction_id, p.label)
  }
  const { changes, added, removed } = treatyDiff(history, from, to, id => labels.get(id) ?? id)
  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        <strong>Compare versions</strong>
        <label>From
          <select value={from} onChange={e => setFrom(Number(e.target.value))}>
            {history.slice(0, to).map((v, i) => <option key={v.version} value={i}>v{v.version}</option>)}
          </select>
        </label>
        <label>To
          <select value={to} onChange={e => {
            const next = Number(e.target.value)
            setTo(next)
            setFrom(Math.min(from, next - 1))
          }}>
            {history.slice(1).map((v, i) => (
              <option key={v.version} value={i + 1}>v{v.version}{!v.signed_at && ' (pending)'}</option>
            ))}
          </select>
        </label>
      </div>
      <div aria-live="polite">
        {changes.map(({ field, before, after }) => (
          <div className={styles.change} key={field}>
            <strong>{field}</strong>
            <div><b className={styles.old}>Before</b>{before || 'None'}</div>
            <div><b className={styles.new}>After</b>{after || 'None'}</div>
          </div>
        ))}
        {removed.map((term, i) => <div className={styles.change} key={`r${i}`}><b className={styles.old}>Removed</b>{term}</div>)}
        {added.map((term, i) => <div className={styles.change} key={`a${i}`}><b className={styles.new}>Added</b>{term}</div>)}
        {!changes.length && !added.length && !removed.length && <div className={styles.change}>No visible changes.</div>}
      </div>
    </div>
  )
}
