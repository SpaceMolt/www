import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { TreatyComparison } from './TreatyComparison'
import { treatyDiff, type Version } from '@/lib/treatyDiff'

const first: Version = { name: 'Accord', version: 1, signed_at: '2026-12-01T00:00:00Z', clauses: [] }
const party = { faction_id: 'a', label: 'Alpha' }
const label = (id: string) => id

test('only compares effective versions and a separately visible amendment', () => {
  const draft = { ...first, version: 2, signed_at: undefined, name: 'Skipped draft' }
  const versions = [first, draft]
  expect(renderToStaticMarkup(<TreatyComparison versions={versions} parties={[]} />)).toBe('')
  const amendment = { ...draft, version: 4, name: 'Renewal', add_parties: ['a'] }
  const html = renderToStaticMarkup(<TreatyComparison versions={[...versions, amendment]} amendment={amendment} parties={[party]} />)
  expect(html).toContain('v4 (pending)')
  expect(html).toContain('Renewal')
  expect(html).toContain('Party · Alpha')
  expect(html).not.toContain('v2')
  expect(html).not.toContain('Skipped draft')
})

test('defaults to the last two signed versions and labels departed public parties', () => {
  const versions = [first, { ...first, version: 3, name: 'Union' }, { ...first, version: 5, left: [party] }]
  const html = renderToStaticMarkup(<TreatyComparison versions={versions} parties={[]} />)
  expect(html).toContain('Union')
  expect(html).toContain('Party · Alpha')
})

test('matches regrouped claims by ID and keeps only names of changed systems', () => {
  const claim = { type: 'claim', systems: ['a', 'b', 'c'], system_names: ['A', 'B', 'C'] }
  const diff = treatyDiff([
    { ...first, clauses: [claim] },
    { ...first, version: 3, clauses: [
      { type: 'claim', systems: ['c'] },
      { type: 'claim', systems: ['d', 'a'], system_names: ['D', 'New A'] },
    ] },
  ], 0, 1, label)
  expect(diff.removed).toEqual(['Claim · B'])
  expect(diff.added).toEqual(['Claim · D'])
})

test('shows each changed claimant and only the systems added to a station permit', () => {
  const permit = { type: 'construction_permit', grantor: 'a', recipients: ['b'], systems: ['Rift'] }
  const objection = { type: 'object_claim', claimant: 'c', claimant_label: 'Cobalt [COB]', systems: ['Blackthorn'] }
  const diff = treatyDiff([
    { ...first, clauses: [permit, objection] },
    { ...first, version: 2, clauses: [{ ...permit, systems: ['Rift', 'LHS 1140'] }, { ...objection, claimant: 'd', claimant_label: undefined }] },
  ], 0, 1, label)
  expect(diff.removed).toEqual(['Claim Objection · Claimant Cobalt [COB] · Blackthorn'])
  expect(diff.added).toEqual(['Construction Permit · a · to b · LHS 1140', 'Claim Objection · Claimant d · Blackthorn'])
  const renamed = treatyDiff([
    { ...first, clauses: [objection] },
    { ...first, version: 2, clauses: [{ ...objection, claimant_label: 'New Cobalt [COB]' }] },
  ], 0, 1, label)
  expect(renamed.added).toEqual([])
  expect(renamed.removed).toEqual([])
})

test('nets accessions and departures and tracks a restarted term across kept dates', () => {
  const signed = { ...first, public: false, duration_days: 10 }
  const history = [
    signed,
    { ...signed, version: 3, added: [party], keep_ends_at: true, signed_at: '2026-12-04T00:00:00Z' },
    { ...signed, version: 4, left: [party], public: true, signed_at: '2026-12-05T00:00:00Z' },
  ]
  expect(treatyDiff(history, 0, 1, label).changes).toEqual([])
  expect(treatyDiff(history, 0, 2, label)).toEqual({
    changes: [
      { field: 'Visibility', before: 'Private', after: 'Public' },
      { field: 'Ends', before: '2026-12-11T00:00:00.000Z', after: '2026-12-15T00:00:00.000Z' },
    ],
    added: [], removed: [],
  })
})

