import { describe, expect, it } from 'bun:test'
import { activeLawCodes, matchLawSystems, readLawSelection } from './mapLaws'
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
  it('applies the signed schedule at the effective time, including changes to fines and combat scope', () => {
    expect(activeLawCodes([code], Date.parse(signed) - 1)).toEqual({})
    expect(activeLawCodes([code], Date.parse(signed))).toEqual({ a: [
      { type: 'murder', fine: 100 }, { type: 'entry', fine: 5000 },
    ] })
    expect(activeLawCodes([code], Date.parse(tomorrow))).toEqual({ a: [
      { type: 'aggression' }, { type: 'entry', fine: 8000 }, { type: 'extraction' },
    ] })
  })

  it('skips unsigned, ended and expired codes, joint treaties, permits and claims', () => {
    expect(activeLawCodes([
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
    const codes = activeLawCodes([code], Date.parse(signed))
    codes.b = [{ type: 'piracy' }, { type: 'mine_placement' }]
    const matches = matchLawSystems(systems, codes, ['entry', 'piracy'], id => id !== 'hidden')
    expect([...matches.keys()]).toEqual(['north', 'south', 'both'])
    expect(matches.get('both')).toEqual({ closed: true, text: '[AAA] Closed borders (5,000 cr) · [BBB] Piracy ban' })
    expect(matches.get('south')).toEqual({ closed: false, text: '[BBB] Piracy ban' })
    expect(matchLawSystems(systems, codes, ['mine_placement']).get('both')?.closed).toBe(false)
    expect(matchLawSystems(systems, codes, []).size).toBe(0)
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

  it('restores only supported choices for each view and tolerates invalid storage', () => {
    expect(readLawSelection('map', 'piracy,entry,entry')).toEqual(['entry'])
    expect(readLawSelection('recon', 'piracy,unknown,entry')).toEqual(['entry', 'piracy'])
    expect(readLawSelection('play', 'entry,extraction')).toEqual(['entry', 'extraction'])
    expect(readLawSelection('play', '{bad')).toEqual([])
    expect(readLawSelection('map', null)).toEqual([])
  })
})
