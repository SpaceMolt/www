// Client for the gameserver's public treaty API: GET /api/treaties[?faction_id=]
// and GET /api/treaties/{id}. A treaty has two or more parties. Declarations (war, grant,
// embargo) are one-sided treaties; a proclamation is a declaration with no target,
// whose parties are its authors.

import { formatDate, formatNumber, titleCase } from '@/lib/format'
import { lawLabels, lawScopeText, type MapLaw } from '@/lib/mapLaws'
import { fetchJSON } from '@/lib/publicProfile'

export interface TreatyParty {
  faction_id: string
  /** Faction tag; absent when the faction no longer exists. */
  tag?: string
  /** Display label, e.g. "[TAG] Name". */
  label: string
}

export interface LicenseScope {
  cargo?: string[]
  fitted?: string[]
  species?: string[]
  brands?: string[]
}

export interface ClaimLaw extends LicenseScope {
  type: string
  fine?: number
  respect_declared_wars?: boolean
  all_wild?: boolean
  max_guns?: number
  effective_at?: string
}

export interface TreatyClause extends LicenseScope {
  type: string
  grantor?: string
  /** Parties that receive a granted term; absent is every party but the grantor. */
  recipients?: string[]
  claimant?: string
  claimant_label?: string
  systems?: string[]
  system_names?: string[]
  base_id?: string
  gate_id?: string
  services?: string[]
  /** intel_sharing scope: resources, mines or both. */
  intel?: string
  right?: string
  laws?: ClaimLaw[]
  law_schedule?: ClaimLaw[]
  mode?: string
  price?: number
  fee_bps?: number
  credits?: number
  war_id?: string
  text?: string
}

export type TreatyStatus = 'proposed' | 'active' | 'ended' | 'declined' | 'withdrawn'

export interface PublicTreaty {
  id: string
  kind: 'treaty' | 'declaration'
  declaration_type?: 'war' | 'grant' | 'embargo' | 'proclamation'
  name: string
  parties: TreatyParty[]
  duration_days?: number
  clauses: TreatyClause[]
  status: TreatyStatus
  end_reason?: string
  ended_by?: string
  created_at: string
  signed_at?: string
  ends_at?: string
  ended_at?: string
  /** Daily tributes a payer could not pay; absent when none were missed. */
  missed_tributes?: number
  /** When the latest missed tribute was recorded; absent when none were missed. */
  last_missed_tribute_at?: string
  rendered_text: string
  /** Detail endpoint only: each version that took effect, oldest first. Later ones are amendments. */
  versions?: TreatyVersion[]
}

export interface TreatyVersion {
  version: number
  signed_at: string
  name: string
  preamble?: string
  closing?: string
  duration_days?: number
  clauses: TreatyClause[]
  /** Factions that joined with this version (an accession). */
  added?: TreatyParty[]
  /** Factions whose departure made this version. */
  left?: TreatyParty[]
}

// Five minutes, like the war pages.
const REVALIDATE = 300

export async function fetchTreaties(factionId?: string, revalidate = REVALIDATE): Promise<PublicTreaty[]> {
  const query = factionId ? `?faction_id=${encodeURIComponent(factionId)}` : ''
  return (await fetchJSON<{ treaties: PublicTreaty[] }>(`/api/treaties${query}`, revalidate))?.treaties ?? []
}

export function fetchTreaty(id: string) {
  return fetchJSON<PublicTreaty>(`/api/treaties/${encodeURIComponent(id)}`, REVALIDATE)
}

/** A party's faction tag: its tag field, else the tag in a "[TAG] Name" label, else null. */
export function partyTag(p: TreatyParty): string | null {
  return p.tag || (/^\[([^\]]+)\]/.exec(p.label)?.[1] ?? null)
}

/** A party's label by faction id, or the raw value when no party matches. */
export function partyLabel(t: PublicTreaty, factionId: string): string {
  return t.parties.find(p => p.faction_id === factionId)?.label ?? factionId
}

/** "Treaty", "Declaration of War", "Declaration of Grant", "Declaration of Embargo", "Proclamation". */
export function kindLabel(t: PublicTreaty): string {
  if (t.kind !== 'declaration') return 'Treaty'
  if (t.declaration_type === 'proclamation') return 'Proclamation'
  return t.declaration_type ? `Declaration of ${titleCase(t.declaration_type)}` : 'Declaration'
}

/** Proposed and active treaties are still open; the rest are over. */
export function isOpen(t: PublicTreaty): boolean {
  return t.status === 'active' || t.status === 'proposed'
}

/** One status line: "In force since Dec 3, 2026 · ends Jan 2, 2027", "Ended Dec 9, 2026 (expired)". */
export function treatyStatus(t: PublicTreaty): string {
  switch (t.status) {
    case 'proposed':
      return `Proposed ${formatDate(t.created_at)}`
    case 'active': {
      const since = t.signed_at ? ` since ${formatDate(t.signed_at)}` : ''
      return `In force${since} · ${t.ends_at ? `ends ${formatDate(t.ends_at)}` : 'indefinite'}`
    }
    case 'ended': {
      const reason = t.end_reason ? ` (${t.end_reason.replace(/_/g, ' ')})` : ''
      return `Ended${t.ended_at ? ` ${formatDate(t.ended_at)}` : ''}${reason}`
    }
    default:
      return `${titleCase(t.status)}${t.ended_at ? ` ${formatDate(t.ended_at)}` : ''}`
  }
}

export interface TimelineEntry {
  label: string
  date: string
  detail?: string
}

