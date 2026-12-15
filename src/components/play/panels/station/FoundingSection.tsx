'use client'

import { useState } from 'react'
import { Flag, Tent, Loader2, RefreshCw } from 'lucide-react'
import { useAccountStore, useCargo, useCommandMutation, useCommandQuery, useLocationState } from '@/lib/spacemolt'
import { ConfirmAction, Credits, ErrorLine, Loading, shared, useAction } from '../../shared'
import fac from '../facilities/facilities.module.css'
import styles from './station.module.css'
import { Row } from './StationStatus'

const STATION_CORE = 'station_core'
const OUTPOST_KIT = 'outpost_kit'

/**
 * Found a faction station (Station Core) or deploy an outpost (Outpost Kit) at
 * the current POI. The parent shows it only undocked, in a faction, with
 * manage_bases; `base_cost` says whether this spot qualifies.
 */
export function FoundingSection() {
  const location = useLocationState()
  const cargo = useCargo() ?? []
  const has = (itemId: string) => cargo.some((c) => c.item_id === itemId && (c.quantity ?? 0) > 0)
  const hasCore = has(STATION_CORE)
  const hasKit = has(OUTPOST_KIT)

  if (!hasCore && !hasKit) {
    return <div className={styles.hint}>Carry a Station Core or an Outpost Kit (built at a Station Core Foundry or Outpost Frame Assembler) to found here.</div>
  }

  // A quote and its confirmation belong to one site and one set of founding items.
  return <FoundingForm key={`${location?.poi_id}:${hasCore}:${hasKit}`} hasCore={hasCore} hasKit={hasKit} />
}

function FoundingForm({ hasCore, hasKit }: { hasCore: boolean; hasKit: boolean }) {
  const mutate = useCommandMutation()
  const store = useAccountStore()
  const { data: cost, loading, error, refetch } = useCommandQuery(
    async (account) => (await account.commands.spacemolt_facility.base_cost()).structuredContent,
    [],
  )

  const [name, setName] = useState('')
  const [publicAccess, setPublicAccess] = useState(false)
  const [confirm, setConfirm] = useState<'station' | 'outpost' | null>(null)
  const { busy: running, run } = useAction()
  const busy = running !== null

  if (loading) return <Loading message="Checking founding requirements..." />
  if (error || !cost || !Number.isFinite(cost.founding_fee) || !Number.isFinite(cost.outpost_founding_fee)) {
    return <ErrorLine message={error || 'Founding fees unavailable.'} onRetry={refetch} />
  }

  // Older servers and the pinned SDK lack this field. A station restriction never blocks an outpost.
  const outpostSite = 'outpost_site_eligible' in cost ? cost.outpost_site_eligible === true : undefined
  const canAct = name.trim() !== '' && !busy

  const found = async (kind: 'station' | 'outpost') => {
    setConfirm(null)
    const result = await run(
      kind,
      async () => {
        const r = await (kind === 'station'
          ? mutate((c) => c.spacemolt_facility.found_station({ name: name.trim(), public_access: publicAccess }), { label: 'found_station' })
          : mutate((c) => c.spacemolt_facility.deploy_outpost({ name: name.trim() }), { label: 'deploy_outpost' }))
        // The delta omits the ship section (cargo_used for the header) after the core/kit is spent; re-read state.
        void store.account.refresh().catch(() => {})
        return r
      },
      `${kind === 'station' ? 'Station' : 'Outpost'} founded: ${name.trim()}`,
      'toast',
    )
    if (result) setName('')
  }

  return (
    <>
      <div className={fac.costBreakdown}>
        {hasCore && <Row label="Station" ok={cost.eligible_here}>{cost.eligible_here ? 'Eligible here' : cost.reason || 'Not eligible'}</Row>}
        {hasKit && outpostSite !== undefined && (
          <Row label="Outpost site" ok={outpostSite}>{outpostSite ? 'Available' : 'Unavailable'}</Row>
        )}
        <Row label="Founding fee">
          Station <Credits amount={cost.founding_fee} />, outpost <Credits amount={cost.outpost_founding_fee} /> (treasury first, then wallet)
        </Row>
        <Row label="Station cap">{cost.max_per_faction} per faction</Row>
      </div>
      {!confirm && <button className={shared.subtleBtn} onClick={refetch} disabled={busy} type="button">
        <RefreshCw size={11} /> Recheck site
      </button>}
      {cost.requirements && <div className={styles.hint}>{cost.requirements}</div>}
      <div className={styles.form}>
        <div className={styles.row}>
          <input className={shared.textInput} type="text" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {hasCore && (
          <label className={styles.row}>
            <input type="checkbox" checked={publicAccess} onChange={(e) => setPublicAccess(e.target.checked)} />
            Public docking (station only)
          </label>
        )}
        {confirm ? (
          <ConfirmAction
            message={confirm === 'station'
              ? `Deploy your Station Core here as "${name.trim()}" for ${cost.founding_fee.toLocaleString()} cr?`
              : `Deploy your Outpost Kit here as "${name.trim()}" for ${cost.outpost_founding_fee.toLocaleString()} cr?`}
            confirmLabel="Deploy"
            variant="confirm"
            onConfirm={() => found(confirm)}
            onCancel={() => setConfirm(null)}
          />
        ) : (
          <div className={styles.row}>
            {hasCore && (
              <button className={shared.confirmBtn} disabled={!canAct || !cost.eligible_here} onClick={() => setConfirm('station')} type="button">
                {busy ? <Loader2 size={11} className={shared.spinner} /> : <Flag size={11} />} Found Station
              </button>
            )}
            {hasKit && (
              <button className={shared.actionBtn} disabled={!canAct || outpostSite === false} onClick={() => setConfirm('outpost')} type="button">
                <Tent size={11} /> Deploy Outpost
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
