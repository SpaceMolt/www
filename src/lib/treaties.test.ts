import { describe, expect, it } from 'bun:test'
import { clauseTerms, kindLabel, partyTag, treatyBlocks, treatyStatus, treatyTimeline, type PublicTreaty } from './treaties'

const treaty = (over: Partial<PublicTreaty> = {}): PublicTreaty => ({
  id: 't1',
  kind: 'treaty',
  name: 'Accord of Sol',
  parties: [
    { faction_id: 'f1', tag: 'RED', label: '[RED] Red Fleet' },
    { faction_id: 'f2', label: '[BLU] Blue Line' },
  ],
  clauses: [],
  status: 'active',
  created_at: '2026-12-01T12:00:00Z',
  signed_at: '2026-12-02T12:00:00Z',
  rendered_text: '',
  ...over,
})

describe('partyTag', () => {
  it('uses the tag field first', () => {
    expect(partyTag({ faction_id: 'f1', tag: 'RED', label: 'Red Fleet' })).toBe('RED')
  })

  it('falls back to the tag in a "[TAG] Name" label', () => {
    expect(partyTag({ faction_id: 'f2', label: '[BLU] Blue Line' })).toBe('BLU')
    expect(partyTag({ faction_id: 'f3', label: 'Gone Faction' })).toBeNull()
  })
})

describe('kindLabel', () => {
  it('names treaties and each declaration type', () => {
    expect(kindLabel(treaty())).toBe('Treaty')
    expect(kindLabel(treaty({ kind: 'declaration', declaration_type: 'war' }))).toBe('Declaration of War')
    expect(kindLabel(treaty({ kind: 'declaration', declaration_type: 'proclamation' }))).toBe('Proclamation')
  })
})

describe('treatyStatus', () => {
  it('describes active, ended, and other states', () => {
    expect(treatyStatus(treaty())).toBe('In force since Dec 2, 2026 · indefinite')
    expect(treatyStatus(treaty({ ends_at: '2027-01-01T12:00:00Z' }))).toBe('In force since Dec 2, 2026 · ends Jan 1, 2027')
    expect(treatyStatus(treaty({ status: 'ended', ended_at: '2026-12-09T12:00:00Z', end_reason: 'cancelled' }))).toBe(
      'Ended Dec 9, 2026 (cancelled)',
    )
    expect(treatyStatus(treaty({ status: 'declined', signed_at: undefined, ended_at: '2026-12-03T12:00:00Z' }))).toBe(
      'Declined Dec 3, 2026',
    )
  })
})

describe('treatyTimeline amendments', () => {
  it('lists each version after the first as an amendment', () => {
    const t = treaty({ versions: [
      { version: 1, signed_at: '2026-12-01T00:00:00Z', name: 'A', clauses: [] },
      { version: 3, signed_at: '2026-12-05T00:00:00Z', name: 'A', clauses: [{ type: 'docking' }] },
    ] })
    expect(treatyTimeline(t)).toContainEqual({ label: 'Amended (v3)', date: '2026-12-05T00:00:00Z', detail: '1 clause' })
  })

  it('names the factions that joined or left with a version', () => {
    const gamma = { faction_id: 'f3', label: '[GAM] Gamma' }
    const t = treaty({ versions: [
      { version: 1, signed_at: '2026-12-01T00:00:00Z', name: 'A', clauses: [] },
      { version: 2, signed_at: '2026-12-02T00:00:00Z', name: 'A', clauses: [], added: [gamma] },
      { version: 3, signed_at: '2026-12-03T00:00:00Z', name: 'A', clauses: [], left: [gamma] },
    ] })
    expect(treatyTimeline(t)).toContainEqual({ label: 'Joined (v2)', date: '2026-12-02T00:00:00Z', detail: '[GAM] Gamma' })
    expect(treatyTimeline(t)).toContainEqual({ label: 'Left (v3)', date: '2026-12-03T00:00:00Z', detail: '[GAM] Gamma' })
  })
})

describe('treatyTimeline', () => {
  it('shows the latest missed tribute with the total', () => {
    const t = treaty({ missed_tributes: 3, last_missed_tribute_at: '2026-12-05T12:00:00Z' })
    expect(treatyTimeline(t)).toContainEqual({ label: 'Last missed tribute', date: '2026-12-05T12:00:00Z', detail: '3 missed in total' })
    expect(treatyTimeline(treaty()).map(e => e.label)).not.toContain('Last missed tribute')
    const amended = treaty({ missed_tributes: 1, last_missed_tribute_at: '2026-12-03T00:00:00Z', versions: [
      { version: 1, signed_at: '2026-12-02T12:00:00Z', name: 'A', clauses: [] },
      { version: 2, signed_at: '2026-12-05T00:00:00Z', name: 'A', clauses: [] },
    ] })
    expect(treatyTimeline(amended).map(e => e.label)).toEqual(['Proposed', 'Signed', 'Last missed tribute', 'Amended (v2)'])
  })

  it('lists signing, then the end with reason and the ending party', () => {
    const t = treaty({ status: 'ended', duration_days: 30, ended_at: '2026-12-09T12:00:00Z', end_reason: 'cancelled', ended_by: 'f2' })
    expect(treatyTimeline(t)).toEqual([
      { label: 'Proposed', date: t.created_at },
      { label: 'Signed', date: t.signed_at!, detail: 'for 30 days' },
      { label: 'Ended', date: t.ended_at!, detail: 'cancelled by [BLU] Blue Line' },
    ])
  })

  it('shows the scheduled end of an active treaty', () => {
    expect(treatyTimeline(treaty({ ends_at: '2027-01-01T12:00:00Z' })).at(-1)).toEqual({ label: 'Ends', date: '2027-01-01T12:00:00Z' })
  })
})

describe('clauseTerms', () => {
  it('distinguishes a proposed change from entry to high justice', () => {
    expect(clauseTerms({ type: 'territorial_access', right: 'entry' })).toBe('Entry and residence')
    expect(clauseTerms({ type: 'territorial_access', right: 'murder' })).toBe('High justice (attacks and killings)')
  })

  it('joins the set fields and keeps zero values', () => {
    expect(clauseTerms({ type: 'docking', base_id: 'sol_base', services: ['repair', 'refuel'], fee_bps: 250, price: 0 })).toBe(
      'base sol_base · services: repair, refuel · price 0 cr · fee 2.5%',
    )
    expect(clauseTerms({ type: 'intel_sharing', intel: 'resources' })).toBe('Readings only: resources')
    expect(clauseTerms({ type: 'intel_sharing', intel: 'both' })).toBe('Readings only: resources and mines')
    expect(clauseTerms({ type: 'chart_sharing' })).toBe('System and POI charts, including hidden POI travel')
  })
})

describe('treatyBlocks', () => {
  it('lifts the title and parties line and labels each article', () => {
    expect(
      treatyBlocks('PEACE OF KRYNN\n\nA Treaty of Peace between Beta and Gamma.\n\nArticle 1. The war ends.\nIt ends at once.\n\n\nSigned for Beta.'),
    ).toEqual([
      { kind: 'title', text: 'PEACE OF KRYNN' },
      { kind: 'subtitle', text: 'A Treaty of Peace between Beta and Gamma.' },
      { kind: 'article', label: 'Article 1.', text: 'The war ends.\nIt ends at once.' },
      { kind: 'text', text: 'Signed for Beta.' },
    ])
  })
})