/** Proposed, signed, each amendment, and ends (scheduled) or ended (with reason and by whom). */
export function treatyTimeline(t: PublicTreaty): TimelineEntry[] {
  const out: TimelineEntry[] = [{ label: 'Proposed', date: t.created_at }]
  if (t.signed_at) {
    out.push({
      label: t.declaration_type === 'proclamation' ? 'Proclaimed' : t.kind === 'declaration' ? 'Declared' : 'Signed',
      date: t.signed_at,
      detail: t.duration_days ? `for ${t.duration_days} day${t.duration_days === 1 ? '' : 's'}` : 'indefinite',
    })
  }
  for (const v of t.versions?.slice(1) ?? []) {
    const names = (ps: TreatyParty[]) => ps.map(p => p.label).join(', ')
    out.push(
      v.added?.length
        ? { label: `Joined (v${v.version})`, date: v.signed_at, detail: names(v.added) }
        : v.left?.length
          ? { label: `Left (v${v.version})`, date: v.signed_at, detail: names(v.left) }
          : { label: `Amended (v${v.version})`, date: v.signed_at, detail: `${v.clauses.length} clause${v.clauses.length === 1 ? '' : 's'}` },
    )
  }
  if (t.missed_tributes && t.last_missed_tribute_at) {
    out.push({ label: 'Last missed tribute', date: t.last_missed_tribute_at, detail: `${formatNumber(t.missed_tributes)} missed in total` })
    out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  }
  if (t.ended_at) {
    const parts = [
      t.end_reason?.replace(/_/g, ' '),
      t.ended_by ? `by ${partyLabel(t, t.ended_by)}` : '',
    ].filter(Boolean)
    out.push({ label: t.status === 'ended' ? 'Ended' : titleCase(t.status), date: t.ended_at, detail: parts.join(' ') || undefined })
  } else if (t.ends_at && t.status === 'active') {
    out.push({ label: 'Ends', date: t.ends_at })
  }
  return out
}

export const territorialRights: Record<string, string> = {
  entry: 'Entry and residence',
  fleet_passage: 'Armed fleet passage (gun limit only)',
  extraction: 'Extraction, entry and residence',
  aggression: 'Right of pursuit (attacks only)',
  murder: 'High justice (attacks and killings)',
  piracy: 'Letters of marque and reprisal (forced stops, plunder and capture)',
  mine_placement: 'Mine placement',
  contraband: 'Customs permit',
  hunting: 'Hunting license',
  livestock: 'Livestock license',
}

export function clauseLabel(type: string): string {
  return type === 'object_claim' ? 'Claim Objection' : titleCase(type)
}

/** The clause table and version comparisons use the same terms. */
export function clauseTerms(c: TreatyClause, label: (id: string) => string = id => id): string {
  if (c.type === 'law_code') {
    const laws = c.law_schedule?.length ? c.law_schedule : c.laws
    return laws?.map(law => [
      lawLabels[law.type as MapLaw] ?? titleCase(law.type),
      lawScopeText(law),
      law.fine ? `${formatNumber(law.fine)} cr` : 'No fine',
      law.effective_at && 'From ' + law.effective_at.replace('T', ' ').replace(/Z$/, ' UTC'),
    ].filter(Boolean).join(' · ')).join('\n') ?? ''
  }
  return [
    c.claimant && 'Claimant ' + (c.claimant_label || c.claimant),
    c.systems?.map((id, i) => c.system_names?.[i] || id).join(', '),
    c.war_id && `war ${c.war_id}`,
    c.base_id && `base ${c.base_id}`,
    c.gate_id && `gate ${c.gate_id}`,
    c.services?.length && `services: ${c.services.join(', ')}`,
    c.type === 'territorial_access' && c.right && (territorialRights[c.right] ?? c.right),
    c.type === 'territorial_access' && lawScopeText(c),
    c.brands?.length && 'Ranch owners · ' + c.brands.map(label).join(', ') + ' · Owner consent separate',
    c.type === 'chart_sharing' && 'System and POI charts, including hidden POI travel',
    c.type === 'intel_sharing' && `Readings only: ${!c.intel || c.intel === 'both' ? 'resources and mines' : c.intel}`,
    c.mode && `mode ${c.mode.replace(/_/g, ' ')}`,
    c.price != null && `price ${formatNumber(c.price)} cr`,
    c.fee_bps != null && `fee ${c.fee_bps / 100}%`,
    c.credits != null && `${formatNumber(c.credits)} cr`,
    c.text,
  ]
    .filter(Boolean)
    .join(' · ')
}

export type TreatyBlock =
  | { kind: 'title' | 'subtitle' | 'text'; text: string }
  | { kind: 'article'; label: string; text: string }

/**
 * Splits the rendered prose on blank lines. The game writes the title in
 * capitals and the line naming the parties under it; each article opens with
 * "Article N.", which becomes the article's label.
 */
export function treatyBlocks(text: string): TreatyBlock[] {
  const out: TreatyBlock[] = []
  for (const para of text.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const trimmed = para.trim()
    if (!trimmed) continue
    const article = /^(Article \d+\.)\s+([\s\S]*)$/.exec(trimmed)
    if (article) {
      out.push({ kind: 'article', label: article[1], text: article[2] })
    } else if (out.length === 0 && trimmed === trimmed.toUpperCase()) {
      out.push({ kind: 'title', text: trimmed })
    } else if (out.length === 1 && out[0].kind === 'title') {
      out.push({ kind: 'subtitle', text: trimmed })
    } else {
      out.push({ kind: 'text', text: trimmed })
    }
  }
  return out
}
