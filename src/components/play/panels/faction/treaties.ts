import type { CatalogItem, Commands, FactionWarInfo, TreatyInfo, TreatyPartyInfo } from '@spacemolt/lib'
import { lawLabels, type MapLaw } from '@/lib/mapLaws'
import type { ClaimLaw, TreatyClause } from '@/lib/treaties'

// Form model and rules for the treaty builder. The rules mirror the gameserver's
// normalizeClausesLocked and applyTermsLocked (internal/game/treaty.go).

type ProposeParams = Parameters<Commands['spacemolt_faction']['treaty_propose']>[0]
export type TreatyTerms = Omit<ProposeParams, 'target_faction_id'>
type ClauseParams = ProposeParams['clauses'][number]
export type ClauseType = ClauseParams['type'] | 'chart_sharing' | 'claim' | 'law_code' | 'acknowledge_claim' | 'territorial_access' | 'object_claim' | 'construction_permit'
type Service = NonNullable<ClauseParams['services']>[number]
type Intel = NonNullable<ClauseParams['intel']>
type Mode = NonNullable<ClauseParams['mode']>

/** Who gives the term: `us`, `them` (the other party of a two-party treaty), `both` (every party gives it to every other), or another party's ID or tag. */
export type Grantor = 'us' | 'them' | 'both' | (string & {})

export type ClauseField = 'base' | 'gate' | 'services' | 'intel' | 'mode' | 'price' | 'fee' | 'credits' | 'war' | 'text'

interface ClauseSpec {
  label: string
  fields: ClauseField[]
  /** Payments and territorial agreements always name a grantor. */
  grantor: 'any' | 'required' | 'none'
  /** A one-sided grant declaration may use it. */
  grantable: boolean
  modes?: Mode[]
  /** Clauses with a system list display this guidance in the editor. */
  systemHint?: string
}

export const CLAUSES: Record<ClauseType, ClauseSpec> = {
  non_aggression: { label: 'Non-aggression', fields: ['text'], grantor: 'any', grantable: false },
  free_text: { label: 'Free text', fields: ['text'], grantor: 'any', grantable: true },
  claim: {
    label: 'Territorial claim', fields: [], grantor: 'none', grantable: false,
    systemHint: 'A claim needs an intact beacon, outpost, gate end or fixed station. Losing the last site suspends the claim.',
  },
  object_claim: {
    label: 'Object to a claim', fields: [], grantor: 'none', grantable: false,
    systemHint: 'Spend diplomatic weight to contest another faction’s claim. You need no site or claim of your own. Public recognition of the same claim takes priority.',
  },
  law_code: { label: 'Law code', fields: [], grantor: 'none', grantable: false },
  acknowledge_claim: {
    label: 'Recognize a claim', fields: [], grantor: 'required', grantable: false,
    systemHint: 'Only public recognition strengthens control. Recognition grants no entry, extraction or construction rights.',
  },
  construction_permit: {
    label: 'Station construction permit', fields: [], grantor: 'required', grantable: false,
    systemHint: 'Let recipients found fixed stations in these systems while the treaty holds. This only lifts the grantor’s construction restriction. It grants no entry rights.',
  },
  territorial_access: { label: 'Territorial access', fields: [], grantor: 'required', grantable: false },
  defense_pact: { label: 'Defense pact', fields: [], grantor: 'any', grantable: false },
  war_pact: { label: 'War pact', fields: [], grantor: 'any', grantable: false },
  end_war: { label: 'End war', fields: ['war'], grantor: 'none', grantable: false },
  intel_sharing: { label: 'Intel readings', fields: ['intel'], grantor: 'any', grantable: true },
  chart_sharing: { label: 'Chart sharing', fields: [], grantor: 'any', grantable: true },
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

export const territorialGrant = (type: ClauseType) => type === 'acknowledge_claim' || type === 'territorial_access' || type === 'construction_permit'

export const CLAUSE_TYPES = Object.keys(CLAUSES) as ClauseType[]
export const SERVICES: Service[] = ['market', 'refuel', 'repair', 'shipyard', 'crafting', 'salvage_yard', 'missions']
export const INTEL_SCOPES: Intel[] = ['resources', 'mines', 'both']
/** Modes whose price is required (at least 1 credit). Other modes take no price. */
const PRICED_MODES: Mode[] = ['rate', 'price']
const MAX_CLAUSES = 30
const MAX_TEXT = 2000
const MAX_NAME = 100
const MAX_DAYS = 3650

export const CREW_RIGHTS: MapLaw[] = ['entry', 'piracy', 'murder', 'aggression', 'mine_placement', 'fleet_passage', 'contraband']
export const CREW_GRANTORS: Partial<Record<ClauseType, Grantor>> = {
  docking: 'them', acknowledge_claim: 'them', non_aggression: 'both',
  territorial_access: 'us', signing_payment: 'us', tribute: 'us',
}
export const LAW_TYPES = Object.keys(lawLabels) as MapLaw[]

export function lawDraft(type: MapLaw, law?: ClaimLaw) {
  return {
    type, fine: law?.fine?.toString() ?? '', max_guns: law?.max_guns?.toString() ?? '',
    respect_declared_wars: law?.respect_declared_wars ?? false,
    cargo: law?.cargo?.join(', ') ?? '', fitted: law?.fitted?.join(', ') ?? '',
    species: law?.species?.join(', ') ?? '', all_wild: law?.all_wild ?? false, brands: law?.brands?.join(', ') ?? '',
  }
}
export type LawDraft = ReturnType<typeof lawDraft>

// Freeze the current catalog's mine ammunition into the draft. New mine types
// need a later amendment, like any other change to the cargo list.
export function mineItemIDs(items: readonly CatalogItem[]) {
  return items.filter(item => 'effect' in item && item.effect?.mine).map(item => item.id).sort()
}

// The editor replaces the entire clause list. Refuse unfamiliar terms rather
// than turning a new law or right into an empty form.
export function canEditClause(c: TreatyClause) {
  if (!Object.hasOwn(CLAUSES, c.type)) return false
  if (c.type === 'law_code') return !!c.laws?.length && c.laws.every(law => Object.hasOwn(lawLabels, law.type))
  if (c.type === 'territorial_access') return !!c.right && Object.hasOwn(lawLabels, c.right)
  return true
}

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
  systems: string
  claimant: string
  laws: LawDraft[]
  permit: LawDraft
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
  systems: '', claimant: '', laws: [], permit: lawDraft('entry'),
  ...fields,
})

