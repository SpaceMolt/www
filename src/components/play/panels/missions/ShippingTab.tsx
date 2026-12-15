'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { Ban, ChevronLeft, ChevronRight, MapPin, PackageCheck, RotateCcw, Send, Truck, Undo2, X } from 'lucide-react'
import type {
  ShippingActiveContract,
  ShippingContractResponse,
  ShippingListing,
  ShippingQuote,
  ShippingSettlementResponse,
  ShippingTrackResponse,
  StorageResponse,
  ViewStorageResponse,
} from '@spacemolt/lib'
import { useAccountStore, useCargo, useCommandMutation, useCommandQuery, useLocationState, usePendingAction, usePlayer, useStations } from '@/lib/spacemolt'
import { titleCase } from '@/lib/format'
import { clauseTerms, type ClaimLaw } from '@/lib/treaties'
import { ConfirmAction, Credits, shared, useAction } from '../../shared'
import { useStationServices } from '../../hooks/useGates'
import { packageOptions, settleBlock, shipFormError, type ShipForm } from './logic'
import css from './missions.module.css'

type Actor = 'player' | 'faction'
type View = 'board' | 'hauls' | 'ship' | 'record'

/** `station`: needs a docked station with a mission service (the freight board and posting live there). */
const VIEWS: Array<{ id: View; label: string; station?: boolean }> = [
  { id: 'board', label: 'Board', station: true },
  { id: 'hauls', label: 'My hauls' },
  { id: 'ship', label: 'Ship a package', station: true },
  { id: 'record', label: 'Carrier record' },
]

const PER_PAGE = 10

/** "42 ticks (~7m)" at the default 10 s tick. */
const ticks = (n: number) => `${n} ticks (~${Math.max(1, Math.round((n * 10) / 60))}m)`

export function ShippingTab() {
  const player = usePlayer()
  const dockedAt = useLocationState()?.docked_at ?? null
  const hasMissions = useStationServices().includes('missions')
  const views = VIEWS.filter((v) => hasMissions || !v.station)
  const [picked, setView] = useState<View>('board')
  const view = views.some((v) => v.id === picked) ? picked : 'hauls'
  const [actor, setActor] = useState<Actor>('player')
  const hasFaction = Boolean(player?.faction_id)

  return (
    <>
      <div className={`${css.row} ${css.spread}`}>
        <div className={css.subTabs}>
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`${css.subTab} ${view === v.id ? css.subTabActive : ''}`}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
        {hasFaction && (
          <select
            className={shared.selectInput}
            value={actor}
            onChange={(e) => setActor(e.target.value as Actor)}
            aria-label="Act as"
            title="With Manage Treasury, you can accept freight for your faction without a Market Runner. Faction quotes, posts, and debt payments also need local faction market access."
          >
            <option value="player">As me</option>
            <option value="faction">As faction</option>
          </select>
        )}
      </div>
      {view === 'board' && <Board actor={actor} dockedAt={dockedAt} />}
      {view === 'hauls' && <Hauls dockedAt={dockedAt} />}
      {view === 'ship' && <ShipPackage actor={actor} dockedAt={dockedAt} />}
      {view === 'record' && (
        <>
          <CarrierRecord actor={actor} canPay={hasMissions} />
          <BlockedCarriers shipper={actor} />
        </>
      )}
    </>
  )
}

/** Public station directory (base id, name, system), loaded once per mount. */
function useStationDirectory() {
  return (useStations().data ?? []).filter((s) => !s.wrecked).map((s) => ({ base_id: s.base_id, base_name: s.name, system_name: s.system_name }))
}

