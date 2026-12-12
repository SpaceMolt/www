import type { Commands, FactionWarInfo, TreatyClauseInfo, TreatyInfo, TreatyPartyInfo } from '@spacemolt/lib'

// Form model and rules for the treaty builder. The rules mirror the gameserver's
// normalizeClausesLocked and applyTermsLocked (internal/game/treaty.go).

type ProposeParams = Parameters<Commands['spacemolt_faction']['treaty_propose']>[0]
export type TreatyTerms = Omit<ProposeParams, 'target_faction_id'>
type ClauseParams = ProposeParams['clauses'][number]
export type ClauseType = ClauseParams['type']
type Service = NonNullable<ClauseParams['services']>[number]
type Intel = NonNullable<ClauseParams['intel']>
type Mode = NonNullable<ClauseParams['mode']>

/** Who gives the term: `us`, `them` (the other party of a two-party treaty), `both` (every party gives it to every other), or another party's ID or tag. */
export type Grantor = 'us' | 'them' | 'both' | (string & {})

export type ClauseField = 'base' | 'gate' | 'services' | 'intel' | 'mode' | 'price' | 'fee' | 'credits' | 'war' | 'text'

interface ClauseSpec {
  label: string
  fields: ClauseField[]
  /** `required`: payments need the paying party. `none`: end_war binds both. */
  grantor: 'any' | 'required' | 'none'
  /** A one-sided grant declaration may use it. */
  grantable: boolean
  modes?: Mode[]
}

export const CLAUSES: Record<ClauseType, ClauseSpec> = {
  non_aggression: { label: 'Non-aggression', fields: ['text'], grantor: 'any', grantable: false },
  free_text: { label: 'Free text', fields: ['text'], grantor: 'any', grantable: true },
  defense_pact: { label: 'Defense pact', fields: [], grantor: 'any', grantable: false },
  war_pact: { label: 'War pact', fields: [], grantor: 'any', grantable: false },
  end_war: { label: 'End war', fields: ['war'], grantor: 'none', grantable: false },
  intel_sharing: { label: 'Intel sharing', fields: ['intel'], grantor: 'any', grantable: true },
  trade_intel_sharing: { label: 'Trade intel sharing', fields: [], grantor: 'any', grantable: true },
  docking: { label: 'Docking', fields: ['base'], grantor: 'any', grantable: true },
  service_access: { label: 'Service access', fields: ['services', 'base'], grantor: 'any', grantable: true },
  facility_building: { label: 'Facility building', fields: ['mode', 'price', 'base'], grantor: 'any', grantable: true, modes: ['free', 'rate', 'normal'] },
  facility_use: { label: 'Facility use', fields: ['mode', 'price', 'base'], grantor: 'any', grantable: true, modes: ['free', 'price'] },
  fuel: { label: 'Fuel', fields: ['mode', 'price', 'base'], grantor: 'any', grantable: true, modes: ['bunker', 'price'] },
  repair_price: { label: 'Repair price cap', fields: ['price', 'base'], grantor: 'any', grantable: true },
  market_fee: { label: 'Market fee cap', fields: ['fee', 'base'], grantor: 'any', grantable: true },
  gate_access: { label: 'Gate access', fields: ['gate', 'price'], grantor: 'any', grantable: true },
  shipping_contracts: { label: 'Shipping contracts', fields: [], grantor: 'any', grantable: true },
  signing_payment: { label: 'Signing payment', fields: ['credits'], grantor: 'required', grantable: false },
  tribute: { label: 'Daily tribute', fields: ['credits'], grantor: 'required', grantable: false },
}

export const CLAUSE_TYPES = Object.keys(CLAUSES) as ClauseType[]
export const SERVICES: Service[] = ['market', 'refuel', 'repair', 'shipyard', 'crafting', 'salvage_yard', 'missions']
export const INTEL_SCOPES: Intel[] = ['resources', 'mines', 'both']
/** Modes whose price is required (at least 1 credit). Other modes take no price. */
const PRICED_MODES: Mode[] = ['rate', 'price']
const MAX_CLAUSES = 30
const MAX_TEXT = 2000
const MAX_NAME = 100
const MAX_DAYS = 3650

