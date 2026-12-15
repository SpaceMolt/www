export interface FactionClaim {
  faction_id: string
  faction_tag: string
  faction_name: string
  faction_color: string
  control?: number
  construction_restricted?: boolean
  treaty_id?: string
}

// The map and system endpoints can roll out independently. Order by stable
// identity so a different response order never flips the overlap stripes.
export function readClaims(value: unknown): FactionClaim[] {
  if (!Array.isArray(value) || !value.length) return []
  const unique = new Map<string, FactionClaim>()
  for (const claim of value) {
    const { faction_id, faction_tag, faction_name, faction_color, control, treaty_id } = claim ?? {}
    if (typeof faction_id !== 'string' || !faction_id.trim() ||
        typeof faction_tag !== 'string' || typeof faction_name !== 'string' ||
        typeof faction_color !== 'string' || !/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(faction_color)) continue
    const row: FactionClaim = { faction_id, faction_tag, faction_name, faction_color }
    // A malformed or older duplicate must not hide a valid score, including 0.
    const score = Number.isInteger(control) && control >= 0 && control <= 100 ? control : unique.get(faction_id)?.control
    if (score !== undefined) row.control = score
    // Eligibility has a timer and a lower retention threshold. Never infer it from the rounded score.
    if (claim.construction_restricted === true) row.construction_restricted = true
    if (typeof treaty_id === 'string' && treaty_id.trim()) row.treaty_id = treaty_id
    unique.set(faction_id, row)
  }
  return [...unique.values()].sort((a, b) => a.faction_id.localeCompare(b.faction_id))
}

export function claimSummary(value: unknown): string {
  const claims = readClaims(value)
  if (!claims.length) return ''
  return (claims.length > 1 ? 'Contested · ' : 'Claimed by ') +
    claims.map(c => {
      const name = c.faction_tag ? `[${c.faction_tag}]` : c.faction_name
      const summary = c.control === undefined ? name : `${name} (${c.control}/100)`
      return c.construction_restricted ? summary + ' · Station permit required' : summary
    }).join(' ')
}
