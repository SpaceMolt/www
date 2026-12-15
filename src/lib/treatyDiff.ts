import { clauseTerms, type ClaimLaw, type TreatyClause, type TreatyVersion } from './treaties'
import { titleCase } from './format'

// Public history names factions. The faction panel gets IDs and additional private fields.
export type Version = Omit<TreatyVersion, 'signed_at'> & {
  signed_at?: string
  public?: boolean
  keep_ends_at?: boolean
  add_parties?: string[]
  left_parties?: string[]
}

// Match treaty_diff by counting each term per system, including repeated payments.
function unmatched(terms: TreatyClause[], other: TreatyClause[]) {
  const counts = new Map<string, number>()
  function keys({ systems, system_names, ...rest }: TreatyClause) {
    // A JSON property whitelist drops fields inside laws and their schedules.
    const key = JSON.stringify(rest, (name, value) => {
      if (name === 'laws' || name === 'law_schedule') {
        return value?.toSorted((a: ClaimLaw, b: ClaimLaw) =>
          a.type.localeCompare(b.type) || (a.effective_at ?? '').localeCompare(b.effective_at ?? ''))
      }
      if (Array.isArray(value)) return value.toSorted()
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      return value
    })
    return (systems?.length ? systems : ['']).map(id => key + id)
  }
  for (const c of other) {
    for (const key of keys(c)) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const result: TreatyClause[] = []
  for (const c of terms) {
    const missing = keys(c).map(key => {
      const count = counts.get(key) ?? 0
      if (count) counts.set(key, count - 1)
      return !count
    })
    if (!missing.some(Boolean)) continue
    result.push({
      ...c,
      systems: c.systems?.filter((_, i) => missing[i]),
      system_names: c.system_names?.filter((_, i) => missing[i]),
    })
  }
  return result
}

function expiry(history: Version[]) {
  const start = history.findLast(v => !v.keep_ends_at)
  if (!start?.duration_days) return ''
  if (!start.signed_at) return `${start.duration_days} days after signing`
  return new Date(Date.parse(start.signed_at) + start.duration_days * 86400000).toISOString()
}

export function treatyDiff(history: Version[], from: number, to: number, label: (id: string) => string) {
  const a = history[from]
  const b = history[to]
  const changes: { field: string; before: string; after: string }[] = []
  function change(field: string, before = '', after = '') {
    if (before !== after) changes.push({ field, before, after })
  }
  const duration = (days?: number) => days ? `${days} day${days === 1 ? '' : 's'}` : 'Indefinite'
  change('Name', a.name, b.name)
  change('Preamble', a.preamble, b.preamble)
  change('Closing', a.closing, b.closing)
  change('Duration', duration(a.duration_days), duration(b.duration_days))
  // Only treaty_view provides visibility and tells us when amendments kept the end date.
  if (a.public !== undefined && b.public !== undefined) {
    change('Visibility', a.public ? 'Public' : 'Private', b.public ? 'Public' : 'Private')
    if (a.duration_days && a.duration_days === b.duration_days) {
      change('Ends', expiry(history.slice(0, from + 1)), expiry(history.slice(0, to + 1)))
    }
  }

  const parties = new Map<string, number>()
  for (const v of history.slice(from + 1, to + 1)) {
    for (const id of v.add_parties ?? v.added?.map(p => p.faction_id) ?? []) parties.set(id, (parties.get(id) ?? 0) + 1)
    for (const id of v.left_parties ?? v.left?.map(p => p.faction_id) ?? []) parties.set(id, (parties.get(id) ?? 0) - 1)
  }
  const describe = (c: TreatyClause) => [
    titleCase(c.type), c.grantor && label(c.grantor),
    c.recipients?.length ? 'to ' + c.recipients.map(label).join(', ') : '', clauseTerms(c, label),
  ].filter(Boolean).join(' · ')
  const payments = (v: Version) => v.clauses.filter(c => c.type === 'tribute').map(describe)
  const before = payments(a)
  const after = payments(b)
  if (before.length > 1 || after.length > 1) change('Tribute order', before.join('\n'), after.join('\n'))

  const added = unmatched(b.clauses, a.clauses).map(describe)
  const removed = unmatched(a.clauses, b.clauses).map(describe)
  for (const [id, delta] of parties) {
    if (delta > 0) added.unshift('Party · ' + label(id))
    if (delta < 0) removed.unshift('Party · ' + label(id))
  }
  return { changes, added, removed }
}