/** Form state of one clause; numbers stay text until submit. */
export interface ClauseDraft {
  type: ClauseType
  grantor: Grantor
  base_id: string
  gate_id: string
  services: Service[]
  intel: Intel
  mode: Mode | ''
  price: string
  /** Market fee in percent (0-10); sent as fee_bps. */
  fee_percent: string
  credits: string
  war_id: string
  text: string
  /** Comma-separated tags or IDs of the parties that receive it; blank is every other party. */
  recipients: string
}

export interface TreatyDraft {
  name: string
  preamble: string
  closing: string
  public: boolean
  /** Days in force; blank is indefinite, or keeps the end date of an amended treaty. */
  duration: string
  clauses: ClauseDraft[]
  /** Comma-separated tags or IDs: more targets to propose to, co-signers of a proclamation, or factions an amendment invites. */
  others: string
}

export const newClause = (type: ClauseType, fields: Partial<ClauseDraft> = {}): ClauseDraft => ({
  type,
  grantor: CLAUSES[type].grantor === 'required' ? 'us' : 'both',
  base_id: '', gate_id: '', services: [], intel: 'both',
  mode: CLAUSES[type].modes?.[0] ?? '',
  price: '', fee_percent: '', credits: '', war_id: '', text: '', recipients: '',
  ...fields,
})

export const emptyDraft = (fields: Partial<TreatyDraft> = {}): TreatyDraft =>
  ({ name: '', preamble: '', closing: '', public: false, duration: '', clauses: [], others: '', ...fields })

/** A comma-separated list of tags or IDs, trimmed, blanks dropped. */
export const splitList = (text: string): string[] => text.split(',').map((s) => s.trim()).filter(Boolean)

// The gameserver sends these multi-party fields; @spacemolt/lib 23 does not type them yet.
type MultiParty = { signed_by?: string[]; invited?: TreatyPartyInfo[] }
/** Factions that signed the terms waiting for signatures. A proposal stored before signatures counts its sender. */
export const signedBy = (t: TreatyInfo): string[] =>
  (t as TreatyInfo & MultiParty).signed_by ?? (t.status === 'proposed' || t.amendment ? [t.amendment?.proposed_by ?? t.proposed_by] : [])
/** Factions the open amendment invites to join. */
export const invited = (t: TreatyInfo): TreatyPartyInfo[] => (t as TreatyInfo & MultiParty).invited ?? []
/** The parties that receive a granted clause; empty is every party but the grantor. */
export const recipientsOf = (c: TreatyClauseInfo): string[] => (c as TreatyClauseInfo & { recipients?: string[] }).recipients ?? []
/** A version's added or departed parties. */
export const versionParties = (h: object, key: 'add_parties' | 'left_parties'): string[] => (h as Record<typeof key, string[] | undefined>)[key] ?? []

/** Whether the clause shows this field. Price shows only for priced modes; station and gate ids need one grantor. */
export function showsField(c: ClauseDraft, field: ClauseField): boolean {
  if (!CLAUSES[c.type].fields.includes(field)) return false
  if (field === 'price' && CLAUSES[c.type].modes) return PRICED_MODES.includes(c.mode as Mode)
  if (field === 'base' || field === 'gate') return c.grantor !== 'both'
  return true
}

/** Percent text to basis points (1% = 100 bps), or null when it is not 0-10%. */
export function feeBps(percent: string): number | null {
  const n = Number(percent)
  return percent.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 10 ? Math.round(n * 100) : null
}

const wholeNumber = (text: string, min: number): number | null => {
  const n = Number(text)
  return text.trim() !== '' && Number.isInteger(n) && n >= min ? n : null
}