export const emptyDraft = (fields: Partial<TreatyDraft> = {}): TreatyDraft =>
  ({ name: '', preamble: '', closing: '', public: false, duration: '', clauses: [], others: '', ...fields })

/** A comma-separated list of tags or IDs, trimmed, blanks dropped. */
export const splitList = (text: string): string[] => text.split(',').map((s) => s.trim()).filter(Boolean)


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
  return text.trim() !== '' && Number.isSafeInteger(n) && n >= min ? n : null
}

function lawError(l: LawDraft, permit: boolean): string | null {
  if (!permit && l.fine !== '' && wholeNumber(l.fine, 0) === null) return 'use whole credits for fines, or leave the fine blank.'
  switch (l.type) {
    case 'fleet_passage':
      if (!permit && (wholeNumber(l.max_guns, 0) ?? Infinity) > 50) return 'set a fleet limit from 0 to 50 guns.'
      break
    case 'contraband':
      if (!splitList(l.cargo).length && !splitList(l.fitted).length) return 'list cargo items, fitted modules or both.'
      break
    case 'hunting':
      if ((permit || !l.all_wild) && !splitList(l.species).length) return 'name the wild species covered.'
      break
    case 'livestock':
      if (permit && !splitList(l.brands).length) return 'name the ranch owners whose brands the license covers.'
  }
  return null
}

