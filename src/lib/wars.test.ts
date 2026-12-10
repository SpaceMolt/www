import { describe, expect, it } from 'bun:test'
import { factionWars, outcomeLabel, warStatus, type WarSummary } from './wars'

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
