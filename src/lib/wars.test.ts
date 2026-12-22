import { describe, expect, it } from 'bun:test'
import { factionWars, outcomeLabel, warFoe, warLeads, warStatus, warTitle, type WarSummary } from './wars'

const zero = { ships: 0, value: 0 }
const losses = { attacker: zero, defender: zero, ally: zero, innocent: zero, pirate: zero, police: zero, other_npc: zero }
const war = (id: string, atk: string, def: string, ended_at?: string): WarSummary => ({
  id,
  attacker: { id: atk, name: atk, tag: atk },
  defender: { id: def, name: def, tag: def },
  started_at: '2026-12-01T00:00:00Z',
  ended_at,
  end_reason: ended_at ? 'peace' : undefined,
  battles: 0,
  losses,
})

describe('factionWars', () => {
  it('splits wars on either side into active and past, and skips the rest', () => {
    const wars = [war('a', 'RED', 'BLU'), war('b', 'GRN', 'RED', '2026-12-05T00:00:00Z'), war('c', 'GRN', 'BLU')]
    const { active, past } = factionWars(wars, 'RED')
    expect(active.map(w => w.id)).toEqual(['a'])
    expect(past.map(w => w.id)).toEqual(['b'])
  })

  it('counts a war the faction fights in by war pact, but not one it sits out', () => {
    const ally = (side: 'defender' | 'none') => ({
      ...war('d', 'GRN', 'BLU'),
      members: [{ id: 'RED', name: 'RED', tag: 'RED', side, via: 'war_pact' as const, joined_at: '', losses: zero }],
    })
    expect(factionWars([ally('defender')], 'RED').active.map(w => w.id)).toEqual(['d'])
    expect(factionWars([ally('none')], 'RED').active).toEqual([])
  })
})

describe('warFoe', () => {
  it('names the enemy leader for a leader and for a war-pact ally', () => {
    const w: WarSummary = {
      ...war('a', 'RED', 'BLU'),
      members: (['attacker', 'defender'] as const).map(side => (
        { id: side, name: side, tag: side === 'attacker' ? 'GRN' : 'YEL', side, via: 'war_pact', joined_at: '', losses: zero }
      )),
    }
    expect(['RED', 'BLU', 'GRN', 'YEL'].map(tag => warFoe(w, tag).tag)).toEqual(['BLU', 'RED', 'BLU', 'RED'])
  })
})

describe('warLeads', () => {
  it('counts a target added later as a leader of the defending side, and an ally as none', () => {
    const member = (tag: string, via: 'target' | 'war_pact') => (
      { id: tag, name: tag, tag, side: 'defender' as const, via, joined_at: '', losses: zero }
    )
    const w: WarSummary = { ...war('a', 'RED', 'BLU'), members: [member('GRN', 'target'), member('YEL', 'war_pact')] }
    expect(['RED', 'BLU', 'GRN', 'YEL'].map(tag => warLeads(w, tag))).toEqual(['attacker', 'defender', 'defender', undefined])
  })
})

describe('warTitle', () => {
  it('uses the war name, or the matchup for a war declared before names', () => {
    expect(warTitle({ ...war('a', 'RED', 'BLU'), name: 'The Rim War' })).toBe('The Rim War')
    expect(warTitle(war('a', 'RED', 'BLU'))).toBe('[RED] vs [BLU]')
  })
})

describe('outcomeLabel', () => {
  it('names the winning tag, or Draw / Other', () => {
    const w = war('a', 'RED', 'BLU')
    expect(outcomeLabel(w, 'attacker')).toBe('[RED]')
    expect(outcomeLabel(w, 'defender')).toBe('[BLU]')
    expect(outcomeLabel(w, 'draw')).toBe('Draw')
    expect(outcomeLabel(w, 'other')).toBe('Other')
  })
})

describe('warStatus', () => {
  it('counts whole days while active and names the end once over', () => {
    expect(warStatus(war('a', 'RED', 'BLU'), Date.parse('2026-12-04T12:00:00Z'))).toBe('At war 3 days')
    expect(warStatus(war('a', 'RED', 'BLU'), Date.parse('2026-12-02T01:00:00Z'))).toBe('At war 1 day')
    expect(warStatus(war('b', 'RED', 'BLU', '2026-12-05T12:00:00Z'))).toBe('Ended by peace on Dec 5, 2026')
  })
})