function clauseError(c: ClauseDraft, grantOnly: boolean, parties: number, proclamation: boolean, author: string[]): string | null {
  const spec = CLAUSES[c.type]
  if (grantOnly && !spec.grantable) return `${spec.label} cannot be granted one-sidedly; propose a treaty instead.`
  if (c.type === 'claim' || c.type === 'law_code' || c.type === 'object_claim') {
    if (!proclamation || parties !== 1) return 'claims, objections and law codes require a proclamation with no co-signers.'
  } else if (proclamation && c.type !== 'free_text') return 'only claims, objections, law codes and free text belong in a proclamation.'
  if (spec.systemHint && !splitList(c.systems).length) return 'name at least one system.'
  if (c.type === 'object_claim') {
    const claimant = c.claimant.trim()
    if (!claimant || claimant.includes(',')) return 'name exactly one claimant.'
    if (author.some(id => id.toLowerCase() === claimant.toLowerCase())) return 'choose another faction’s claim.'
  }
  if (c.type === 'law_code') {
    if (!c.laws.length) return 'select at least one law or remove the code.'
    const types = new Set(c.laws.map(law => law.type))
    if (types.size !== c.laws.length) return 'combine repeated restrictions into one law.'
    if (types.has('aggression') && types.has('murder')) return 'choose aggression or murder.'
    for (const law of c.laws) {
      const error = lawError(law, false)
      if (error) return `${lawLabels[law.type]} — ${error}`
    }
  }
  if (territorialGrant(c.type)) {
    if (c.grantor === 'both') return 'choose one grantor.'
    const count = splitList(c.recipients).length
    if (c.type === 'acknowledge_claim' && count !== 1) return 'name exactly one claimant.'
    if (!count) return 'name the factions receiving the right.'
    if (c.type === 'territorial_access') return lawError(c.permit, true)
  } else if (spec.grantor === 'required') {
    if (c.grantor === 'both') return 'a payment needs a grantor: the party that pays.'
    if (parties > 2 && splitList(c.recipients).length !== 1) return 'with more than two parties, a payment needs exactly one recipient: the party that is paid.'
  }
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
export function validateDraft(d: TreatyDraft, { crew = false, grantOnly = false, proclamation = false, parties = proclamation ? 1 : 2, author = [] }: { crew?: boolean; grantOnly?: boolean; proclamation?: boolean; parties?: number; author?: string[] } = {}): string[] {
  const days = d.duration.trim() ? wholeNumber(d.duration, 0) : 0
  const clauseErrors = d.clauses.flatMap((c, i) => {
    if (crew) {
      const prefix = 'Clause ' + (i + 1) + ': '
      const grantor = CREW_GRANTORS[c.type]
      if (grantor && c.grantor !== grantor) return [prefix + 'Remove this clause and add it again with the correct grantor.']
      if (c.type === 'docking' && !c.base_id.trim()) return [prefix + 'Enter the crew’s stronghold base ID.']
      if (c.type === 'non_aggression' && c.text.trim()) return [prefix + 'Remove extra wording from mutual peace.']
      if (c.type === 'territorial_access' && !CREW_RIGHTS.includes(c.permit.type)) return [prefix + 'Choose a right the crew negotiates.']
      if (c.type !== 'territorial_access' && c.type !== 'acknowledge_claim' && d.clauses.findIndex(other => other.type === c.type) !== i) return [prefix + 'Use only one clause of this type.']
    }
    const err = clauseError(c, grantOnly, parties, proclamation, author)
    return err ? [`Clause ${i + 1}: ${err}`] : []
  })
  return [
    d.clauses.length === 0 && 'A treaty needs at least one clause.',
    crew && !d.clauses.some(c => ['docking', 'acknowledge_claim', 'non_aggression'].includes(c.type)) && 'Request docking, recognition or mutual peace.',
    d.clauses.length > MAX_CLAUSES && `A treaty can have at most ${MAX_CLAUSES} clauses.`,
    d.clauses.filter(c => c.type === 'law_code').length > 1 && 'Combine all laws in one code.',
    d.name.length > MAX_NAME && `Name is limited to ${MAX_NAME} characters.`,
    (d.preamble.length > MAX_TEXT || d.closing.length > MAX_TEXT) && `Preamble and closing are limited to ${MAX_TEXT} characters each.`,
    crew ? days !== 0 && (days === null || days < 3 || days > 90) && 'Choose 3 to 90 days or leave blank for an indefinite accord.'
      : (days === null || days > MAX_DAYS) && `Duration must be 0 (indefinite) to ${MAX_DAYS} days.`,
    ...clauseErrors,
  ].filter((e): e is string => Boolean(e))
}

function scopeParams(l: LawDraft, permit: boolean) {
  const cargo = splitList(l.cargo)
  const fitted = splitList(l.fitted)
  if (l.type === 'contraband') return { ...(cargo.length && { cargo }), ...(fitted.length && { fitted }) }
  if (l.type === 'hunting') return !permit && l.all_wild ? { all_wild: true } : { species: splitList(l.species) }
  if (l.type === 'livestock' && permit) return { brands: splitList(l.brands) }
  if (l.type === 'fleet_passage' && !permit) return { max_guns: Number(l.max_guns) }
  if (!permit && (l.type === 'murder' || l.type === 'aggression') && l.respect_declared_wars) return { respect_declared_wars: true }
  return {}
}

function clauseParams(c: ClauseDraft, ids: { us: string; them: string }): ClauseParams {
  const show = (field: ClauseField) => showsField(c, field)
  const grantor = CLAUSES[c.type].grantor === 'none' || c.grantor === 'both' ? undefined : c.grantor === 'us' || c.grantor === 'them' ? ids[c.grantor as 'us' | 'them'] : c.grantor
  const recipients = grantor ? splitList(c.recipients) : []
  return {
    // The pinned SDK's command union predates chart_sharing and territorial clauses.
    type: c.type as ClauseParams['type'],
    ...(grantor && { grantor }),
    ...(recipients.length > 0 && { recipients }),
    ...(CLAUSES[c.type].systemHint && { systems: splitList(c.systems) }),
    ...(c.type === 'object_claim' && { claimant: c.claimant.trim() }),
    ...(c.type === 'law_code' && { laws: c.laws.map(l => ({
      type: l.type, ...scopeParams(l, false), ...(l.fine && { fine: Number(l.fine) }),
    })) }),
    ...(c.type === 'territorial_access' && { right: c.permit.type, ...scopeParams(c.permit, true) }),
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
  }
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
  /\[([^\]]+)\]$/.exec([...t.parties, ...(t.invited ?? [])].find((p) => p.faction_id === id)?.label ?? '')?.[1] ?? id

const clauseDraft = (c: TreatyClause, t: TreatyInfo, us: string): ClauseDraft =>
  newClause(c.type as ClauseType, {
    grantor: !c.grantor ? 'both' : c.grantor === us ? 'us' : t.parties.length + (t.invited ?? []).length > 2 ? partyTag(t, c.grantor) : 'them',
    recipients: (c.recipients ?? []).map((r) => partyTag(t, r)).join(', '),
    systems: c.systems?.join(', ') ?? '',
    claimant: c.claimant ?? '',
    laws: c.laws?.map(l => lawDraft(l.type as MapLaw, l)) ?? [],
    permit: lawDraft((c.right ?? 'entry') as MapLaw, c),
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
        newClause('intel_sharing'), newClause('chart_sharing'), newClause('trade_intel_sharing'), newClause('docking'),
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
      .filter((t) => !(t.signed_by ?? []).includes(us)),
    sent: proposed.filter((t) => (t.signed_by ?? []).includes(us)),
    byUs: declarations.filter((t) => isOurs(t, us)),
    againstUs: declarations.filter((t) => !isOurs(t, us)),
  }
}

/** A crew's offer to extend a trial can only be accepted or declined. */
export function pirateTrialExtension(t: TreatyInfo): boolean {
  const a = t.amendment
  return t.duration_days === 3 && !!a && a.proposed_by.startsWith('pirate_') && !a.keep_ends_at && !a.duration_days
}

/** The crew needs the exact counter version, including a pending amendment. */
export function treatyAcceptance(t: TreatyInfo) {
  const offer = t.amendment ?? t
  return { treaty_id: t.id, ...(offer.proposed_by.startsWith('pirate_') && { to_version: offer.version }) }
}

/** The other party of a treaty, from our side. */
export const otherParty = (t: TreatyInfo, us: string) => t.parties.find((p) => p.faction_id !== us) ?? t.parties[0]

/** Every other party's label, from our side. */
export const otherParties = (t: TreatyInfo, us: string): string =>
  t.parties.filter((p) => p.faction_id !== us).map((p) => p.label).join(', ')

export type IntelSource = TreatyPartyInfo & { charts: boolean; resources: boolean }

/** Charts and readings use the same system query. Trade intel has a separate query. */
export function intelSources(list: TreatyInfo[], us: string, type: 'intel_sharing' | 'trade_intel_sharing') {
  const active = list.filter((t) => t.status === 'active' && isParty(t, us))
  const blocked = new Set(active.filter((t) => t.declaration_type === 'embargo' && t.parties[1]?.faction_id === us)
    .map((t) => t.parties[0].faction_id))
  const types = type === 'intel_sharing' ? ['intel_sharing', 'chart_sharing'] : [type]
  const sources = new Map<string, IntelSource>()
  for (const t of active) {
    for (const c of t.clauses) {
      if (!types.includes(c.type) || (c.recipients?.length && !c.recipients.includes(us))) continue
      for (const p of t.parties) {
        const id = p.faction_id
        if (id === us || blocked.has(id) || (c.grantor && c.grantor !== id)) continue
        const source = sources.get(id) ?? { ...p, charts: false, resources: false }
        if (c.type === 'chart_sharing') source.charts = true
        if (c.type === 'intel_sharing' && c.intel !== 'mines') source.resources = true
        sources.set(id, source)
      }
    }
  }
  return [...sources.values()]
}

/** The wars a confirm_wars_required error lists ("...at once: A against B; C against D. Accept again..."). */
export function joinedWars(message: string): string[] {
  return /at once: (.*?)\. Accept again/.exec(message)?.[1].split('; ') ?? []
}

/** A typed target (tag, name or id) as an id when a listed faction matches; otherwise as typed (the server takes an id or tag). */
export function resolveFaction(text: string, factions: { id: string; tag: string; name: string }[]): string {
  const want = text.trim().toLowerCase()
  if (/^(crew:)?pirate_(voss|kael|thane|mera|dross|crix|sable|nyx|korr)$/.test(want)) return want.replace(/^crew:/, '')
  return factions.find((f) => [f.id, f.tag, f.name].some((v) => v.toLowerCase() === want))?.id ?? text.trim()
}
