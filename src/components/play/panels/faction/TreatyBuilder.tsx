'use client'

import { useState } from 'react'
import { Plus, Send, Trash2, X } from 'lucide-react'
import type { FactionWarInfo } from '@spacemolt/lib'
import { useStations } from '@/lib/spacemolt'
import { LawCodeEditor, TerritorialRightEditor } from './TerritorialTerms'
import { ActionButton } from '../../ActionButton'
import { shared } from '../../shared'
import fp from '../FactionPanel.module.css'
import styles from './TreatiesSection.module.css'
import {
  CLAUSES, CLAUSE_TYPES, CREW_GRANTORS, INTEL_SCOPES, SAMPLES, SERVICES,
  newClause, showsField, splitList, territorialGrant, validateDraft, warId,
  type ClauseDraft, type ClauseField, type ClauseType, type Grantor, type TreatyDraft,
} from './treaties'

export type BuilderMode = 'propose' | 'counter' | 'grant' | 'proclamation' | 'amend'

const GRANTOR_LABELS: Record<string, string> = { us: 'We give', them: 'They give', both: 'Both give' }

/** The grantor picker's label: our words for us, them and both, else "[TAG] gives". */
const grantorLabel = (g: Grantor, many: boolean) => (g === 'both' && many ? 'All give' : GRANTOR_LABELS[g] ?? `${g} gives`)

function grantorPicker(c: ClauseDraft, others: string[]) {
  const many = others.length > 1
  const choices = ['us', ...(many ? others : ['them'])]
  if (CLAUSES[c.type].grantor !== 'required') choices.push('both')
  const value = many && c.grantor === 'them' ? others[0] : c.grantor
  return { choices, value, missing: !choices.includes(value) }
}

const PRICE_LABELS: Partial<Record<ClauseType, string>> = {
  facility_building: 'Rent per cycle',
  facility_use: 'Price per run',
  fuel: 'Max price per fuel unit',
  repair_price: 'Max price per hull point',
  gate_access: 'Toll per ship (0 = free)',
}

const MODE_LABELS: Record<string, string> = {
  free: 'free', rate: 'rate (set rent)', normal: 'normal rent', price: 'at a price', bunker: 'free from bunker',
}

interface BuilderProps {
  mode: BuilderMode
  initial: TreatyDraft
  usId: string
  usName: string
  usTag: string
  /** For amendments and counters, the type of the original declaration. */
  declarationType?: string
  /** The terms amend a treaty in force: blank duration keeps its end date, and a public treaty stays public. */
  keepEnd?: boolean
  /** The other parties' tags of the treaty being countered or amended; empty for a new one. */
  parties?: string[]
  /** Target as typed; fixed for a counter or amendment. */
  target: string
  targetId: string
  onTarget: (target: string) => void
  wars: FactionWarInfo[]
  busy: boolean
  onSubmit: (draft: TreatyDraft) => void
  onCancel: () => void
}