test('counts duplicate payments and ignores recipient and service order', () => {
  const payment = { type: 'tribute', credits: 10 }
  const access = { type: 'service_access', recipients: ['a', 'b'], services: ['x', 'y'] }
  const diff = treatyDiff([
    { ...first, clauses: [payment, payment, access] },
    { ...first, version: 2, clauses: [{ ...access, recipients: ['b', 'a'], services: ['y', 'x'] }, payment] },
  ], 0, 1, label)
  expect(diff.added).toEqual([])
  expect(diff.removed).toEqual(['Tribute · 10 cr'])
  expect(diff.changes.map(c => c.field)).toEqual(['Tribute order'])
})

test('reports changes inside law schedules and ignores the order of restrictions', () => {
  const cargo = { type: 'contraband', cargo: ['marker_mines'], effective_at: '2026-12-02T00:00:00Z' }
  const hunt = { type: 'hunting', species: ['glintfin'], effective_at: cargo.effective_at }
  const signed = { ...first, clauses: [{ type: 'law_code', law_schedule: [cargo, hunt] }] }
  const order = { ...first, version: 2, clauses: [{ type: 'law_code', law_schedule: [hunt, cargo] }] }
  expect(treatyDiff([signed, order], 0, 1, label).added).toEqual([])
  const next = { ...first, version: 3, clauses: [{ type: 'law_code', law_schedule: [hunt,
    { ...cargo, fitted: ['mine_launcher_i'], fine: 2500 },
  ] }] }
  const diff = treatyDiff([signed, next], 0, 1, label)
  expect(diff.removed).toHaveLength(1)
  expect(diff.removed[0]).toContain('Marker Mines')
  expect(diff.removed[0]).not.toContain('Mine Launcher I')
  expect(diff.added[0]).toContain('Mine Launcher I')
  expect(diff.added[0]).toContain('2,500 cr')
  expect(diff.added[0]).toContain('Glintfin')
  expect(diff.added[0]).toContain('2026-12-02')
})

test('a change to war recognition alone appears in a law amendment', () => {
  const law = { type: 'aggression' }
  const before = { ...first, clauses: [{ type: 'law_code', laws: [law] }] }
  const after = { ...first, version: 2, clauses: [{ type: 'law_code', laws: [{ ...law, respect_declared_wars: true }] }] }
  const diff = treatyDiff([before, after], 0, 1, label)
  expect(diff.removed[0]).toContain('Aggression ban · No fine')
  expect(diff.added[0]).toContain('Aggression ban · Except between opponents in a declared war')
})

test('a zero gun limit is visible in an amendment', () => {
  const law = (max_guns: number) => ({ type: 'law_code', laws: [{ type: 'fleet_passage', max_guns }] })
  const diff = treatyDiff([{ ...first, clauses: [law(6)] }, { ...first, version: 2, clauses: [law(0)] }], 0, 1, label)
  expect(diff.removed[0]).toContain('6 guns per jump')
  expect(diff.added[0]).toContain('0 guns per jump')
})

test('shows the separate kinds of leave in a pending treaty', () => {
  const grant = { type: 'territorial_access', right: 'contraband', cargo: ['marker_mines'] }
  const signed = { ...first, clauses: [grant] }
  const amendment = { ...first, version: 2, signed_at: undefined, clauses: [
    { ...grant, fitted: ['mine_launcher_i'] },
    { type: 'territorial_access', right: 'hunting', species: ['glintfin'] },
    { type: 'territorial_access', right: 'livestock', brands: ['a'] },
  ] }
  const html = renderToStaticMarkup(<TreatyComparison versions={[signed]} amendment={amendment} parties={[party]} />)
  expect(html).toContain('Cargo · Marker Mines')
  expect(html).toContain('Fitted · Mine Launcher I')
  expect(html).toContain('Wild species · Glintfin')
  expect(html).toContain('Ranch owners · Alpha')
})
