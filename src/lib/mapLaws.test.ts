import { describe, expect, it } from 'bun:test'
import { lawCodes, matchLawSystems, readLawSelection, systemLaws } from './mapLaws'
import type { PublicTreaty } from './treaties'

const signed = '2026-12-01T00:00:00Z'
const tomorrow = '2026-12-02T00:00:00Z'
const a = { faction_id: 'a', faction_tag: 'AAA', faction_name: 'Alpha', faction_color: '#fff' }
const b = { ...a, faction_id: 'b', faction_tag: 'BBB' }
const code: PublicTreaty = {
  id: 'code', name: 'Laws', status: 'active', created_at: signed, signed_at: signed,
  kind: 'declaration', declaration_type: 'proclamation', rendered_text: '',
  parties: [{ faction_id: 'a', label: 'Alpha' }],
  clauses: [{ type: 'law_code', law_schedule: [
    { type: 'aggression', effective_at: tomorrow },
    { type: 'murder', effective_at: signed, fine: 100 },
    { type: 'entry', effective_at: signed, fine: 5000 },
    { type: 'entry', effective_at: tomorrow, fine: 8000 },
    { type: 'extraction', effective_at: tomorrow },
    { type: 'unknown', effective_at: signed },
  ] }],
}

describe('public faction laws', () => {
  it('shows the active jump limit including zero, independently of entry', () => {
    const limits = { ...code, clauses: [{ type: 'law_code', law_schedule: [
      { type: 'fleet_passage', max_guns: 1, effective_at: signed },
      { type: 'fleet_passage', max_guns: 0, effective_at: tomorrow },
    ] }] }
    const marker = (at: string) => matchLawSystems([{ id: 'here', claims: [a] }],
      lawCodes([limits], Date.parse(at)), ['fleet_passage']).get('here')
    expect(marker(signed)).toEqual({ closed: false, text: '[AAA] Fleet gun limit · 1 gun per jump' })
    expect(marker(tomorrow)?.text).toContain('0 guns per jump')
  })

  it('shows a war exception on the map until the stricter law takes effect', () => {
    const combat = { ...code, clauses: [{ type: 'law_code', law_schedule: [
      { type: 'murder', respect_declared_wars: true, effective_at: signed },
      { type: 'murder', effective_at: tomorrow },
    ] }] }
    const text = (at: string) => matchLawSystems([{ id: 'here', claims: [a] }],
      lawCodes([combat], Date.parse(at)), ['murder']).get('here')?.text
    expect(text(signed)).toBe('[AAA] Murder ban · Except between opponents in a declared war')
    expect(text(tomorrow)).toBe('[AAA] Murder ban')
  })

  it('applies the signed schedule at the effective time, including changes to fines and combat scope', () => {
    expect(lawCodes([code], Date.parse(signed) - 1).a.every(law => law.from)).toBe(true)
    expect(lawCodes([code], Date.parse(signed))).toEqual({ a: [
      { type: 'murder', fine: 100 }, { type: 'entry', fine: 5000 },
      { type: 'aggression', from: tomorrow }, { type: 'entry', fine: 8000, from: tomorrow }, { type: 'extraction', from: tomorrow },
    ] })
    expect(lawCodes([code], Date.parse(tomorrow))).toEqual({ a: [
      { type: 'aggression' }, { type: 'entry', fine: 8000 }, { type: 'extraction' },
    ] })
    expect(lawCodes([{ ...code, ends_at: tomorrow }], Date.parse(signed)).a.some(law => law.from)).toBe(false)
  })

  it('skips unsigned, ended and expired codes, joint treaties, permits and claims', () => {
    expect(lawCodes([
      { ...code, status: 'proposed' }, { ...code, status: 'ended' },
      { ...code, ends_at: tomorrow }, { ...code, declaration_type: 'grant' },
      { ...code, parties: [...code.parties, { faction_id: 'b', label: 'Beta' }] },
      { ...code, clauses: [{ type: 'claim', systems: ['north'] }, { type: 'permit', right: 'entry' }] },
    ], Date.parse(tomorrow))).toEqual({})
  })

  it('matches any selected law across visible claims, even when the code is a separate proclamation', () => {
    const systems = [
      { id: 'open' }, { id: 'north', claims: [a] }, { id: 'south', claims: [b] },
      { id: 'both', claims: [a, b] }, { id: 'hidden', claims: [a] },
    ]
    const codes = lawCodes([code], Date.parse(signed))
    codes.b = [{ type: 'piracy' }, { type: 'mine_placement' }]
    const matches = matchLawSystems(systems, codes, ['entry', 'piracy'], id => id !== 'hidden')
    expect([...matches.keys()]).toEqual(['north', 'south', 'both'])
    expect(matches.get('both')).toEqual({ closed: true, text: '[AAA] Closed borders (5,000 cr) · [BBB] Piracy ban' })
    expect(matches.get('south')).toEqual({ closed: false, text: '[BBB] Piracy ban' })
    expect(matchLawSystems(systems, codes, ['mine_placement']).get('both')?.closed).toBe(false)
    expect(matchLawSystems(systems, codes, []).size).toBe(0)
  })

  it('lists every current and upcoming law for a system, whatever the filter', () => {
    const codes = lawCodes([code], Date.parse(signed))
    expect(matchLawSystems([{ id: 'north', claims: [a] }], codes, ['extraction']).size).toBe(0)
    const lines = systemLaws([a, b], codes)
    expect(lines.slice(0, 2)).toEqual(['[AAA] Murder ban (100 cr)', '[AAA] Closed borders (5,000 cr)'])
    expect(lines.slice(2).map(line => line.split(' · From ')[0])).toEqual(
      ['[AAA] Aggression ban', '[AAA] Closed borders (8,000 cr)', '[AAA] Extraction ban'])
    expect(systemLaws(undefined, codes)).toEqual([])
  })

  it('includes aggression in murder protections and shows the actual broader law and fine', () => {
    const systems = [{ id: 'north', claims: [a, b] }]
    const matches = matchLawSystems(systems, {
      a: [{ type: 'aggression', fine: 600 }],
      b: [{ type: 'murder' }],
    }, ['murder'])
    expect(matches.get('north')?.text).toBe('[AAA] Aggression ban (600 cr) · [BBB] Murder ban')
    expect(matchLawSystems(systems, { b: [{ type: 'murder' }] }, ['aggression']).size).toBe(0)
  })

  it('keeps each claimant and whole fines in a crowded tooltip, with full scope in the panel', () => {
    const systems = [{ id: 'both', claims: [a, b] }]
    const selected = readLawSelection('recon', 'entry,contraband,hunting,livestock,murder')
    const rules = [
      { type: 'contraband' as const, scope: 'Cargo · Marker Mines · Fitted · Mine Launcher I' },
      { type: 'hunting' as const, scope: 'Wild species · Glintfin' },
      { type: 'livestock' as const },
      { type: 'entry' as const, fine: 5000 },
    ]
    const both = matchLawSystems(systems, { a: rules, b: [{ type: 'murder', fine: 12000 }] }, selected).get('both')
    expect(both?.tooltip).toBe('[AAA] Contraband ban, Wild hunting ban, Livestock protection, Closed borders (5,000 cr) · [BBB] Murder ban (12,000 cr) · Select for details')
    expect(both?.text).toContain('Cargo · Marker Mines · Fitted · Mine Launcher I')
    expect(both?.text).toContain('Wild species · Glintfin')
    const crowded = matchLawSystems(systems, { a: rules, b: [...rules, { type: 'murder' }] }, selected).get('both')
    expect(crowded?.tooltip).toBe('[AAA] 4 laws · [BBB] 5 laws · Select for details')
  })

  it('restores only supported choices for each view and tolerates invalid storage', () => {
    expect(readLawSelection('map', 'piracy,entry,entry')).toEqual(['entry'])
    expect(readLawSelection('recon', 'piracy,unknown,entry')).toEqual(['entry', 'piracy'])
    expect(readLawSelection('play', 'entry,extraction')).toEqual(['entry', 'extraction'])
    expect(readLawSelection('play', '{bad')).toEqual([])
    expect(readLawSelection('map', null)).toEqual([])
  })

  it('shows the current cargo, fit and wildlife rules in Play and Recon only', () => {
    const selected = 'contraband,hunting,livestock'
    const systems = [{ id: 'port', claims: [a] }]
    const rules = { ...code, clauses: [{ type: 'law_code', law_schedule: [
      { type: 'contraband', cargo: ['marker_mines'], effective_at: signed, fine: 500 },
      { type: 'contraband', fitted: ['mine_launcher_ii'], effective_at: tomorrow },
      { type: 'hunting', species: ['glintfin'], effective_at: signed },
      { type: 'hunting', all_wild: true, effective_at: tomorrow },
      { type: 'livestock', effective_at: signed },
    ] }] }
    expect(readLawSelection('map', selected)).toEqual([])
    for (const view of ['play', 'recon'] as const) {
      const filters = readLawSelection(view, selected)
      const textAt = (date: string) => matchLawSystems(systems, lawCodes([rules], Date.parse(date)), filters).get('port')?.text
      expect(textAt(signed)).toContain('Contraband ban (500 cr) · Cargo · Marker Mines')
      expect(textAt(signed)).toContain('Wild species · Glintfin')
      expect(textAt(signed)).toContain('Livestock protection')
      expect(textAt(signed)).not.toContain('Mine Launcher II')
      expect(textAt(tomorrow)).not.toContain('Marker Mines')
      expect(textAt(tomorrow)).toContain('Fitted · Mine Launcher II')
      expect(textAt(tomorrow)).toContain('All wild species')
    }
  })
})
