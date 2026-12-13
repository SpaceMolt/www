export interface FactionClaim {
  faction_id: string
  faction_tag: string
  faction_name: string
  faction_color: string
}

// The map and system endpoints can roll out independently. Order by stable
// identity so a different response order never flips the overlap stripes.
export function readClaims(value: unknown): FactionClaim[] {
  if (!Array.isArray(value) || !value.length) return []
  const unique = new Map<string, FactionClaim>()
  for (const claim of value) {
    if (!claim || typeof claim.faction_id !== 'string' || !claim.faction_id.trim() ||
        typeof claim.faction_tag !== 'string' || typeof claim.faction_name !== 'string' ||
        typeof claim.faction_color !== 'string' || !/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(claim.faction_color)) continue
    unique.set(claim.faction_id, claim)
  }
  return [...unique.values()].sort((a, b) => a.faction_id.localeCompare(b.faction_id))
}

export function claimSummary(value: unknown): string {
  const claims = readClaims(value)
  if (!claims.length) return ''
  return (claims.length > 1 ? 'Contested · ' : 'Claimed by ') +
    claims.map(c => c.faction_tag ? `[${c.faction_tag}]` : c.faction_name).join(' ')
}