function Board({ actor, dockedAt }: { actor: Actor; dockedAt: string | null }) {
  const mutate = useCommandMutation()
  const { run } = useAction()
  const pending = usePendingAction() !== null
  const [sort, setSort] = useState<'reward' | 'distance' | 'age'>('reward')
  const [level, setLevel] = useState<'' | 'standard' | 'priority'>('')
  const [destInput, setDestInput] = useState('')
  const stationNames = new Map(useStationDirectory().map((st) => [st.base_id, st.base_name]))
  const [dest, setDest] = useState('')
  const [shipperInput, setShipperInput] = useState('')
  const [shipper, setShipper] = useState('')
  // 'all' is list_all: every station's board whose origin and destination you have charted.
  const [scope, setScope] = useState<'here' | 'all'>('here')
  const [ineligible, setIneligible] = useState(false)
  const [page, setPage] = useState(1)

  const q = useCommandQuery(
    async (a) => {
      const params = {
        eligible_as: actor,
        sort,
        page,
        per_page: PER_PAGE,
        include_ineligible: ineligible,
        ...(level ? { filter_service_level: level } : {}),
        ...(dest ? { filter_destination: dest } : {}),
        ...(shipper ? { filter_shipper: shipper } : {}),
      }
      return (await (scope === 'all' ? a.commands.spacemolt_shipping.list_all(params) : a.commands.spacemolt_shipping.list(params))).structuredContent
    },
    [actor, sort, level, dest, shipper, scope, ineligible, page, dockedAt],
    { enabled: Boolean(dockedAt) },
  )

  const pages = Math.max(1, Math.ceil((q.data?.total ?? 0) / PER_PAGE))
  const applyFilters = () => {
    setPage(1)
    setDest(destInput.trim())
    setShipper(shipperInput.trim())
  }

  const accept = async (id: string) => {
    const r = await run(
      'accept',
      () => mutate((c) => c.spacemolt_shipping.accept({ shipment_id: id, carrier: actor }), { label: 'shipping_accept' }),
      () => `Freight accepted. The sealed package is in your ${actor === 'faction' ? 'faction ' : ''}storage here: withdraw it to haul.`,
    )
    if (r) q.refetch()
  }

  return (
    <>
      <div className={css.row}>
        <select className={shared.selectInput} value={scope} onChange={(e) => { setPage(1); setScope(e.target.value as typeof scope) }} aria-label="Board">
          <option value="here">This station</option>
          <option value="all">All charted stations</option>
        </select>
        <select className={shared.selectInput} value={sort} onChange={(e) => { setPage(1); setSort(e.target.value as typeof sort) }} aria-label="Sort by">
          <option value="reward">Highest reward</option>
          <option value="distance">Fewest jumps</option>
          <option value="age">Oldest first</option>
        </select>
        <select className={shared.selectInput} value={level} onChange={(e) => { setPage(1); setLevel(e.target.value as typeof level) }} aria-label="Service level">
          <option value="">Any service</option>
          <option value="standard">Standard</option>
          <option value="priority">Priority</option>
        </select>
        <input
          className={shared.textInput}
          placeholder="Destination station id"
          aria-label="Destination station id"
          value={destInput}
          onChange={(e) => setDestInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          onBlur={applyFilters}
        />
        <input
          className={shared.textInput}
          placeholder="Shipper"
          aria-label="Shipper (player, faction or station name)"
          value={shipperInput}
          onChange={(e) => setShipperInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          onBlur={applyFilters}
        />
        <label className={css.meta} title="Also list runs you cannot take, with the reason">
          <input type="checkbox" checked={ineligible} onChange={(e) => { setPage(1); setIneligible(e.target.checked) }} /> Show all runs
        </label>
        <button type="button" className={shared.refreshBtn} onClick={q.refetch} title="Refresh board">
          <RotateCcw size={12} />
        </button>
      </div>

      {q.loading && !q.data && <div className={css.hint}><span className={shared.spinner} /> Loading freight board...</div>}
      {q.error && <div className={css.hint}>{q.error}</div>}
      {q.data && q.data.shipments.length === 0 && (
        <div className={shared.emptyState}>{q.data.empty_reason ?? 'No freight posted here.'}</div>
      )}

      {q.data?.shipments.map((l) => (
        <ListingCard
          key={l.contract.id}
          listing={l}
          destName={stationNames.get(l.contract.destination_base_id)}
          // list_all runs are accepted at their origin station.
          originName={scope === 'all' ? stationNames.get(l.contract.origin_base_id) ?? l.contract.origin_base_id : undefined}
          blocked={!l.eligible ? l.ineligible_reason ?? 'You cannot take this run.' : l.contract.origin_base_id !== dockedAt ? 'Fly to the origin station to accept.' : null}
          disabled={pending}
          onAccept={() => accept(l.contract.id)}
        />
      ))}

      {pages > 1 && (
        <div className={`${css.row} ${css.spread}`}>
          <button type="button" className={shared.subtleBtn} disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={12} /> Prev
          </button>
          <span className={css.meta}>Page {page} / {pages} ({q.data?.total} runs)</span>
          <button type="button" className={shared.subtleBtn} disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next <ChevronRight size={12} />
          </button>
        </div>
      )}
    </>
  )
}

function ListingCard({ listing: l, destName, originName, blocked, disabled, onAccept }: {
  listing: ShippingListing
  destName?: string
  originName?: string
  /** Why Accept is off, or null. */
  blocked: string | null
  disabled: boolean
  onAccept: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const c = l.contract
  return (
    <div className={css.card}>
      <div className={`${css.row} ${css.spread}`}>
        <span className={css.name}><MapPin size={11} /> {originName ? `${originName} → ` : 'To '}{destName ?? c.destination_base_id}</span>
        <span className={`${css.value} ${css.good}`}>
          <Credits amount={c.base_reward} />{c.max_speed_bonus > 0 && <> + up to <Credits amount={c.max_speed_bonus} /></>}
        </span>
      </div>
      <div className={css.row}>
        <span className={css.meta}>{c.route_hops ?? '?'} jumps</span>
        <span className={css.meta}>{c.service_level}</span>
        <span className={css.meta}>tier {c.risk_band}</span>
        <span className={css.meta}>{c.insurable && c.covered_value ? <>insured <Credits amount={c.covered_value} /></> : 'uninsured'}</span>
        <span className={css.meta}>from {c.shipper.name ?? c.shipper.id}</span>
      </div>
      {l.warning && <div className={`${css.hint} ${css.warn}`}>{l.warning}</div>}
      <div className={css.meta}>
        Full bonus within {ticks(l.target_ticks)}; deadline {ticks(l.deadline_ticks)}; recovery {ticks(l.recovery_ticks)} after that.
      </div>
      {confirming ? (
        <ConfirmHaul
          contract={c}
          disabled={disabled || Boolean(blocked)}
          onConfirm={() => {
            setConfirming(false)
            onAccept()
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <>
          <button type="button" className={shared.accentBtn} disabled={disabled || Boolean(blocked)} title={blocked ?? undefined} onClick={() => setConfirming(true)}>
            <Truck size={12} /> Accept haul
          </button>
          {blocked && <span className={css.meta}>{blocked}</span>}
        </>
      )}
    </div>
  )
}

type ShipmentCustoms = { system_id: string; faction_id: string; faction_tag: string; rules: ClaimLaw[] }

export function RouteCustoms({ entries }: { entries?: ShipmentCustoms[] }) {
  if (!entries?.length) {
    return <div className={css.hint}>No restrictions listed. The route can include uncharted systems.</div>
  }
  return (
    <div className={`${css.card} ${css.cardWarn}`}>
      <div className={`${css.name} ${css.warn}`}>Public customs rules along this route</div>
      {entries.map((entry) => (
        <div key={`${entry.system_id}:${entry.faction_id}`}>
          <div className={css.name}>{titleCase(entry.system_id)} · [{entry.faction_tag || entry.faction_id}]</div>
          <div className={css.value} style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
            {clauseTerms({ type: 'law_code', law_schedule: entry.rules })}
          </div>
        </div>
      ))}
      <div className={css.hint}>These rules reveal nothing about the sealed package. Check your permits before departure.</div>
    </div>
  )
}

// Fetch the public schedule only for a haul the pilot is about to accept.
function ConfirmHaul({ contract, disabled, onConfirm, onCancel }: {
  contract: ShippingListing['contract']
  disabled: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const preview = useCommandQuery<ShippingContractResponse & { route_customs?: ShipmentCustoms[] } | undefined>(
    async (account) => (await account.commands.spacemolt_shipping.get({ shipment_id: contract.id })).structuredContent,
    [contract.id],
  )
  const withdrawn = preview.data && preview.data.contract.status !== 'posted'
  return (
    <>
      {preview.loading ? <div className={css.hint} role="status">Checking route customs…</div>
        : withdrawn ? <div className={css.warn}>This haul is no longer available.</div>
        : !preview.data ? <div className={css.warn}>Route customs unavailable. Check local laws before departure.</div>
        : <RouteCustoms entries={preview.data.route_customs} />}
      <ConfirmAction
        variant="accent"
        message={`If you break the seal, lose the box or miss the recovery window, you owe ${contract.failure_debt.toLocaleString()} cr in freight debt.`}
        confirmLabel="Accept"
        confirmDisabled={disabled || preview.loading || withdrawn}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </>
  )
}

type Settle = 'deliver' | 'return' | 'cancel' | 'reclaim'

function settlementText(kind: Settle, d?: ShippingSettlementResponse): string {
  if (!d) return `Shipment ${kind} done.`
  const parts = [
    d.carrier_payout ? `paid ${d.carrier_payout.toLocaleString()} cr` : '',
    d.shipper_refund ? `refunded ${d.shipper_refund.toLocaleString()} cr to the shipper` : '',
    d.debt_created ? `late fee ${d.debt_created.toLocaleString()} cr added as freight debt` : '',
    d.claim_repaid ? `repaid ${d.claim_repaid.toLocaleString()} cr insurance claim` : '',
    d.claim_debt ? `${d.claim_debt.toLocaleString()} cr of the claim added as freight debt` : '',
  ].filter(Boolean)
  const verb = { deliver: 'Delivered', return: 'Returned', cancel: 'Canceled', reclaim: 'Reclaimed' }[kind]
  return `${verb}${d.late ? ' late' : ''}${parts.length ? `: ${parts.join(', ')}` : ''}.`
}

function Hauls({ dockedAt }: { dockedAt: string | null }) {
  const q = useCommandQuery(
    async (a) => (await a.commands.spacemolt_shipping.active()).structuredContent,
    [],
    { refreshOnSections: ['cargo', 'location'] },
  )
  const shipments = q.data?.shipments ?? []

  return (
    <>
      {q.loading && !q.data && <div className={css.hint}><span className={shared.spinner} /> Loading your contracts...</div>}
      {q.error && <div className={css.hint}>{q.error}</div>}
      {q.data && shipments.length === 0 && (
        <div className={shared.emptyState}>{q.data.message ?? 'No live freight contracts. Accept a haul from a station board, or ship a package.'}</div>
      )}
      {shipments.map((s) => (
        <HaulCard key={s.contract.id} entry={s} dockedAt={dockedAt} onSettled={q.refetch} />
      ))}
    </>
  )
}

function HaulCard({ entry: s, dockedAt, onSettled }: { entry: ShippingActiveContract; dockedAt: string | null; onSettled: () => void }) {
  const store = useAccountStore()
  const mutate = useCommandMutation()
  const { run } = useAction()
  const pending = usePendingAction() !== null
  const [confirmKind, setConfirmKind] = useState<Settle | null>(null)
  const [tracked, setTracked] = useState<ShippingTrackResponse | null>(null)

  const settle = async (kind: Settle) => {
    setConfirmKind(null)
    const r = await run(
      kind,
      () => mutate((c) => c.spacemolt_shipping[kind]({ shipment_id: s.contract.id }), { label: `shipping_${kind}` }),
      (r) => settlementText(kind, r.delta.details),
    )
    if (r) onSettled()
  }

  const track = () =>
    run('track', async () => setTracked((await store.account.commands.spacemolt_shipping.track({ shipment_id: s.contract.id, limit: 20 })).structuredContent ?? null))

  const c = s.contract
  const isCarrier = s.role === 'carrier' && c.status === 'in_transit'
  const canCancel = s.role === 'shipper' && c.status === 'posted'
  // A defaulted contract is listed while its sealed package is still the shipper's to take back.
  const canReclaim = s.role === 'shipper' && c.status === 'defaulted'
  const destination = s.destination_name ?? c.destination_base_id
  const origin = s.origin_name ?? c.origin_base_id
  const deliverBlock = settleBlock({ station: c.destination_base_id, stationName: destination, dockedAt, hasPackage: s.package_in_your_cargo })
  const returnBlock = settleBlock({ station: c.origin_base_id, stationName: origin, dockedAt, hasPackage: s.package_in_your_cargo })
  // Deliver and Return settle only at their own station; elsewhere the hint names where to go.
  const atDestination = isCarrier && dockedAt === c.destination_base_id
  const atOrigin = isCarrier && dockedAt === c.origin_base_id
  const lateFee = s.late_fee_if_delivered_now ?? 0
  const confirmText: Record<Settle, string> = {
    deliver: `Deliver late? You get no reward and owe a ${lateFee.toLocaleString()} cr late fee (instead of ${s.failure_debt.toLocaleString()} cr on default).`,
    return: s.late
      ? `Return to ${origin}? You get no reward and owe a ${lateFee.toLocaleString()} cr late fee.`
      : `Return to ${origin}? You give up the ${c.base_reward.toLocaleString()} cr reward.`,
    cancel: `Cancel this posting? Reward, bonus and premium are refunded; the ${c.service_fee.toLocaleString()} cr service fee is not.`,
    reclaim: `Reclaim the package from station storage here into your storage?${c.claim_paid ? ` You repay the ${c.claim_paid.toLocaleString()} cr insurance claim.` : ''}`,
  }

  return (
    <div className={`${css.card} ${s.late ? css.cardWarn : ''}`}>
      <div className={`${css.row} ${css.spread}`}>
        <span className={css.name}>{origin} &rarr; {destination}</span>
        <span className={shared.badge}>{s.role.replace('_', ' ')} / {c.status.replace('_', ' ')}</span>
      </div>
      <div className={css.row}>
        {s.destination_system && <span className={css.meta}>[{s.destination_system}]</span>}
        {c.status === 'in_transit' && (
          <span className={css.meta}>
            {s.late ? `overdue: ${ticks(s.ticks_to_recovery_deadline)} left to recover` : `${ticks(s.ticks_to_deadline)} to deadline`}
          </span>
        )}
        {c.status === 'in_transit' && !s.late && (
          <span className={`${css.value} ${css.good}`}>pays <Credits amount={s.payout_if_delivered_now} /> now</span>
        )}
        {s.last_known_location && <span className={css.meta}>last seen {titleCase(s.last_known_location)}</span>}
      </div>

      {confirmKind ? (
        <ConfirmAction
          message={confirmText[confirmKind]}
          confirmLabel={{ deliver: 'Deliver', return: 'Return', cancel: 'Cancel posting', reclaim: 'Reclaim' }[confirmKind]}
          cancelLabel="Back"
          onConfirm={() => settle(confirmKind)}
          onCancel={() => setConfirmKind(null)}
        />
      ) : (
        <div className={css.row}>
          {atDestination && (
            <button
              type="button"
              className={shared.confirmBtn}
              disabled={pending || Boolean(deliverBlock)}
              title={deliverBlock ?? undefined}
              onClick={() => (s.late ? setConfirmKind('deliver') : settle('deliver'))}
            >
              <PackageCheck size={12} /> Deliver
            </button>
          )}
          {atOrigin && (
            <button
              type="button"
              className={shared.subtleBtn}
              disabled={pending || Boolean(returnBlock)}
              title={returnBlock ?? undefined}
              onClick={() => setConfirmKind('return')}
            >
              <Undo2 size={12} /> Return
            </button>
          )}
          {canCancel && (
            <button type="button" className={shared.dangerBtn} disabled={pending} onClick={() => setConfirmKind('cancel')}>
              <X size={12} /> Cancel posting
            </button>
          )}
          {canReclaim && (
            <button type="button" className={shared.accentBtn} disabled={pending || !dockedAt} title={dockedAt ? undefined : 'Dock where the package sits first.'} onClick={() => setConfirmKind('reclaim')}>
              <Undo2 size={12} /> Reclaim
            </button>
          )}
          <button type="button" className={shared.subtleBtn} onClick={tracked ? () => setTracked(null) : track}>
            <MapPin size={12} /> {tracked ? 'Hide track' : 'Track'}
          </button>
        </div>
      )}
      <div className={css.hint}>{s.next_step}</div>

      {tracked && (
        <div className={css.events}>
          {tracked.events.length === 0 && <span className={css.meta}>No beacon samples yet.</span>}
          {tracked.events.map((e) => (
            <span key={e.id} className={css.meta}>
              tick {e.observed_tick}: {e.class.replace(/_/g, ' ')}
              {e.base_id ? ` @ ${e.base_id}` : e.poi_id ? ` @ ${e.poi_id}` : ''}
              {e.system_id ? ` [${e.system_id}]` : ''}
              {e.custodian ? ` held by ${e.custodian.kind} ${e.custodian.id}` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

type FactionStorageView = Extract<StorageResponse, { hint: string; faction_id: string }>

type ShipFormState = ShipForm & {
  serviceLevel: 'standard' | 'priority'
  insured: boolean
  invitedType: Actor
}

const EMPTY_FORM: ShipFormState = {
  packageId: '',
  destination: '',
  baseReward: '',
  speedBonus: '',
  visibility: 'public',
  invitedId: '',
  serviceLevel: 'standard',
  insured: false,
  invitedType: 'player',
  recipientType: '',
  recipientId: '',
  maxRecentDefaults: '',
}

function ShipPackage({ actor, dockedAt }: { actor: Actor; dockedAt: string | null }) {
  const store = useAccountStore()
  const mutate = useCommandMutation()
  const pending = usePendingAction() !== null
  const cargo = useCargo()
  const [form, setForm] = useState<ShipFormState>(EMPTY_FORM)
  const [quote, setQuote] = useState<{ key: string; quote: ShippingQuote } | null>(null)
  const { busy, run } = useAction()
  const quoting = busy === 'quote'
  const [confirming, setConfirming] = useState(false)

  const storageQ = useCommandQuery(
    async (a) => (await a.commands.spacemolt_storage.view()).structuredContent as ViewStorageResponse | undefined,
    [dockedAt],
    { enabled: Boolean(dockedAt), refreshOnSections: ['cargo'] },
  )
  // A faction shipper can also ship packages from the faction store and its buckets.
  const factionQ = useCommandQuery(
    async (a) => (await a.commands.spacemolt_storage.view({ target: 'faction' })).structuredContent as FactionStorageView | undefined,
    [dockedAt, actor],
    { enabled: Boolean(dockedAt) && actor === 'faction', refreshOnSections: ['cargo'] },
  )
  const factionStore = actor === 'faction' && factionQ.data
    ? [{ items: factionQ.data.items }, ...(factionQ.data.buckets ?? []).map((b) => ({ bucket: b.id, items: b.items }))]
    : []
  const options = packageOptions({ cargo: cargo ?? [], storage: storageQ.data?.items ?? [], faction: factionStore })
  // Every public station is a destination; the field still takes any typed id.
  const directory = useStationDirectory()
  const stations = [...new Map([...(storageQ.data?.locations ?? []), ...directory].map((s) => [s.base_id, s])).values()]
    .sort((a, b) => a.base_name.localeCompare(b.base_name))

  const set = <K extends keyof ShipFormState>(k: K, v: ShipFormState[K]) => setForm((f) => ({ ...f, [k]: v }))
  const picked = options.find((o) => o.item_id === form.packageId)
  // A package picked as faction then hidden by switching to "As me" must not post from the wrong store.
  const formError = shipFormError({ ...form, packageId: picked ? form.packageId : '' })
  const source = picked?.source ?? 'cargo'
  const params = {
    package_id: form.packageId,
    destination_base_id: form.destination.trim(),
    base_reward: Number(form.baseReward),
    ...(form.speedBonus.trim() ? { speed_bonus: Number(form.speedBonus) } : {}),
    service_level: form.serviceLevel,
    insured: form.insured,
    visibility: form.visibility,
    source,
    ...(picked?.bucket ? { source_bucket_id: picked.bucket } : {}),
    shipper: actor,
    ...(form.visibility === 'invited' ? { invited_carrier_type: form.invitedType, invited_carrier_id: form.invitedId.trim() } : {}),
    // A station recipient must be the destination station itself.
    ...(form.recipientType ? { recipient_type: form.recipientType, recipient_id: form.recipientType === 'station' ? form.destination.trim() : form.recipientId?.trim() } : {}),
    ...(form.maxRecentDefaults?.trim() ? { max_recent_defaults: Number(form.maxRecentDefaults) } : {}),
  }
  const key = JSON.stringify(params)
  const current = quote?.key === key ? quote.quote : null

  const getQuote = () =>
    run('quote', async () => {
      const r = await store.account.commands.spacemolt_shipping.quote(params)
      if (r.structuredContent) setQuote({ key, quote: r.structuredContent.quote })
    })

  const post = async (total: number) => {
    setConfirming(false)
    const r = await run(
      'post',
      () => mutate((c) => c.spacemolt_shipping.post({ ...params, max_total_cost: total }), { label: 'shipping_post' }),
      (r) => `Shipment posted (${r.delta.details?.contract.id ?? 'ok'}). Track it under My hauls.`,
    )
    if (!r) return
    setForm(EMPTY_FORM)
    setQuote(null)
    storageQ.refetch()
  }

  return (
    <>
      <div className={css.hint}>
        Seal goods into a package first: select them in Storage and use Pack. You pay the reward into escrow, plus a service fee (5% of reward + bonus, 25 cr minimum) and any insurance premium.
      </div>
      <div className={css.form}>
        <span className={css.label}>Package</span>
        <select className={shared.selectInput} value={form.packageId} onChange={(e) => set('packageId', e.target.value)} aria-label="Package">
          <option value="">{options.length ? 'Pick a sealed package' : 'No sealed packages in cargo or storage'}</option>
          {options.map((o) => (
            <option key={`${o.source}:${o.item_id}`} value={o.item_id}>
              {o.label} ({o.source}{o.bucket ? ` bucket ${factionQ.data?.buckets?.find((b) => b.id === o.bucket)?.name ?? o.bucket}` : ''})
            </option>
          ))}
        </select>

        <span className={css.label}>Destination</span>
        <input
          className={shared.textInput}
          list="shipping-stations"
          placeholder="Pick a station, or type a base or POI id"
          aria-label="Destination"
          value={form.destination}
          onChange={(e) => set('destination', e.target.value)}
        />
        <datalist id="shipping-stations">
          {stations.map((s) => (
            <option key={s.base_id} value={s.base_id}>{`${s.base_name} (${s.system_name})`}</option>
          ))}
        </datalist>

        <span className={css.label}>Recipient</span>
        <div className={css.row}>
          <select className={shared.selectInput} value={form.recipientType} onChange={(e) => set('recipientType', e.target.value as ShipFormState['recipientType'])} aria-label="Recipient type">
            <option value="">Back to me</option>
            <option value="player">Player</option>
            <option value="faction">Faction</option>
            <option value="station">The destination station</option>
          </select>
          {(form.recipientType === 'player' || form.recipientType === 'faction') && (
            <input className={shared.textInput} placeholder={`${form.recipientType === 'player' ? 'Player' : 'Faction'} id`} value={form.recipientId} onChange={(e) => set('recipientId', e.target.value)} aria-label="Recipient id" />
          )}
        </div>

        <span className={css.label}>Reward (cr)</span>
        <input className={shared.textInput} inputMode="numeric" value={form.baseReward} onChange={(e) => set('baseReward', e.target.value)} aria-label="Reward (cr)" />

        <span className={css.label}>Speed bonus (cr)</span>
        <input
          className={shared.textInput}
          inputMode="numeric"
          placeholder="optional"
          aria-label="Speed bonus (cr)"
          value={form.speedBonus}
          onChange={(e) => set('speedBonus', e.target.value)}
        />

        <span className={css.label}>Service</span>
        <select className={shared.selectInput} value={form.serviceLevel} onChange={(e) => set('serviceLevel', e.target.value as ShipFormState['serviceLevel'])} aria-label="Service">
          <option value="standard">Standard</option>
          <option value="priority">Priority (tighter window)</option>
        </select>

        <span className={css.label}>Insurance</span>
        <label className={css.meta}>
          <input type="checkbox" checked={form.insured} onChange={(e) => set('insured', e.target.checked)} /> Insure the cargo
        </label>

        <span className={css.label}>Visibility</span>
        <select className={shared.selectInput} value={form.visibility} onChange={(e) => set('visibility', e.target.value as ShipForm['visibility'])} aria-label="Visibility">
          <option value="public">Public</option>
          <option value="faction">Faction</option>
          <option value="allies">Allies</option>
          <option value="invited">Invited carrier only</option>
        </select>

        <span className={css.label}>Max recent defaults</span>
        <input
          className={shared.textInput}
          inputMode="numeric"
          placeholder="optional: refuse carriers with more in 7 days"
          aria-label="Max recent defaults"
          value={form.maxRecentDefaults}
          onChange={(e) => set('maxRecentDefaults', e.target.value)}
        />

        {form.visibility === 'invited' && (
          <>
            <span className={css.label}>Invited carrier</span>
            <div className={css.row}>
              <select className={shared.selectInput} value={form.invitedType} onChange={(e) => set('invitedType', e.target.value as Actor)} aria-label="Invited carrier type">
                <option value="player">Player</option>
                <option value="faction">Faction</option>
              </select>
              <input className={shared.textInput} placeholder="Player or faction id" value={form.invitedId} onChange={(e) => set('invitedId', e.target.value)} aria-label="Invited carrier id" />
            </div>
          </>
        )}
      </div>

      {formError && <div className={css.hint}>{formError}</div>}
      <div className={css.row}>
        <button type="button" className={shared.actionBtn} disabled={Boolean(formError) || quoting} onClick={getQuote}>
          {quoting ? <span className={shared.spinner} /> : <RotateCcw size={12} />} Get quote
        </button>
      </div>

      {current && <QuoteView quote={current} />}
      {current &&
        (confirming ? (
          <ConfirmAction
            variant="accent"
            message={`Post this shipment for ${current.total_cost.toLocaleString()} cr total?`}
            confirmLabel="Post"
            onConfirm={() => post(current.total_cost)}
            onCancel={() => setConfirming(false)}
          />
        ) : (
          <button type="button" className={shared.accentBtn} disabled={pending} onClick={() => setConfirming(true)}>
            <Send size={12} /> Post shipment (<Credits amount={current.total_cost} />)
          </button>
        ))}
      {quote && !current && <div className={css.hint}>The form changed since the last quote. Get a new quote to post.</div>}
    </>
  )
}

function KeyValues({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <div className={css.kv}>
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <span className={css.label}>{k}</span>
          <span className={css.value}>{v}</span>
        </Fragment>
      ))}
    </div>
  )
}

function QuoteView({ quote: q }: { quote: ShippingQuote }) {
  const rows: Array<[string, ReactNode]> = [
    ['Route', `${q.route_hops} jumps, ${q.service_level}`],
    ['Windows', `full bonus ${ticks(q.target_ticks)}, deadline ${ticks(q.deadline_ticks)}, recovery +${ticks(q.recovery_ticks)}`],
    ['Appraised value', <Credits amount={q.appraised_value} />],
    [
      'Insurance',
      q.insurance_selected && q.insurable ? (
        <>covers <Credits amount={q.covered_value} /></>
      ) : (
        q.uninsurable_reason ?? (q.insurable ? 'not selected' : 'not insurable')
      ),
    ],
    ['Reward', <Credits amount={q.base_reward} />],
    ['Speed bonus', <Credits amount={q.max_speed_bonus} />],
    ['Service fee', <Credits amount={q.service_fee} />],
    ['Premium', <Credits amount={q.premium} />],
    ['Total cost', <strong><Credits amount={q.total_cost} /></strong>],
    [
      'Going rate',
      q.estimate_samples > 0 ? (
        <><Credits amount={q.estimated_reward} /> ({q.estimate_samples} recent runs)</>
      ) : (
        'not enough data yet: name your own price'
      ),
    ],
    ['Carrier tier', `${q.required_carrier_tier} or better`],
    ['Carrier liability', <Credits amount={q.failure_debt} />],
  ]
  return (
    <div className={css.card}>
      <KeyValues rows={rows} />
      {q.consequences && <div className={css.hint}>{q.consequences}</div>}
    </div>
  )
}

/** `canPay`: docked at a station with a mission service, where freight debt is settled. */
function CarrierRecord({ actor, canPay }: { actor: Actor; canPay: boolean }) {
  const mutate = useCommandMutation()
  const { run } = useAction()
  const pending = usePendingAction() !== null
  const [amount, setAmount] = useState('')
  const [confirming, setConfirming] = useState(false)
  const q = useCommandQuery(
    async (a) => (await a.commands.spacemolt_shipping.profile({ carrier: actor })).structuredContent,
    [actor],
  )

  if (q.loading && !q.data) return <div className={css.hint}><span className={shared.spinner} /> Loading carrier record...</div>
  if (q.error) return <div className={css.hint}>{q.error}</div>
  if (!q.data) return null

  const { profile: p, progression: g, capacity: cap, debts } = q.data
  const owed = p.outstanding_debt
  const amountValid = !amount.trim() || (/^\d+$/.test(amount.trim()) && Number(amount) > 0)
  const payAmount = amount.trim() ? Math.min(Number(amount), owed) : owed

  const pay = async () => {
    setConfirming(false)
    const r = await run(
      'pay',
      () => mutate((c) => c.spacemolt_shipping.pay_debt({ carrier: actor, ...(amount.trim() ? { amount: Number(amount) } : {}) }), { label: 'shipping_pay_debt' }),
      (r) => `Paid ${(r.delta.details?.amount_paid ?? 0).toLocaleString()} cr of freight debt.`,
    )
    if (!r) return
    setAmount('')
    q.refetch()
  }

  const rows: Array<[string, ReactNode]> = [
    ['Tier', p.tier],
    ['Delivered', `${p.successful_deliveries} runs (${p.priority_deliveries} priority), ${p.delivered_value.toLocaleString()} cr value`],
    ['Late / returns', `${p.late_deliveries} late, ${p.returns} returned`],
    ['Breaches / defaults', `${p.breaches} / ${p.defaults}`],
    [
      'Next tier',
      g.at_maximum_tier
        ? 'at maximum tier'
        : `${g.next_tier}: ${g.remaining_successful_deliveries} more runs, ${g.remaining_delivered_value.toLocaleString()} cr more value`,
    ],
    ['Contracts', `${cap.active_contracts} active`],
    [
      'Liability',
      cap.liability_unlimited
        ? `${cap.active_liability.toLocaleString()} cr (no limit)`
        : `${cap.active_liability.toLocaleString()} / ${(cap.aggregate_liability_limit ?? 0).toLocaleString()} cr, per package ${(cap.single_package_liability_limit ?? 0).toLocaleString()} cr`,
    ],
    ['Outstanding debt', <Credits amount={owed} />],
  ]

  return (
    <>
      <div className={css.card}>
        <KeyValues rows={rows} />
      </div>
      {q.data.debt_blocks_acceptance && <div className={`${css.hint} ${css.warn}`}>{q.data.debt_block_reason ?? 'Unpaid freight debt blocks new hauls.'}</div>}

      {debts.filter((d) => d.outstanding > 0).map((d) => (
        <div key={d.id} className={css.card}>
          <div className={`${css.row} ${css.spread}`}>
            <span className={css.meta}>Shipment {d.shipment_id}</span>
            <span className={`${css.value} ${css.warn}`}><Credits amount={d.outstanding} /> of <Credits amount={d.original} /></span>
          </div>
          <span className={css.meta}>owed to {d.creditor.kind} {d.creditor.id}</span>
        </div>
      ))}

      {owed > 0 && !canPay && <div className={css.hint}>Pay at any station with a mission service.</div>}
      {owed > 0 && canPay && (
        <>
          <div className={css.row}>
            <input
              className={shared.textInput}
              inputMode="numeric"
              placeholder={`Amount (blank = all ${owed.toLocaleString()} cr)`}
              aria-label="Amount to settle"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {!confirming && (
              <button
                type="button"
                className={shared.warningBtn}
                disabled={pending || !amountValid}
                onClick={() => setConfirming(true)}
              >
                Pay debt
              </button>
            )}
          </div>
          {confirming && (
            <ConfirmAction
              variant="accent"
              message={`Pay ${payAmount.toLocaleString()} cr of freight debt?`}
              confirmLabel="Pay"
              onConfirm={pay}
              onCancel={() => setConfirming(false)}
            />
          )}
        </>
      )}
    </>
  )
}

/** Carriers kept off every listing the shipper posts (block_carrier / unblock_carrier / list_blocked). */
function BlockedCarriers({ shipper }: { shipper: Actor }) {
  const mutate = useCommandMutation()
  const { run } = useAction()
  const pending = usePendingAction() !== null
  const [type, setType] = useState<Actor>('player')
  const [id, setId] = useState('')
  const q = useCommandQuery(
    async (a) => (await a.commands.spacemolt_shipping.list_blocked({ shipper })).structuredContent,
    [shipper],
  )

  const change = async (action: 'block_carrier' | 'unblock_carrier', carrier: { kind: string; id: string; name?: string }) => {
    const r = await run(
      action,
      () => mutate((c) => c.spacemolt_shipping[action]({ shipper, blocked_carrier_type: carrier.kind as Actor, blocked_carrier_id: carrier.id }), { label: `shipping_${action}` }),
      `${action === 'block_carrier' ? 'Blocked' : 'Unblocked'} ${carrier.name ?? carrier.id}.`,
    )
    if (!r) return
    setId('')
    q.refetch()
  }

  return (
    <div className={css.card}>
      <span className={css.name}>Blocked carriers</span>
      <span className={css.meta}>A blocked carrier cannot see or accept your listings. Blocking a faction covers its members.</span>
      {q.error && <span className={css.meta}>{q.error}</span>}
      {q.data?.blocked.length === 0 && <span className={css.meta}>None.</span>}
      {q.data?.blocked.map((b) => (
        <div key={`${b.kind}:${b.id}`} className={`${css.row} ${css.spread}`}>
          <span className={css.meta}>{b.kind} {b.name ?? b.id}</span>
          <button type="button" className={shared.subtleBtn} disabled={pending} onClick={() => change('unblock_carrier', b)}>
            <X size={12} /> Unblock
          </button>
        </div>
      ))}
      <div className={css.row}>
        <select className={shared.selectInput} value={type} onChange={(e) => setType(e.target.value as Actor)} aria-label="Carrier type">
          <option value="player">Player</option>
          <option value="faction">Faction</option>
        </select>
        <input className={shared.textInput} placeholder="Player or faction id" value={id} onChange={(e) => setId(e.target.value)} aria-label="Carrier id" />
        <button type="button" className={shared.warningBtn} disabled={pending || !id.trim()} onClick={() => change('block_carrier', { kind: type, id: id.trim() })}>
          <Ban size={12} /> Block
        </button>
      </div>
    </div>
  )
}