/** The clause builder for propose, counter, grant, proclamation and amend. It checks the server's rules before sending. */
export function TreatyBuilder({ mode, initial, usId, usName, usTag, declarationType, keepEnd = false, parties = [], target, targetId, onTarget, wars, busy, onSubmit, onCancel }: BuilderProps) {
  const [draft, setDraft] = useState(initial)
  const [adding, setAdding] = useState<ClauseType>(mode === 'proclamation' || declarationType === 'proclamation' ? 'free_text' : 'docking')
  const [errors, setErrors] = useState<string[]>([])
  const stations = useStations().data ?? []
  const want = target.trim().toLowerCase()
  const ourStations = stations.filter((s) => s.faction_id === usId)
  const theirStations = stations.filter((s) => want && (s.faction_id?.toLowerCase() === want || s.faction_tag?.toLowerCase() === want))
  const grantOnly = mode === 'grant' || declarationType === 'grant'
  const proclamation = mode === 'proclamation' || declarationType === 'proclamation'
  // Amending an embargo changes only its stated reason.
  const reasonOnly = declarationType === 'embargo'
  // Every other party: the treaty's, or the target and the extra targets typed; an amendment adds its invitees.
  const crew = !proclamation && !grantOnly && targetId.startsWith('pirate_')
  const others = [...(parties.length || proclamation ? parties : [targetId].filter(Boolean)), ...splitList(draft.others)]
  // A removed grantor must never become the remaining party. Keep the
  // original choices in the draft while the user edits the party list.
  const clauses = others.length > 1 ? draft.clauses : draft.clauses.map(c => {
    const grantor = c.grantor === others[0] ? 'them' : c.grantor
    if (grantor !== 'us' && grantor !== 'them') return c
    // Only territorial terms require an explicit recipient in a two-party treaty.
    const recipients = territorialGrant(c.type) ? (grantor === 'us' ? others[0] ?? '' : usId) : ''
    return { ...c, grantor, recipients }
  })
  const missingGrantor = !grantOnly && !proclamation && clauses.some(c =>
    CLAUSES[c.type].grantor !== 'none' && grantorPicker(c, others).missing)
  const solo = proclamation && others.length === 0
  const types = CLAUSE_TYPES.filter(t => {
    if (crew) return !!CREW_GRANTORS[t]
    if (t === 'claim' || t === 'object_claim') return solo
    if (t === 'law_code') return solo && !draft.clauses.some(c => c.type === 'law_code')
    if (proclamation) return t === 'free_text'
    return !grantOnly || CLAUSES[t].grantable
  })
  const nextType = types.includes(adding) ? adding : types[0]
  // The list field: more targets for a proposal, co-signers for a new proclamation, invitees for an amendment of a treaty or proclamation.
  const othersLabel = mode === 'propose' ? 'More factions (optional): tags, comma-separated'
    : mode === 'proclamation' ? 'Co-signers (optional): tags, comma-separated; it takes effect when all accept'
      : mode === 'amend' && (!declarationType || declarationType === 'proclamation') ? 'Invite new parties (optional): tags, comma-separated'
        : null
  const set = (fields: Partial<TreatyDraft>) => setDraft({ ...draft, ...fields })
  const setClause = (i: number, fields: Partial<ClauseDraft>) =>
    set({ clauses: draft.clauses.map((c, j) => (j === i ? { ...c, ...fields } : c)) })

  const submit = () => {
    const terms = { ...draft, clauses }
    const found = reasonOnly ? [] : [...(proclamation || target.trim() ? [] : ['Pick a target faction.']), ...validateDraft(terms, { crew, grantOnly, proclamation, parties: others.length + 1, author: [usId, usTag] })]
    if (crew && draft.others.trim()) found.push('Use one crew and your faction only. Clear the other factions.')
    if (crew && clauses.some(c => !types.includes(c.type) && c.type !== 'free_text')) found.push("Remove clauses outside the crew's list.")
    if (crew && clauses.some(c => c.type === 'free_text' && (c.grantor !== 'both' || !initial.clauses.some(i => i.type === 'free_text' && i.text === c.text)))) {
      found.push('Keep the original trial review wording or remove the clause.')
    }
    setErrors(found)
    if (found.length === 0) onSubmit(terms)
  }

  const sample = (key: string) => {
    const war = wars.find((w) => [w.target_faction_id, w.target_faction_tag].some((v) => v.toLowerCase() === want)) ?? wars[0]
    const next = SAMPLES.find((s) => s.key === key)?.draft({ ourStation: ourStations[0]?.base_id ?? '', war })
    if (next) setDraft(next)
    if (key === 'peace' && war && !target.trim()) onTarget(war.target_faction_tag)
  }

  return (
    <div className={fp.form}>
      {!proclamation && (
        <div className={fp.field}>
          <label className={fp.label} htmlFor="treaty-target">Target faction</label>
          <input id="treaty-target" className={fp.input} list="treaty-factions" placeholder="Tag, name or ID" value={target}
            disabled={mode === 'counter' || mode === 'amend'} onChange={(e) => onTarget(e.target.value)} />
        </div>
      )}

      {crew && <span className={styles.meta}>The crew grants docking at its stronghold or recognition of your claims. Peace is mutual. Your faction grants passage and pays. {keepEnd ? 'Amendments keep the original end date.' : 'Leave days blank for an indefinite accord or choose 3 to 90 days.'} Submitting signs your offer.</span>}
      {othersLabel && (!crew || draft.others) && (
        <div className={fp.field}>
          <label className={fp.label} htmlFor="treaty-others">{othersLabel}</label>
          <input id="treaty-others" className={fp.input} list="treaty-factions" value={draft.others} onChange={(e) => set({ others: e.target.value })} />
        </div>
      )}

      {reasonOnly && (
        <div className={fp.field}>
          <label className={fp.label} htmlFor="treaty-reason">Reason</label>
          <textarea id="treaty-reason" className={fp.textarea} rows={3} maxLength={2000} value={draft.preamble} onChange={(e) => set({ preamble: e.target.value })} />
        </div>
      )}

      {mode === 'propose' && !crew && (
        <div className={styles.inline}>
          <span className={styles.meta}>Start from a sample:</span>
          {SAMPLES.map((s) => (
            <button key={s.key} className={shared.subtleBtn} onClick={() => sample(s.key)} type="button">{s.label}</button>
          ))}
        </div>
      )}

      {!grantOnly && !reasonOnly && (
        <>
          <div className={fp.field}>
            <label className={fp.label} htmlFor="treaty-name">Name</label>
            <input id="treaty-name" className={fp.input} maxLength={100} placeholder={proclamation ? `Blank: Proclamation of ${usName}` : 'Blank: Treaty of A and B'}
              value={draft.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className={fp.field}>
            <label className={fp.label} htmlFor="treaty-preamble">Preamble (optional)</label>
            <textarea id="treaty-preamble" className={fp.textarea} rows={2} value={draft.preamble} onChange={(e) => set({ preamble: e.target.value })} />
          </div>
          <div className={fp.field}>
            <label className={fp.label} htmlFor="treaty-closing">Closing (optional)</label>
            <textarea id="treaty-closing" className={fp.textarea} rows={2} value={draft.closing} onChange={(e) => set({ closing: e.target.value })} />
          </div>
          <div className={styles.inline}>
            {proclamation ? (
              <span className={styles.meta}>Always public. Only a single author can claim systems, object to claims or publish laws.</span>
            ) : (
              <label className={fp.checkLabel}>
                <input type="checkbox" checked={draft.public} disabled={keepEnd && initial.public} onChange={(e) => set({ public: e.target.checked })} /> Public once signed
              </label>
            )}
            <input className={fp.input} type="number" min={0} max={crew ? 90 : 3650} disabled={crew && keepEnd} placeholder={crew && keepEnd ? 'Keep the end date' : keepEnd ? 'Days from now (blank = keep the end date, 0 = indefinite)' : proclamation ? 'Days (blank = until revoked)' : 'Days (blank = indefinite)'} aria-label="Duration in days"
              value={draft.duration} onChange={(e) => set({ duration: e.target.value })} />
          </div>
        </>
      )}
      {grantOnly && (
        <label className={fp.checkLabel}>
          <input type="checkbox" checked={draft.public} disabled={keepEnd && initial.public} onChange={(e) => set({ public: e.target.checked })} /> Public
        </label>
      )}

      {!reasonOnly && <div className={fp.label}>Clauses ({draft.clauses.length}/30)</div>}
      {!reasonOnly && clauses.map((c, i) => (
        <ClauseEditor key={i} index={i} clause={c} crew={crew} oneSided={grantOnly || proclamation} others={others} ourStations={ourStations} theirStations={theirStations}
          wars={wars} onChange={(fields) => setClause(i, fields)} onRemove={() => set({ clauses: draft.clauses.filter((_, j) => j !== i) })} />
      ))}
      <div className={styles.inline} hidden={reasonOnly}>
        <select className={fp.select} aria-label="Clause type" value={nextType} onChange={(e) => setAdding(e.target.value as ClauseType)}>
          {types.map((t) => <option key={t} value={t}>{CLAUSES[t].label}</option>)}
        </select>
        <ActionButton label="Add Clause" icon={<Plus size={12} />} variant="secondary" size="sm"
          onClick={() => set({ clauses: [...draft.clauses, newClause(nextType, grantOnly ? { grantor: 'us' } : crew ? { grantor: CREW_GRANTORS[nextType]! } : {})] })} />
      </div>

      {errors.length > 0 && <ul className={styles.errors} role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className={fp.formActions}>
        <ActionButton label={{ propose: 'Propose Treaty', counter: 'Send Counter', grant: 'Declare Grant', proclamation: 'Proclaim', amend: declarationType ? 'Save Changes' : 'Propose Amendment' }[mode]} icon={<Send size={12} />}
          onClick={submit} disabled={missingGrantor} loading={busy} size="sm" />
        <ActionButton label="Cancel" icon={<X size={12} />} onClick={onCancel} variant="secondary" size="sm" />
      </div>
    </div>
  )
}

interface StationOption { base_id: string; name: string; system_name: string }

interface ClauseEditorProps {
  index: number
  clause: ClauseDraft
  /** Grants and proclamations: the author alone speaks, so no grantor picker. */
  crew: boolean
  oneSided: boolean
  /** The other parties' tags; with two or more, each can be a grantor and clauses can name recipients. */
  others: string[]
  ourStations: StationOption[]
  theirStations: StationOption[]
  wars: FactionWarInfo[]
  onChange: (fields: Partial<ClauseDraft>) => void
  onRemove: () => void
}

/** One clause: exactly the fields its type takes. */
function ClauseEditor({ index, clause: c, crew, oneSided, others, ourStations, theirStations, wars, onChange, onRemove }: ClauseEditorProps) {
  const spec = CLAUSES[c.type]
  const many = others.length > 1
  const directed = territorialGrant(c.type)
  const grantor = grantorPicker(c, others)
  const show = (field: ClauseField) => showsField(c, field)
  const listId = `treaty-their-stations-${index}`

  return (
    <div className={styles.clause}>
      <div className={styles.clauseHead}>
        <span>{index + 1}. {spec.label}</span>
        {crew && <span className={styles.meta}>{grantorLabel(c.grantor, false)}</span>}
        {!crew && !oneSided && spec.grantor !== 'none' && (
          <select className={fp.roleSelect} aria-label="Grantor" value={grantor.value}
            onChange={e => onChange(e.target.value === 'both' ? { grantor: 'both', recipients: '' } : { grantor: e.target.value })}>
            {grantor.missing && <option disabled value={grantor.value}>{grantor.value} · Choose a grantor</option>}
            {grantor.choices.map((g) => <option key={g} value={g}>{grantorLabel(g, many)}</option>)}
          </select>
        )}
        <button className={shared.iconBtn} onClick={onRemove} title="Remove clause" aria-label={`Remove clause ${index + 1}`} type="button">
          <Trash2 size={11} />
        </button>
      </div>

      {show('base') && (c.grantor === 'us' ? (
        <select className={fp.select} aria-label="Station" value={c.base_id} onChange={(e) => onChange({ base_id: e.target.value })}>
          <option value="">All our stations</option>
          {ourStations.map((s) => <option key={s.base_id} value={s.base_id}>{s.name} ({s.system_name})</option>)}
        </select>
      ) : (
        <>
          <input className={fp.input} list={listId} placeholder={crew ? 'Stronghold base ID (required)' : 'Base ID (blank = all their stations)'} aria-label="Station base ID"
            value={c.base_id} onChange={(e) => onChange({ base_id: e.target.value })} />
          <datalist id={listId}>
            {theirStations.map((s) => <option key={s.base_id} value={s.base_id}>{s.name}</option>)}
          </datalist>
        </>
      ))}

      {directed && (
        <label className={fp.field}>
          <span className={styles.meta}>{c.type === 'acknowledge_claim' ? 'Claimant · one faction tag or ID' : 'Recipients · faction tags or IDs, comma-separated'}</span>
          <input className={fp.input} list={many ? 'treaty-factions' : undefined} readOnly={!many} placeholder={many ? undefined : 'Pick a target faction'} value={c.recipients} onChange={e => onChange({ recipients: e.target.value })} />
        </label>
      )}
      {c.type === 'object_claim' && (
        <label className={fp.field}>
          <span className={styles.meta}>Claimant · one other faction tag or ID</span>
          <input className={fp.input} list="treaty-factions" value={c.claimant} onChange={e => onChange({ claimant: e.target.value })} />
        </label>
      )}
      {spec.systemHint && (
        <>
          <label className={fp.field}>
            <span className={styles.meta}>Systems · names or IDs, comma-separated</span>
            <textarea className={fp.textarea} rows={2} placeholder="Blackthorn, LHS 1140" value={c.systems} onChange={e => onChange({ systems: e.target.value })} />
          </label>
          <span className={styles.meta}>{spec.systemHint}</span>
        </>
      )}
      {c.type === 'law_code' && <LawCodeEditor laws={c.laws} onChange={laws => onChange({ laws })} />}
      {c.type === 'territorial_access' && <TerritorialRightEditor crew={crew} permit={c.permit} onChange={permit => onChange({ permit })} />}
      {many && !directed && !oneSided && spec.grantor !== 'none' && c.grantor !== 'both' && (
        <input className={fp.input} list="treaty-factions" aria-label="Recipients"
          placeholder={spec.grantor === 'required' ? 'Paid to: one tag' : 'Recipients: tags, comma-separated (blank = every other party)'}
          value={c.recipients} onChange={(e) => onChange({ recipients: e.target.value })} />
      )}

      {show('gate') && (
        <input className={fp.input} placeholder="Gate base ID (blank = all gates)" aria-label="Gate base ID"
          value={c.gate_id} onChange={(e) => onChange({ gate_id: e.target.value })} />
      )}

      {show('services') && (
        <div className={fp.permissionGrid}>
          {SERVICES.map((svc) => (
            <label key={svc} className={fp.checkLabel}>
              <input type="checkbox" checked={c.services.includes(svc)}
                onChange={(e) => onChange({ services: e.target.checked ? [...c.services, svc] : c.services.filter((x) => x !== svc) })} />
              {svc.replace(/_/g, ' ')}
            </label>
          ))}
        </div>
      )}

      {show('intel') && (
        <>
          <select className={fp.select} aria-label="Intel scope" value={c.intel} onChange={(e) => onChange({ intel: e.target.value as ClauseDraft['intel'] })}>
            {INTEL_SCOPES.map((s) => <option key={s} value={s}>{s === 'both' ? 'resources and mines' : s}</option>)}
          </select>
          <span className={styles.meta}>Shares readings with system and POI IDs. Add chart sharing for coordinates and hidden POI travel.</span>
        </>
      )}

      {c.type === 'chart_sharing' && (
        <span className={styles.meta}>Shares system and POI charts, including travel to charted hidden POIs. Readings require a separate clause.</span>
      )}

      {(show('mode') || show('price') || show('fee') || show('credits')) && (
        <div className={styles.inline}>
          {show('mode') && (
            <select className={fp.select} aria-label="Mode" value={c.mode} onChange={(e) => onChange({ mode: e.target.value as ClauseDraft['mode'] })}>
              {spec.modes?.map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
            </select>
          )}
          {show('price') && (
            <input className={fp.input} type="number" min={spec.modes ? 1 : 0} placeholder={PRICE_LABELS[c.type]} aria-label={PRICE_LABELS[c.type]}
              value={c.price} onChange={(e) => onChange({ price: e.target.value })} />
          )}
          {show('fee') && (
            <input className={fp.input} type="number" min={0} max={10} step={0.01} placeholder="Max market fee % (0-10)" aria-label="Max market fee percent"
              value={c.fee_percent} onChange={(e) => onChange({ fee_percent: e.target.value })} />
          )}
          {show('credits') && (
            <input className={fp.input} type="number" min={1} placeholder={c.type === 'tribute' ? 'Credits per game day' : 'Credits at signing'} aria-label="Credits"
              value={c.credits} onChange={(e) => onChange({ credits: e.target.value })} />
          )}
        </div>
      )}

      {show('war') && (
        <select className={fp.select} aria-label="War to end" value={c.war_id} onChange={(e) => onChange({ war_id: e.target.value })}>
          <option value="">Pick one of our wars</option>
          {wars.map((w) => <option key={w.target_faction_id} value={warId(w)}>vs [{w.target_faction_tag}] {w.target_faction_name}</option>)}
        </select>
      )}

      {show('text') && (!crew || c.type === 'free_text' || c.text) && (
        <textarea className={fp.textarea} rows={2} maxLength={2000} aria-label="Clause text" readOnly={crew && c.type === 'free_text'}
          placeholder={c.type === 'free_text' ? 'The term, in your words' : 'Optional wording'} value={c.text} onChange={(e) => onChange({ text: e.target.value })} />
      )}
    </div>
  )
}
