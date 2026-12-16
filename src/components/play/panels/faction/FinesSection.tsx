'use client'

import { useState } from 'react'
import { useAccountStore, useCommandQuery } from '@/lib/spacemolt'
import { formatDateTime, titleCase } from '@/lib/format'
import { ActionButton } from '../../ActionButton'
import { ConfirmAction, Loading, shared, useAction } from '../../shared'
import { Pager } from './MembersSection'
import styles from './TreatiesSection.module.css'

// get_fines is newer than the pinned SDK. Read only the fields on the notice.
interface Fine {
  fine_id: string
  faction_id: string
  player_id?: string
  law: string
  system_id?: string
  credits: number
  status: string
  treaty?: {
    treaty_id: string
    version: number
    debtor: string
    evidence: string
    remedy: string
    deadline: string
    defaulted_at?: string
  }
}

interface FineRights {
  canSpend: boolean
  canReview: boolean
  canIssue: boolean
}

export function fineActions(fine: Fine, issued: boolean, rights: FineRights) {
  if (fine.status !== 'open') return []
  const amount = fine.credits.toLocaleString() + ' cr'
  if (issued) return rights.canIssue ? [{ action: 'waive_fine', label: 'Waive', message: `Close the notice for ${amount} without collecting payment?` }] : []
  const actions = []
  if (!fine.treaty || rights.canSpend) {
    const source = fine.treaty ? 'the faction treasury' : 'your wallet'
    actions.push({ action: 'pay_fine', label: 'Pay', message: `Pay ${amount} from ${source} to ${fine.faction_id}?` })
  }
  if (fine.treaty && rights.canReview) {
    actions.push({ action: 'waive_fine', label: 'Request review', message: 'Ask the crew to review its evidence? The deadline still applies.' })
  }
  return actions
}

export function FinesSection({ onChanged, ...rights }: FineRights & { onChanged: () => void }) {
  const { account } = useAccountStore()
  const { busy, run } = useAction()
  const [issued, setIssued] = useState(false)
  const [offset, setOffset] = useState(0)
  const [confirm, setConfirm] = useState('')
  const page = 1 + Math.floor(offset / 50)
  const { data, loading, error, refetch } = useCommandQuery(
    async client => (await client.query('spacemolt_faction', 'get_fines', { issued, page })).structuredContent as
      { fines: Fine[]; total: number; issued: boolean; page: number },
    [issued, page],
  )
  const settle = async (fine_id: string, action: string) => {
    setConfirm('')
    if (await run(fine_id, () => account.mutate('spacemolt_faction', action, { fine_id }), undefined, 'toast')) {
      refetch()
      onChanged()
    }
  }
  return (
    <div className={styles.section}>
      <div className={styles.actions}>
        {rights.canIssue && <ActionButton label={issued ? 'Show incoming' : 'Show issued'} size="sm" variant="secondary"
          onClick={() => { setConfirm(''); setOffset(0); setIssued(!issued) }} />}
        <ActionButton label="Refresh notices" size="sm" variant="secondary" disabled={loading} onClick={refetch} />
      </div>
      {loading ? <Loading message="Loading notices..." /> : error ? <span role="alert">{error}</span> :
        data && data.page === page && data.issued === issued && <>
          {!data.fines.length && <div className={shared.emptyState}>No notices on this page.</div>}
          {data.fines.map(f => (
            <div className={styles.row} key={f.fine_id}>
              <span className={styles.groupTitle}>{titleCase(f.status)} · {f.credits.toLocaleString()} cr · {f.treaty ? 'Faction' : 'Pilot'}</span>
              <span className={styles.meta}>
                {issued ? `To ${f.treaty?.debtor ?? f.player_id}` : `From ${f.faction_id}`} · {titleCase(f.law)} {f.system_id} · {f.fine_id}
              </span>
              {f.treaty && <span className={styles.meta}>
                Treaty {f.treaty.treaty_id} v{f.treaty.version}. {f.treaty.evidence} {f.treaty.remedy}
                {f.status === 'open' && (f.treaty.defaulted_at ? ' In default. Payment cannot reopen the agreement.' : ` Due ${formatDateTime(f.treaty.deadline)}.`)}
              </span>}
              <div className={styles.actions}>
                {fineActions(f, issued, rights).map(({ action, label, message }) => {
                  const key = action + f.fine_id
                  return confirm === key
                    ? <ConfirmAction key={key} message={message} confirmDisabled={busy !== null} onCancel={() => setConfirm('')} onConfirm={() => settle(f.fine_id, action)} />
                    : <ActionButton key={key} label={label} disabled={busy !== null} size="sm" onClick={() => setConfirm(key)} />
                })}
              </div>
            </div>
          ))}
          <Pager offset={offset} limit={50} total={data.total} onPage={value => { setConfirm(''); setOffset(value) }} />
        </>}
    </div>
  )
}