function clauseError(c: ClauseDraft, grantOnly: boolean, parties: number): string | null {
  const spec = CLAUSES[c.type]
  if (grantOnly && !spec.grantable) return `${spec.label} cannot be granted one-sidedly; propose a treaty instead.`
  if (spec.grantor === 'required' && c.grantor === 'both') return 'a payment needs a grantor: the party that pays.'
  if (spec.grantor === 'required' && parties > 2 && splitList(c.recipients).length !== 1) return 'with more than two parties, a payment needs exactly one recipient: the party that is paid.'
  if (c.grantor === 'both' && c.recipients.trim()) return 'recipients need a grantor.'
  if (c.text.length > MAX_TEXT) return `text is limited to ${MAX_TEXT} characters.`
  if (c.type === 'free_text' && !c.text.trim()) return 'free_text needs text.'
  if (c.type === 'end_war' && !c.war_id) return 'pick the war to end.'
  if (c.type === 'service_access' && c.services.length === 0) return 'service_access needs services.'
  if (spec.modes && !spec.modes.includes(c.mode as Mode)) return `mode must be one of ${spec.modes.join(', ')}.`
  if (showsField(c, 'price')) {
    const min = spec.modes ? 1 : 0
    if (wholeNumber(c.price || (min ? '' : '0'), min) === null) return min ? 'price must be at least 1 credit.' : 'price must be a whole number of 0 or more.'
  }
  if (spec.fields.includes('fee') && feeBps(c.fee_percent || '0') === null) return 'market fee must be 0% to 10%.'
  if (spec.fields.includes('credits') && wholeNumber(c.credits, 1) === null) return 'credits must be at least 1.'
  return null
}

/** Every problem the server would reject, as "Clause N: ..." lines. Empty when the draft is valid. `parties` counts every party, us included. */
export function validateDraft(d: TreatyDraft, { grantOnly = false, parties = 2 } = {}): string[] {
  const clauseErrors = d.clauses.flatMap((c, i) => {
    const err = clauseError(c, grantOnly, parties)
    return err ? [`Clause ${i + 1}: ${err}`] : []
  })
  return [
    d.clauses.length === 0 && 'A treaty needs at least one clause.',
    d.clauses.length > MAX_CLAUSES && `A treaty can have at most ${MAX_CLAUSES} clauses.`,
    d.name.length > MAX_NAME && `Name is limited to ${MAX_NAME} characters.`,
    (d.preamble.length > MAX_TEXT || d.closing.length > MAX_TEXT) && `Preamble and closing are limited to ${MAX_TEXT} characters each.`,
    d.duration.trim() !== '' && (wholeNumber(d.duration, 0) ?? MAX_DAYS + 1) > MAX_DAYS && `Duration must be 0 (indefinite) to ${MAX_DAYS} days.`,
    ...clauseErrors,
  ].filter((e): e is string => Boolean(e))
}

function clauseParams(c: ClauseDraft, ids: { us: string; them: string }): ClauseParams {
  const show = (field: ClauseField) => showsField(c, field)
  const grantor = c.type === 'end_war' || c.grantor === 'both' ? undefined : c.grantor === 'us' || c.grantor === 'them' ? ids[c.grantor as 'us' | 'them'] : c.grantor
  const recipients = grantor ? splitList(c.recipients) : []
  // recipients is new in the gameserver; @spacemolt/lib 23 does not type it yet.
  return {
    type: c.type,
    ...(grantor && { grantor }),
    ...(recipients.length > 0 && { recipients }),
    ...(show('base') && c.base_id.trim() && { base_id: c.base_id.trim() }),
    ...(show('gate') && c.gate_id.trim() && { gate_id: c.gate_id.trim() }),
    ...(show('services') && { services: c.services }),
    ...(show('intel') && { intel: c.intel }),
    ...(show('mode') && c.mode && { mode: c.mode }),
    ...(show('price') && { price: Number(c.price || 0) }),
    ...(show('fee') && { fee_bps: feeBps(c.fee_percent || '0') ?? 0 }),
    ...(show('credits') && { credits: Number(c.credits) }),
    ...(show('war') && c.war_id && { war_id: c.war_id }),
    ...(show('text') && c.text.trim() && { text: c.text.trim() }),
  } as ClauseParams
}

