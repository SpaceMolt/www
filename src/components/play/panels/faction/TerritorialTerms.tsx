'use client'

import { useMemo } from 'react'
import { lawLabels, type MapLaw } from '@/lib/mapLaws'
import { useCatalog } from '@/lib/spacemolt'
import { territorialRights } from '@/lib/treaties'
import { shared } from '../../shared'
import fp from '../FactionPanel.module.css'
import styles from './TreatiesSection.module.css'
import { CREW_RIGHTS, LAW_TYPES, lawDraft, mineItemIDs, splitList, type LawDraft } from './treaties'

export function LawCodeEditor({ laws, onChange }: { laws: LawDraft[]; onChange: (laws: LawDraft[]) => void }) {
  return (
    <>
      <div className={styles.notice}>
        One code covers all current and future claims. New restrictions and higher fines take effect after 24 hours.
        {' '}Enforce your laws to build control. Unanswered violations can cost you control.
      </div>
      <span className={styles.meta}>Leave a fine blank to disable billing. Choose either murder or aggression. Aggression also covers killings.</span>
      {LAW_TYPES.map(type => {
        const law = laws.find(l => l.type === type)
        const conflict = (type === 'murder' && laws.some(l => l.type === 'aggression')) ||
          (type === 'aggression' && laws.some(l => l.type === 'murder'))
        const update = (fields: Partial<LawDraft>) => onChange(laws.map(l => l === law ? { ...l, ...fields } : l))
        return (
          <div key={type} className={styles.law}>
            <div className={styles.lawHead}>
              <label className={fp.checkLabel}>
                <input type="checkbox" checked={!!law} disabled={conflict}
                  onChange={e => onChange(e.target.checked ? [...laws, lawDraft(type)] : laws.filter(l => l !== law))} />
                {lawLabels[type]}
              </label>
              {law && (
                <input type="number" min={0} max={Number.MAX_SAFE_INTEGER} className={fp.input}
                  aria-label={lawLabels[type] + ' fine in credits'} placeholder="Fine (cr)" value={law.fine}
                  onChange={e => update({ fine: e.target.value })} />
              )}
            </div>
            {law && <Scope law={law} change={update} />}
          </div>
        )
      })}
    </>
  )
}

export function TerritorialRightEditor({ crew, permit, onChange }: { crew: boolean; permit: LawDraft; onChange: (l: LawDraft) => void }) {
  return (
    <>
      <label className={fp.field}>
        <span className={styles.meta}>Right across all current and future claims of the grantor</span>
        <select className={fp.select} value={permit.type} onChange={e => onChange(lawDraft(e.target.value as MapLaw))}>
          {crew && !CREW_RIGHTS.includes(permit.type) && <option value={permit.type} disabled>Choose a crew right</option>}
          {(crew ? CREW_RIGHTS : LAW_TYPES).map(type => <option key={type} value={type}>{territorialRights[type]}</option>)}
        </select>
      </label>
      <Scope law={permit} permit change={fields => onChange({ ...permit, ...fields })} />
      <span className={styles.meta}>{crew ? 'Only entry lets the crew cross closed borders.' : 'Only entry and extraction rights let pilots cross closed borders.'} Other claimants still apply their laws.</span>
    </>
  )
}

type ScopeProps = { law: LawDraft; permit?: boolean; change: (fields: Partial<LawDraft>) => void }

function Scope({ law, permit, change }: ScopeProps) {
  switch (law.type) {
    case 'murder':
    case 'aggression':
      return permit ? null : (
        <>
          <label className={fp.checkLabel}>
            <input type="checkbox" checked={law.respect_declared_wars}
              onChange={e => change({ respect_declared_wars: e.target.checked })} />
            Respect declared wars
          </label>
          <span className={styles.meta}>
            Opponents in a declared war can attack and kill each other. This includes war pact participants and enemies attacking your faction.
            {' '}Other laws still apply. For an active law, recognition starts immediately and takes 24 hours to end.
          </span>
        </>
      )
    case 'fleet_passage':
      return (
        <>
          {!permit && (
            <label className={fp.field}>
              <span className={styles.meta}>Maximum fitted guns per jump · 0 to 50</span>
              <input className={fp.input} type="number" min={0} max={50} required value={law.max_guns}
                onChange={e => change({ max_guns: e.target.value })} />
            </label>
          )}
          <span className={styles.meta}>
            Count fitted guns across the ships in one jump, even if empty or disabled. Exclude boarding defenses.
            {' '}Only the leader’s permit applies. Only the leader or solo pilot can violate the limit. Separate jumps count separately.
          </span>
        </>
      )
    case 'contraband':
      return <CustomsScope law={law} change={change} />
    case 'hunting':
      return (
        <>
          {!permit && (
            <label className={fp.checkLabel}>
              <input type="checkbox" checked={law.all_wild} onChange={e => change({ all_wild: e.target.checked })} />
              Protect all wild species except leviathans and pirate pets
            </label>
          )}
          {!law.all_wild && (
            <label className={fp.field}>
              <span className={styles.meta}>Wild species IDs · comma-separated</span>
              <input className={fp.input} value={law.species} placeholder="glintfin" onChange={e => change({ species: e.target.value })} />
            </label>
          )}
        </>
      )
    case 'livestock':
      return permit ? (
        <label className={fp.field}>
          <span className={styles.meta}>Ranch owners · faction tags or IDs, comma-separated</span>
          <input className={fp.input} value={law.brands} onChange={e => change({ brands: e.target.value })} />
          <span className={styles.meta}>The grantor waives its own penalties. The ranch owner can still object.</span>
        </label>
      ) : <span className={styles.meta}>Protects every branded herd in your territory.</span>
    default:
      return null
  }
}

function CustomsScope({ law, change }: ScopeProps) {
  const { data: catalog, error } = useCatalog()
  const mines = useMemo(() => mineItemIDs(catalog?.items ?? []), [catalog])
  const addMines = () => change({ cargo: [...new Set([...splitList(law.cargo), ...mines])].join(', ') })
  return (
    <>
      <label className={fp.field}>
        <span className={styles.meta}>Cargo item IDs · includes loaded ammunition and sealed cargo</span>
        <textarea className={fp.textarea} rows={law.cargo.length > 80 ? 5 : 2} value={law.cargo}
          placeholder="marker_mines, mine_launcher_i" onChange={e => change({ cargo: e.target.value })} />
      </label>
      <div className={styles.inline}>
        <button type="button" className={shared.subtleBtn} disabled={!mines.length} onClick={addMines}>Add all mines</button>
        <span className={styles.meta}>{mines.length ? `Copies ${mines.length} current mine IDs. Future mines need an amendment.` : !catalog && !error ? 'Loading mine catalog…' : 'Mine catalog unavailable.'}</span>
      </div>
      <label className={fp.field}>
        <span className={styles.meta}>Fitted module IDs · comma-separated</span>
        <input className={fp.input} placeholder="mine_launcher_i" value={law.fitted} onChange={e => change({ fitted: e.target.value })} />
      </label>
      <span className={styles.meta}>List cargo, fitted modules or both. Mine placement is a separate rule.</span>
    </>
  )
}
