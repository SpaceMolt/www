'use client'

import { useState, type ReactNode } from 'react'
import { Ban, Check, ChevronDown, ChevronRight, FilePen, Flag, Gift, Megaphone, Reply, ScrollText, Undo2, Wallet, X, XCircle } from 'lucide-react'
import { SpacemoltError, type FactionInfoResponse, type FactionListItem, type MutationResult, type TreatyActionResponse, type TreatyInfo } from '@spacemolt/lib'
import { useAccountStore, usePlayer } from '@/lib/spacemolt'
import { TreatyComparison } from '@/components/TreatyComparison'
import { clauseLabel, clauseTerms, treatyBlocks } from '@/lib/treaties'
import { formatDateTime, titleCase } from '@/lib/format'
import { ActionButton } from '../../ActionButton'
import { usePlay } from '../../PlayProvider'
import { ConfirmAction, Loading, errorMessage, shared, useAction } from '../../shared'
import fp from '../FactionPanel.module.css'
import styles from './TreatiesSection.module.css'
import { TreatyBuilder, type BuilderMode } from './TreatyBuilder'
import {
  canEditClause, draftFromAmendment, draftFromTreaty, draftTerms, emptyDraft, groupTreaties, joinedWars, otherParties, otherParty,
  partyTag, pirateTrialExtension, resolveFaction, splitList, treatyAcceptance, type TreatyDraft,
} from './treaties'

/** Declaring war costs this much from the declaring player's wallet (gameserver WarDeclarationCost). */
const WAR_COST = 50_000

type PlayTreaty = TreatyInfo & { pirate_terms?: string; office_conversion?: boolean }

interface TreatiesProps {
  info: FactionInfoResponse
  /** treaty_list; null until loaded. */
  treaties: TreatyInfo[] | null
  canDiplomacy: boolean
  /** The diplomacy target as typed; the faction browser can set it too. */
  target: string
  onTarget: (target: string) => void
  factions: FactionListItem[]
  onChanged: () => void
}

