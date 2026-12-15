import type { FactionClaim } from './factionClaims'
import { formatDateTime, titleCase } from './format'
import type { ClaimLaw, PublicTreaty } from './treaties'

export const lawLabels = {
  entry: 'Closed borders',
  fleet_passage: 'Fleet gun limit',
  extraction: 'Extraction ban',
  mine_placement: 'Mine laying ban',
  piracy: 'Piracy ban',
  aggression: 'Aggression ban',
  murder: 'Murder ban',
  contraband: 'Contraband ban',
  hunting: 'Wild hunting ban',
  livestock: 'Livestock protection',
}
export type MapLaw = keyof typeof lawLabels
export type LawScope = 'map' | 'play' | 'recon'
export type LawHighlight = { closed: boolean; text: string; tooltip?: string }
// `from` marks a signed law that takes effect later.
type Restriction = { type: MapLaw; fine?: number; scope?: string; from?: string }
export type LawCodes = Record<string, Restriction[]>

export function lawScopeText(law: ClaimLaw) {
  const names = (ids: string[]) => ids.map(id => titleCase(id).replace(/\b(Ii|Iii|Iv|Vi)$/, tier => tier.toUpperCase())).join(', ')
  return [
    law.max_guns != null && `${law.max_guns} ${law.max_guns === 1 ? 'gun' : 'guns'} per jump`,
    law.respect_declared_wars && 'Except between opponents in a declared war',
    law.cargo?.length && 'Cargo · ' + names(law.cargo),
    law.fitted?.length && 'Fitted · ' + names(law.fitted),
    law.species?.length && 'Wild species · ' + names(law.species),
    law.all_wild && 'All wild species except leviathans and pirate pets',
  ].filter(Boolean).join(' · ')
}

export function readLawSelection(scope: LawScope, saved: string | null): MapLaw[] {
  const keys = Object.keys(lawLabels) as MapLaw[]
  const values = saved?.split(',')
  return keys.filter(key => (scope !== 'map' || key === 'entry') && values?.includes(key))
}

// A faction can publish its code separately from its claims. Only the signed
// schedule determines what applies today, even while an amendment is pending.
// Later entries in that schedule follow the current laws, tagged with `from`.
export function lawCodes(treaties: PublicTreaty[], now: number): LawCodes {
  const codes: LawCodes = {}
  for (const t of treaties) {
    if (t.status !== 'active' || t.declaration_type !== 'proclamation' || t.parties.length !== 1) continue
    if (t.ends_at && Date.parse(t.ends_at) <= now) continue
    const schedule = t.clauses.find(c => c.type === 'law_code')?.law_schedule
    if (!schedule) continue
    const active = new Map<string, Restriction & { start: number }>()
    const upcoming: Restriction[] = []
    const ends = t.ends_at ? Date.parse(t.ends_at) : Infinity
    for (const law of schedule) {
      if (!law.effective_at || !Object.hasOwn(lawLabels, law.type)) continue
      const start = Date.parse(law.effective_at)
      if (start > now && start < ends) {
        upcoming.push({ type: law.type as MapLaw, fine: law.fine, scope: lawScopeText(law) || undefined, from: law.effective_at })
      }
      if (!(start <= now)) continue
      // Aggression replaces murder, sometimes after 24 hours' notice.
      const key = law.type === 'aggression' ? 'murder' : law.type
      if (start > (active.get(key)?.start ?? -Infinity)) {
        active.set(key, { type: law.type as MapLaw, fine: law.fine, scope: lawScopeText(law) || undefined, start })
      }
    }
    upcoming.sort((x, y) => Date.parse(x.from!) - Date.parse(y.from!))
    const laws = [...Array.from(active.values(), ({ start, ...restriction }) => restriction), ...upcoming]
    if (laws.length) codes[t.parties[0].faction_id] = laws
  }
  return codes
}

export type LawSystem = { id: string; claims?: FactionClaim[] }

const lawLabel = (law: Restriction) => lawLabels[law.type] + (law.fine ? ' (' + law.fine.toLocaleString('en-US') + ' cr)' : '')
const claimName = (claim: FactionClaim) => claim.faction_tag ? `[${claim.faction_tag}]` : claim.faction_name

// The system panel lists every published law, current and upcoming, whatever the filter.
export function systemLaws(claims: FactionClaim[] | undefined, codes: LawCodes) {
  return (claims ?? []).flatMap(claim => (codes[claim.faction_id] ?? []).map(law => claimName(claim) + ' ' +
    [lawLabel(law), law.scope, law.from && 'From ' + formatDateTime(law.from)].filter(Boolean).join(' · ')))
}

// A marker describes published restrictions, never a particular pilot's rights.
export function matchLawSystems(systems: LawSystem[], codes: LawCodes, selected: MapLaw[], visible?: (id: string) => boolean) {
  const matches = new Map<string, LawHighlight>()
  if (!selected.length) return matches
  for (const system of systems) {
    if (!system.claims?.length || (visible && !visible(system.id))) continue
    const lines: string[] = []
    const summaries: string[] = []
    const counts: string[] = []
    let closed = false
    for (const claim of system.claims) {
      const terms = codes[claim.faction_id]?.filter(law => !law.from &&
        (selected.includes(law.type) || (law.type === 'aggression' && selected.includes('murder'))))
      if (!terms?.length) continue
      closed ||= terms.some(law => law.type === 'entry')
      const labels = terms.map(lawLabel)
      const name = claimName(claim)
      const details = terms.map((law, i) => law.scope ? labels[i] + ' · ' + law.scope : labels[i])
      lines.push(`${name} ${details.join(', ')}`)
      summaries.push(`${name} ${labels.join(', ')}`)
      counts.push(`${name} ${terms.length} law${terms.length === 1 ? '' : 's'}`)
    }
    if (lines.length) {
      const text = lines.join(' · ')
      // Keep every claimant visible. The selection panel has the full schedule.
      const highlight: LawHighlight = { closed, text }
      if (text.length > 180) {
        const summary = summaries.join(' · ')
        highlight.tooltip = (summary.length <= 180 ? summary : counts.join(' · ')) + ' · Select for details'
      }
      matches.set(system.id, highlight)
    }
  }
  return matches
}

// A bar across the ring marks restricted entry. Other matches use a diamond.
// Draw the dark keyline first so both remain legible over territory colors.
export function drawLawMarker(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, highlight: LawHighlight) {
  const r = Math.max(6, radius + 4)
  ctx.save()
  ctx.beginPath()
  if (highlight.closed) {
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.moveTo(x - r * 0.62, y)
    ctx.lineTo(x + r * 0.62, y)
  } else {
    ctx.moveTo(x, y - r)
    ctx.lineTo(x + r, y)
    ctx.lineTo(x, y + r)
    ctx.lineTo(x - r, y)
    ctx.closePath()
  }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#090d18'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.strokeStyle = highlight.closed ? '#ff6678' : '#ffc56d'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}
