// Client for the gameserver's public treaty API: GET /api/treaties[?faction_id=]
// and GET /api/treaties/{id}. Declarations (war, grant, embargo) are one-sided treaties.

import { formatDate, formatNumber, titleCase } from '@/lib/format'
import { fetchJSON } from '@/lib/publicProfile'

export interface TreatyParty {
  faction_id: string
  /** Faction tag; absent when the faction no longer exists. */
  tag?: string
  /** Display label, e.g. "[TAG] Name". */
  label: string
}

export interface TreatyClause {
  type: string
  grantor?: string
  base_id?: string
  gate_id?: string
  services?: string[]
  /** intel_sharing scope: resources, mines or both. */
  intel?: string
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
  declaration_type?: 'war' | 'grant' | 'embargo'
  name: string
  preamble?: string
  closing?: string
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
  rendered_text: string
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

/** "Treaty", "Declaration of War", "Declaration of Grant", "Declaration of Embargo". */
export function kindLabel(t: PublicTreaty): string {
  if (t.kind !== 'declaration') return 'Treaty'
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

/** Proposed, signed, and ends (scheduled) or ended (with reason and by whom). */
export function treatyTimeline(t: PublicTreaty): TimelineEntry[] {
  const out: TimelineEntry[] = [{ label: 'Proposed', date: t.created_at }]
  if (t.signed_at) {
    out.push({
      label: t.kind === 'declaration' ? 'Declared' : 'Signed',
      date: t.signed_at,
      detail: t.duration_days ? `for ${t.duration_days} day${t.duration_days === 1 ? '' : 's'}` : 'indefinite',
    })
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

/** The clause's specifics as one line, for the clause table. */
export function clauseTerms(c: TreatyClause): string {
  return [
    c.base_id && `base ${c.base_id}`,
    c.gate_id && `gate ${c.gate_id}`,
    c.services?.length && `services: ${c.services.join(', ')}`,
    c.intel && `intel: ${c.intel}`,
    c.mode && `mode ${c.mode.replace(/_/g, ' ')}`,
    c.price != null && `price ${formatNumber(c.price)} cr`,
    c.fee_bps != null && `fee ${c.fee_bps / 100}%`,
    c.credits != null && `${formatNumber(c.credits)} cr`,
    c.war_id && `war ${c.war_id}`,
    c.text,
  ]
    .filter(Boolean)
    .join(' · ')
}

export type TreatyBlock = { heading: boolean; text: string }

/** Splits the rendered prose on blank lines; "Article ..." lines become headings. */
export function treatyBlocks(text: string): TreatyBlock[] {
  const out: TreatyBlock[] = []
  for (const para of text.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const trimmed = para.trim()
    if (!trimmed) continue
    const [first, ...rest] = trimmed.split('\n')
    if (/^article\b/i.test(first) && first.length <= 80) {
      out.push({ heading: true, text: first })
      if (rest.length) out.push({ heading: false, text: rest.join('\n') })
    } else {
      out.push({ heading: false, text: trimmed })
    }
  }
  return out
}