/** Command terms from a valid draft. `us` and `them` are faction ids (or tags) for the grantors. */
export function draftTerms(d: TreatyDraft, ids: { us: string; them: string }): TreatyTerms {
  return {
    clauses: d.clauses.map((c) => clauseParams(c, ids)),
    public: d.public,
    ...(d.duration.trim() !== '' && { duration_days: Number(d.duration) }),
    ...(d.name.trim() && { name: d.name.trim() }),
    ...(d.preamble.trim() && { preamble: d.preamble.trim() }),
    ...(d.closing.trim() && { closing: d.closing.trim() }),
  }
}

/** A party's tag from its "Name [TAG]" label, or its ID. */
export const partyTag = (t: TreatyInfo, id: string): string =>
  /\[([^\]]+)\]$/.exec([...t.parties, ...invited(t)].find((p) => p.faction_id === id)?.label ?? '')?.[1] ?? id

const clauseDraft = (c: TreatyClauseInfo, t: TreatyInfo, us: string): ClauseDraft =>
  newClause(c.type as ClauseType, {
    grantor: !c.grantor ? 'both' : c.grantor === us ? 'us' : t.parties.length + invited(t).length > 2 ? partyTag(t, c.grantor) : 'them',
    recipients: recipientsOf(c).map((r) => partyTag(t, r)).join(', '),
    base_id: c.base_id ?? '',
    gate_id: c.gate_id ?? '',
    services: (c.services ?? []) as Service[],
    intel: (c.intel ?? 'both') as Intel,
    ...(c.mode && { mode: c.mode as Mode }),
    price: c.price != null ? String(c.price) : '',
    fee_percent: c.fee_bps != null ? String(c.fee_bps / 100) : '',
    credits: c.credits != null ? String(c.credits) : '',
    war_id: c.war_id ?? '',
    text: c.text ?? '',
  })

/** A draft holding a treaty's current terms, for a counter-offer, or for an amendment that keeps the end date (`keepEnd`). */
export function draftFromTreaty(t: TreatyInfo, us: string, { keepEnd = false } = {}): TreatyDraft {
  return {
    name: t.name,
    preamble: t.preamble ?? '',
    closing: t.closing ?? '',
    public: t.public,
    duration: !keepEnd && t.duration_days ? String(t.duration_days) : '',
    clauses: t.clauses.map((c) => clauseDraft(c, t, us)),
    others: '',
  }
}

/** A draft holding a treaty's open amendment, for a counter. Blank duration keeps the end date, so "indefinite" is 0. */
export function draftFromAmendment(t: TreatyInfo, us: string): TreatyDraft {
  const a = t.amendment ?? { ...t, keep_ends_at: true }
  return {
    ...draftFromTreaty({ ...t, ...a }, us),
    duration: a.keep_ends_at ? '' : String(a.duration_days ?? 0),
  }
}

/** The war id from a war's public page URL (.../wars/<id>). */
export const warId = (w: FactionWarInfo): string => w.war_url?.split('/').pop() ?? ''

/** The five sample treaties from the game docs (skill_footer.md "Sample treaties"). */
export const SAMPLES: { key: string; label: string; draft: (ctx: { ourStation: string; war?: FactionWarInfo }) => TreatyDraft }[] = [
  {
    key: 'intel', label: 'Intel exchange',
    draft: () => emptyDraft({ name: 'Survey Exchange', clauses: [newClause('intel_sharing', { intel: 'resources' })] }),
  },
  {
    key: 'trade', label: 'Trade pact',
    draft: ({ ourStation }) => emptyDraft({
      name: 'Trade Pact', public: true, duration: '90',
      clauses: (['us', 'them'] as const).flatMap((grantor) => {
        const base_id = grantor === 'us' ? ourStation : ''
        return [
          newClause('docking', { grantor, base_id }),
          newClause('service_access', { grantor, base_id, services: ['market'] }),
          newClause('market_fee', { grantor, base_id, fee_percent: '0.25' }),
        ]
      }).concat(newClause('trade_intel_sharing')),
    }),
  },
  {
    key: 'defense', label: 'Defense pact',
    draft: () => emptyDraft({ name: 'Mutual Defense', public: true, clauses: [newClause('defense_pact'), newClause('non_aggression')] }),
  },
  {
    key: 'partnership', label: 'Full partnership',
    draft: () => emptyDraft({
      name: 'Partnership', public: true,
      clauses: [
        newClause('non_aggression'), newClause('defense_pact'), newClause('war_pact'),
        newClause('intel_sharing'), newClause('trade_intel_sharing'), newClause('docking'),
        newClause('service_access', { services: [...SERVICES] }),
        newClause('facility_building', { mode: 'free' }), newClause('facility_use', { mode: 'free' }),
        newClause('fuel', { mode: 'bunker' }), newClause('repair_price', { price: '0' }),
        newClause('market_fee', { fee_percent: '0' }), newClause('gate_access', { price: '0' }),
        newClause('shipping_contracts'),
      ],
    }),
  },
  {
    key: 'peace', label: 'Peace',
    draft: ({ war }) => emptyDraft({
      name: 'Peace',
      clauses: [
        newClause('end_war', { war_id: war ? warId(war) : '' }), newClause('non_aggression'),
        newClause('signing_payment', { grantor: 'us', credits: '50000' }),
      ],
    }),
  },
]

