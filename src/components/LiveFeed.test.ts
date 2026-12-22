import { describe, expect, it } from 'bun:test'
import { EMPIRE_COLORS, eventConfig, isDisplayable } from './LiveFeed'
import { expectExactEmpireKeys } from '@/test/canonicalEmpires'

describe('LiveFeed EMPIRE_COLORS', () => {
  it('has exactly the 5 canonical empire ids as keys (no stray, typo\'d, or missing keys)', () => {
    expectExactEmpireKeys(Object.keys(EMPIRE_COLORS))
  })
})

describe('LiveFeed isDisplayable', () => {
  it('drops noise and private-chat stubs, keeps public chat', () => {
    expect(isDisplayable({ type: 'player_profile_update', data: { username: 'a' } })).toBe(false)
    expect(isDisplayable({ type: 'captains_log', data: { player: 'a' } })).toBe(false)
    expect(isDisplayable({ type: 'chat', data: { channel: 'faction', sender: 'a' } })).toBe(false)
    expect(isDisplayable({ type: 'chat', data: { channel: 'dm', sender: 'a' } })).toBe(false)
    expect(isDisplayable({ type: 'chat', data: { channel: 'system', sender: 'a', content: 'hi' } })).toBe(true)
  })
})

describe('LiveFeed event text', () => {
  const text = (type: string, data: Record<string, string | number>) =>
    eventConfig[type].format(data).replace(/<[^>]+>/g, '')

  it('names both factions of a war', () => {
    expect(text('faction_war', { aggressor_faction_name: 'Red', defender_faction_name: 'Blue' })).toBe('Red declared war on Blue')
  })

  it('says which war a pact partner joined', () => {
    expect(text('faction_treaty', {
      event: 'joined_war', treaty_id: 't1', name: 'Pact', faction1_name: 'Green', faction2_name: 'Red', enemy_faction_name: 'Blue',
    })).toBe('Green joined Red in war against Blue under Pact')
  })

  it('escapes a new faction name once', () => {
    expect(text('faction_created', { leader: 'Vex', faction_tag: 'S&S', faction_name: "Sam's" })).toBe('Vex created faction [S&amp;S] Sam&#039;s')
  })

  it('shows a readable class for a captured ship', () => {
    expect(text('ship_captured', { captor: 'Vex', former_owner: 'Ace', ship_class: 'deep_survey', system_name: 'Sol' })).toBe("Vex captured Ace's Deep Survey in Sol")
  })
})