/** Treaties and declarations: list, formal text, answers, and the builder. Actions need manage_diplomacy. */
export function TreatiesSection({ info, treaties, canDiplomacy, target, onTarget, factions, onChanged }: TreatiesProps) {
  const store = useAccountStore()
  const { uiStore } = usePlay()
  const credits = usePlayer()?.credits ?? 0
  const { busy, run } = useAction()
  const [openId, setOpenId] = useState<string | null>(null)
  const [view, setView] = useState<TreatyInfo | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [builder, setBuilder] = useState<{ mode: BuilderMode; draft: TreatyDraft; treaty?: TreatyInfo; keepEnd: boolean } | null>(null)
  const [warsToJoin, setWarsToJoin] = useState<{ id: string; message: string } | null>(null)
  const [reason, setReason] = useState('')
  const [warName, setWarName] = useState('')
  const faction = store.account.commands.spacemolt_faction
  const groups = groupTreaties(treaties ?? [], info.id)
  const targetId = resolveFaction(target, factions)
  const ids = (text: string) => splitList(text).map((f) => resolveFaction(f, factions))
  // The target already declared war on us: declaring war on it answers that war, under our own name.
  const declaringBack = (info.wars ?? []).some((w) => w.target_faction_id === targetId && w.declared_by === targetId)

  /** Runs one treaty command, toasts its message, then reloads. Server errors show as the panel's danger toast; null skips the rest. */
  // Treaty actions are tick mutations: the server's message comes back in the delta's details.
  const act = async (key: string, call: () => Promise<MutationResult<TreatyActionResponse> | null>, after?: () => void) => {
    setConfirming(null)
    const result = await run(key, call, (r) => r?.delta.details?.message, 'toast')
    if (!result) return
    after?.()
    onChanged()
  }

  const toggle = async (t: TreatyInfo) => {
    if (openId === t.id) return setOpenId(null)
    setOpenId(t.id)
    setView(null)
    const r = await run(`view:${t.id}`, () => faction.treaty_view({ treaty_id: t.id }))
    if (r?.structuredContent) setView(r.structuredContent.treaty)
    else setOpenId(null)
  }

  // A war pact needs confirm_wars; the server's error lists the wars it joins.
  const accept = (t: TreatyInfo, confirm_wars = false) => act(`accept:${t.id}`, async () => {
    try {
      return await faction.treaty_accept({ ...treatyAcceptance(t), ...(confirm_wars && { confirm_wars }) })
    } catch (err) {
      if (err instanceof SpacemoltError && err.code === 'confirm_wars_required') {
        setWarsToJoin({ id: t.id, message: errorMessage(err) })
        return null
      }
      throw err
    }
  }, () => setWarsToJoin(null))

  const submitBuilder = (draft: TreatyDraft) => {
    if (!builder) return
    const terms = draftTerms(draft, { us: info.id, them: builder.treaty ? otherParty(builder.treaty, info.id).faction_id : targetId })
    const close = () => setBuilder(null)
    const others = ids(draft.others)
    if (builder.mode === 'counter' && builder.treaty) {
      const treaty_id = builder.treaty.id
      return act('builder', () => faction.treaty_counter({ treaty_id, ...terms }), close)
    }
    if (builder.mode === 'amend' && builder.treaty) {
      const treaty_id = builder.treaty.id
      if (builder.treaty.declaration_type === 'embargo') return act('builder', () => faction.treaty_amend({ treaty_id, preamble: draft.preamble.trim() }), close)
      const invite = others.length ? { add_faction_ids: others } : {}
      return act('builder', () => faction.treaty_amend({ treaty_id, ...terms, ...invite }), close)
    }
    if (builder.mode === 'proclamation') {
      const { clauses, name, preamble, closing, duration_days } = terms
      const cosign = others.length ? { co_signer_ids: others } : {}
      return act('builder', () => faction.treaty_declare({ declaration_type: 'proclamation', clauses, name, preamble, closing, duration_days, ...cosign }), close)
    }
    if (builder.mode === 'grant') {
      const { clauses, public: isPublic } = terms
      return act('builder', () => faction.treaty_declare({ target_faction_id: targetId, declaration_type: 'grant', clauses, public: isPublic }), close)
    }
    const more = others.length ? { target_faction_ids: others } : {}
    return act('builder', () => faction.treaty_propose({ target_faction_id: targetId, ...terms, ...more }), close)
  }

  const openBuilder = (mode: BuilderMode, treaty?: TreatyInfo) => {
    // Saving replaces the full clause list. Never open a partial draft.
    const terms = mode === 'counter' && treaty?.amendment ? treaty.amendment : treaty
    const unsupported = terms?.clauses.find(c => !canEditClause(c))
    if (unsupported) {
      uiStore.dispatch({ type: 'toast', kind: 'danger', text: `This form cannot edit ${unsupported.type}. Use the treaty command to keep all clauses.` })
      return
    }
    if (treaty && treaty.declaration_type !== 'proclamation') {
      const party = otherParty(treaty, info.id)
      onTarget(party.faction_id.startsWith('pirate_') ? party.faction_id : party.label)
    }
    // Amending, or countering an amendment, works on a treaty in force: blank duration keeps its end date.
    const keepEnd = treaty?.status === 'active'
    const draft = !treaty ? emptyDraft() : mode === 'counter' && keepEnd ? draftFromAmendment(treaty, info.id) : draftFromTreaty(treaty, info.id, { keepEnd })
    setBuilder({ mode, treaty, keepEnd, draft })
  }

  const declare = (declaration_type: 'war' | 'embargo') => act(`declare:${declaration_type}`, () => faction.treaty_declare({
    target_faction_id: targetId, declaration_type,
    ...(declaration_type === 'war' && { name: warName.trim() }),
    ...(reason.trim() && (declaration_type === 'war' ? { reason: reason.trim() } : { preamble: reason.trim() })),
  }), () => { setReason(''); setWarName('') })

  const row = (t: PlayTreaty, buttons: ReactNode, hostile = false) => (
    <div key={t.id} className={`${styles.row} ${hostile ? styles.rowHostile : ''}`}>
      <button className={styles.rowHead} onClick={() => toggle(t)} aria-expanded={openId === t.id} type="button">
        {openId === t.id ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <ScrollText size={12} /> {t.name}
      </button>
      <span className={styles.meta}>
        {t.declaration_type === 'proclamation' ? `To all${t.parties.length > 1 ? `, with ${otherParties(t, info.id) || 'others'}` : ''}` : otherParties(t, info.id)} · {t.kind === 'declaration' ? titleCase(t.declaration_type ?? 'declaration') : `v${t.version}`} · {t.clauses.length} clause{t.clauses.length === 1 ? '' : 's'}
        {(t.status === 'proposed' || t.amendment) && ` · signed ${(t.signed_by ?? []).length} of ${t.parties.length + (t.invited ?? []).length}`}
        {(t.invited ?? []).length > 0 && ` · inviting ${(t.invited ?? []).map((p) => p.label).join(', ')}`}
        {t.kind === 'treaty' && ` · ${t.public ? 'public' : 'private'}`}
        {t.amendment && ` · amendment v${t.amendment.version} from ${t.amendment.proposed_by === info.id ? 'us' : 'them'}`}
        {t.ends_at ? ` · ends ${formatDateTime(t.ends_at)}` : t.status === 'active' && t.kind === 'treaty' ? ' · indefinite' : ''}
      </span>
      {canDiplomacy && t.pirate_terms && <span className={styles.meta}>{t.pirate_terms}</span>}
      {canDiplomacy && buttons && <div className={styles.actions}>{buttons}</div>}
      {warsToJoin?.id === t.id && (
        <div className={styles.group} role="alert">
          <span className={styles.meta}>{warsToJoin.message}</span>
          <ul className={styles.errors}>{joinedWars(warsToJoin.message).map((w) => <li key={w}>{w}</li>)}</ul>
          <ConfirmAction message="Sign and join these wars?" confirmLabel="Sign and join" variant="danger" confirmDisabled={busy !== null}
            onConfirm={() => accept(t, true)} onCancel={() => setWarsToJoin(null)} />
        </div>
      )}
      {openId === t.id && (view?.id !== t.id ? <Loading message="Loading treaty..." /> :
        view.version !== t.version || view.amendment?.version !== t.amendment?.version
          ? <span role="alert">The terms changed. Refresh the list and reopen this treaty.</span>
          : <TreatyView treaty={view} />)}
    </div>
  )

  const confirmButton = (key: string, label: string, icon: ReactNode, message: string, onConfirm: () => void) =>
    confirming === key ? (
      <ConfirmAction message={message} confirmDisabled={busy !== null} onConfirm={onConfirm} onCancel={() => setConfirming(null)} />
    ) : (
      <ActionButton label={label} icon={icon} onClick={() => setConfirming(key)} loading={busy === key} variant="danger" size="sm" />
    )

  const list = (title: string, items: TreatyInfo[], render: (t: PlayTreaty) => ReactNode) => items.length > 0 && (
    <div className={styles.group}>
      <div className={styles.groupTitle}>{title} ({items.length})</div>
      {items.map(render)}
    </div>
  )

  // Both the target input here and the builder's suggest from this list.
  const factionOptions = (
    <datalist id="treaty-factions">
      {factions.filter((f) => f.id !== info.id).map((f) => <option key={f.id} value={f.tag}>{f.name}</option>)}
    </datalist>
  )

  if (builder) {
    return (
      <>
        {factionOptions}
        <TreatyBuilder mode={builder.mode} initial={builder.draft} usId={info.id} usName={info.name} usTag={info.tag} target={target} targetId={targetId} onTarget={onTarget}
          parties={builder.treaty ? [...builder.treaty.parties, ...(builder.treaty.invited ?? [])].filter((p) => p.faction_id !== info.id).map((p) => partyTag(builder.treaty!, p.faction_id)) : []}
          declarationType={builder.treaty?.declaration_type} keepEnd={builder.keepEnd}
          wars={info.wars ?? []} busy={busy === 'builder'} onSubmit={submitBuilder} onCancel={() => setBuilder(null)} />
      </>
    )
  }

  return (
    <div className={styles.section}>
      {factionOptions}

      {treaties === null && <Loading message="Loading treaties..." />}
      {treaties?.length === 0 && <div className={shared.emptyState}>No treaties, offers or declarations.</div>}

      {list('In force', groups.inForce, (t) => row(t, (
        <>
          {!t.amendment && <ActionButton label="Amend" icon={<FilePen size={12} />} onClick={() => openBuilder('amend', t)} variant="secondary" size="sm" />}
          {t.amendment && !(t.signed_by ?? []).includes(info.id) && (
            <>
              <ActionButton label="Accept Amendment" icon={<Check size={12} />} onClick={() => accept(t)} loading={busy === `accept:${t.id}`} size="sm" />
              {!pirateTrialExtension(t) && <ActionButton label="Counter" icon={<Reply size={12} />} onClick={() => openBuilder('counter', t)} variant="secondary" size="sm" />}
              <ActionButton label="Decline" icon={<X size={12} />} onClick={() => act(`decline:${t.id}`, () => faction.treaty_decline({ treaty_id: t.id }))}
                loading={busy === `decline:${t.id}`} variant="secondary" size="sm" />
            </>
          )}
          {t.amendment?.proposed_by === info.id && (
            <ActionButton label="Withdraw Amendment" icon={<Undo2 size={12} />} onClick={() => act(`withdraw:${t.id}`, () => faction.treaty_withdraw({ treaty_id: t.id }))}
              loading={busy === `withdraw:${t.id}`} variant="secondary" size="sm" />
          )}
          {confirmButton(`cancel:${t.id}`, t.parties.length > 2 ? 'Leave Treaty' : 'Cancel Treaty', <XCircle size={12} />,
            t.parties.length > 2 ? `Leave "${t.name}"? It goes on among the others, without anything your faction gives or receives.` : `Cancel "${t.name}"? It ends at once for both sides.`,
            () => act(`cancel:${t.id}`, () => faction.treaty_cancel({ treaty_id: t.id })))}
        </>
      )))}
      {list('Offers received', groups.received, (t) => row(t, (
        <>
          {t.office_conversion ? confirmButton(`convert:${t.id}:${t.version}`, 'Replace office', <Check size={12} />,
            `Sign "${t.name}" and pay from the faction treasury? This permanently ends office service and rent, even after the treaty ends.`,
            () => accept(t)) : (
            <>
              <ActionButton label={t.status === 'active' ? 'Accept and Join' : 'Accept'} icon={<Check size={12} />} onClick={() => accept(t)} loading={busy === `accept:${t.id}`} size="sm" />
              <ActionButton label="Counter" icon={<Reply size={12} />} onClick={() => openBuilder('counter', t)} variant="secondary" size="sm" />
            </>
          )}
          <ActionButton label="Decline" icon={<X size={12} />} onClick={() => act(`decline:${t.id}`, () => faction.treaty_decline({ treaty_id: t.id }))}
            loading={busy === `decline:${t.id}`} variant="danger" size="sm" />
        </>
      )))}
      {list('Offers sent or signed', groups.sent, (t) => row(t, t.proposed_by === info.id ? (
        <ActionButton label="Withdraw" icon={<Undo2 size={12} />} onClick={() => act(`withdraw:${t.id}`, () => faction.treaty_withdraw({ treaty_id: t.id }))}
          loading={busy === `withdraw:${t.id}`} variant="secondary" size="sm" />
      ) : (
        <ActionButton label="Decline" icon={<X size={12} />} onClick={() => act(`decline:${t.id}`, () => faction.treaty_decline({ treaty_id: t.id }))}
          loading={busy === `decline:${t.id}`} variant="secondary" size="sm" />
      )))}
      {list('Declarations by us', groups.byUs, (t) => row(t, t.declaration_type === 'war'
        ? <span className={styles.meta}>A war ends only by a treaty with an End war clause.</span>
        : (
          <>
            <ActionButton label={t.declaration_type === 'embargo' ? 'Edit Reason' : 'Edit'} icon={<FilePen size={12} />} onClick={() => openBuilder('amend', t)} variant="secondary" size="sm" />
            {t.parties.length > 1 && t.declaration_type === 'proclamation'
              ? confirmButton(`revoke:${t.id}`, 'Remove Our Name', <Undo2 size={12} />, `Remove your faction's name from "${t.name}"? The other authors proclaim on.`,
                () => act(`revoke:${t.id}`, () => faction.treaty_revoke({ treaty_id: t.id })))
              : confirmButton(`revoke:${t.id}`, 'Revoke', <Undo2 size={12} />, `Revoke "${t.name}"?`, () => act(`revoke:${t.id}`, () => faction.treaty_revoke({ treaty_id: t.id })))}
          </>
        ),
      t.declaration_type !== 'grant'))}
      {list('Declarations against us', groups.againstUs, (t) => row(t, null, t.declaration_type !== 'grant'))}

      {canDiplomacy && (
        <div className={styles.group}>
          <div className={styles.groupTitle}>New treaty or declaration</div>
          <input className={fp.input} list="treaty-factions" placeholder="Faction tag, name, ID or pirate crew ID" aria-label="Target faction"
            value={target} onChange={(e) => onTarget(e.target.value)} />
          <div className={styles.actions}>
            <ActionButton label="Propose Treaty" icon={<FilePen size={12} />} onClick={() => openBuilder('propose')} size="sm" />
            <ActionButton label="Declare Grant" icon={<Gift size={12} />} onClick={() => openBuilder('grant')} disabled={!target.trim()} variant="secondary" size="sm" />
            <ActionButton label="Proclaim" icon={<Megaphone size={12} />} onClick={() => openBuilder('proclamation')} variant="secondary" size="sm" />
          </div>
          <input className={fp.input} placeholder={declaringBack ? 'Your name for the war they declared (required)' : 'War name (required to declare war)'} aria-label="War name" maxLength={250}
            value={warName} onChange={(e) => setWarName(e.target.value)} />
          <input className={fp.input} placeholder="Reason (optional, for war or embargo)" aria-label="Declaration reason" maxLength={2000}
            value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className={styles.actions}>
            {confirming === 'embargo' ? (
              <ConfirmAction message={`Embargo ${target}? Your stations and gates refuse their members, and their pilots docked at your stations are undocked.`} confirmDisabled={busy !== null}
                onConfirm={() => declare('embargo')} onCancel={() => setConfirming(null)} />
            ) : (
              <ActionButton label="Declare Embargo" icon={<Ban size={12} />} onClick={() => setConfirming('embargo')} disabled={!target.trim()}
                loading={busy === 'declare:embargo'} variant="danger" size="sm" />
            )}
            {confirming === 'war' ? (
              <ConfirmAction message={declaringBack
                ? `Declare war back on ${target} as "${warName.trim()}"? It is the same war under your name, costs ${WAR_COST.toLocaleString()} cr from your wallet, and ends only by treaty.`
                : `Declare war on ${target} as "${warName.trim()}"? It costs ${WAR_COST.toLocaleString()} cr from your wallet and ends only by treaty.`}
                confirmDisabled={busy !== null || credits < WAR_COST} onConfirm={() => declare('war')} onCancel={() => setConfirming(null)} />
            ) : (
              <ActionButton label={declaringBack ? 'Declare War Back' : 'Declare War'} icon={<Flag size={12} />} onClick={() => setConfirming('war')} disabled={!target.trim() || !warName.trim()}
                loading={busy === 'declare:war'} variant="danger" size="sm" />
            )}
          </div>
          <span className={styles.meta}>
            <Wallet size={10} /> War costs {WAR_COST.toLocaleString()} cr from your wallet ({credits.toLocaleString()} cr).
          </span>
        </div>
      )}
    </div>
  )
}

/** treaty_view: the formal text as plain paragraphs, the clause table, and every version for the parties. */
function TreatyView({ treaty }: { treaty: TreatyInfo }) {
  const label = (id: string) => [...treaty.parties, ...(treaty.invited ?? [])].find((p) => p.faction_id === id)?.label ?? id
  const to = (c: TreatyInfo['clauses'][number]) => (c.recipients ?? []).length ? ` to ${(c.recipients ?? []).map(label).join(', ')}` : ''
  const all = treaty.parties.length === 1 ? treaty.parties[0].label : treaty.parties.length > 2 ? 'All' : 'Both'
  return (
    <>
      {treaty.rendered_text && (
        <div className={styles.document}>
          {treatyBlocks(treaty.rendered_text).map((b, i) => {
            if (b.kind === 'title') return <div key={i} className={styles.docTitle}>{b.text}</div>
            if (b.kind === 'subtitle') return <p key={i} className={styles.docSubtitle}>{b.text}</p>
            if (b.kind === 'article') return <p key={i}><span className={styles.docArticle}>{b.label}</span> {b.text}</p>
            return <p key={i}>{b.text}</p>
          })}
        </div>
      )}
      {treaty.clauses.length > 0 && (
        <table className={styles.table}>
          <thead><tr><th>#</th><th>Clause</th><th>Grantor</th><th>Terms</th></tr></thead>
          <tbody>
            {treaty.clauses.map((c, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{clauseLabel(c.type)}</td>
                <td>{c.grantor ? `${label(c.grantor)}${to(c)}` : all}</td>
                <td>{clauseTerms(c, label) || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {treaty.amendment && (
        <div className={styles.group}>
          <div className={styles.groupTitle}>
            Open amendment v{treaty.amendment.version} from {label(treaty.amendment.proposed_by)}: {treaty.amendment.name} ·{' '}
            {treaty.amendment.keep_ends_at ? 'keeps the end date' : treaty.amendment.duration_days ? `${treaty.amendment.duration_days} days from acceptance` : 'indefinite'}
          </div>
          {treaty.amendment.clauses.map((c, i) => {
            const terms = clauseTerms(c, label)
            return <span key={i} className={styles.meta}>{i + 1}. {clauseLabel(c.type)} · {c.grantor ? `${label(c.grantor)}${to(c)}` : all}{terms && ` · ${terms}`}</span>
          })}
        </div>
      )}
      {treaty.history && (
        <TreatyComparison
          key={treaty.id}
          versions={treaty.history}
          amendment={treaty.amendment}
          parties={[...treaty.parties, ...(treaty.invited ?? [])]}
        />
      )}
      {(treaty.history?.length ?? 0) > 1 && (
        <div className={styles.group}>
          <div className={styles.groupTitle}>History</div>
          {treaty.history?.map((h) => (
            <span key={h.version} className={styles.meta}>
              v{h.version} · {label(h.proposed_by)} · {formatDateTime(h.at)}{h.signed_at && ` · in force from ${formatDateTime(h.signed_at)}`}
              {(h.add_parties ?? []).length > 0 && ` · adds ${(h.add_parties ?? []).map(label).join(', ')}`}
              {(h.left_parties ?? []).length > 0 && ` · ${(h.left_parties ?? []).map(label).join(', ')} left`} · {h.clauses.length} clause{h.clauses.length === 1 ? '' : 's'}: {h.clauses.map((c) => clauseLabel(c.type)).join(', ')}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