/** Our faction made the declaration, or is one of a proclamation's authors. */
const isOurs = (t: TreatyInfo, us: string) =>
  t.parties[0]?.faction_id === us || (t.declaration_type === 'proclamation' && t.parties.some((p) => p.faction_id === us))
const isParty = (t: TreatyInfo, us: string) => t.parties.some((p) => p.faction_id === us)

/** treaty_list split into the panel's groups. Offers received wait for our signature, including accessions we are invited to and proclamations to co-sign; offers sent wait only for others. Declarations list as by us or against us. */
export function groupTreaties(list: TreatyInfo[], us: string) {
  const proposed = list.filter((t) => t.status === 'proposed')
  const declarations = list.filter((t) => t.kind === 'declaration' && t.status === 'active')
  return {
    inForce: list.filter((t) => t.kind === 'treaty' && t.status === 'active' && isParty(t, us)),
    received: [...proposed, ...list.filter((t) => t.status === 'active' && t.amendment && (!isParty(t, us) || t.kind === 'declaration'))]
      .filter((t) => !signedBy(t).includes(us)),
    sent: proposed.filter((t) => signedBy(t).includes(us)),
    byUs: declarations.filter((t) => isOurs(t, us)),
    againstUs: declarations.filter((t) => !isOurs(t, us)),
  }
}

/** The other party of a treaty, from our side. */
export const otherParty = (t: TreatyInfo, us: string) => t.parties.find((p) => p.faction_id !== us) ?? t.parties[0]

/** Every other party's label, from our side. */
export const otherParties = (t: TreatyInfo, us: string): string =>
  t.parties.filter((p) => p.faction_id !== us).map((p) => p.label).join(', ')

/** Factions whose intel (intel_sharing) or trade intel (trade_intel_sharing) we may query, from active treaties and grants. */
export function intelSources(list: TreatyInfo[], us: string, type: 'intel_sharing' | 'trade_intel_sharing') {
  return list
    .filter((t) => t.status === 'active' && isParty(t, us))
    .flatMap((t) => t.clauses
      .filter((c) => c.type === type && c.grantor !== us && (recipientsOf(c).length === 0 || recipientsOf(c).includes(us)))
      .flatMap((c) => t.parties.filter((p) => p.faction_id !== us && (!c.grantor || p.faction_id === c.grantor))))
    .filter((p, i, all) => all.findIndex((q) => q.faction_id === p.faction_id) === i)
}

/** The wars a confirm_wars_required error lists ("...at once: A against B; C against D. Accept again..."). */
export function joinedWars(message: string): string[] {
  return /at once: (.*?)\. Accept again/.exec(message)?.[1].split('; ') ?? []
}

/** A typed target (tag, name or id) as an id when a listed faction matches; otherwise as typed (the server takes an id or tag). */
export function resolveFaction(text: string, factions: { id: string; tag: string; name: string }[]): string {
  const want = text.trim().toLowerCase()
  return factions.find((f) => [f.id, f.tag, f.name].some((v) => v.toLowerCase() === want))?.id ?? text.trim()
}
