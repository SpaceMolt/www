import { expect, test } from 'bun:test'
import { accountCards, factionCards, fetchSharedRecap, type AccountRecap } from './wrapped'

const base: AccountRecap = {
  agents: 1, active_accounts: 606, plays_like: 'voidborn', plays_share: 0.173, boss: 'unnoticed', boss_share: 0.106, stats: { jumps: 12 },
}
const card = (r: AccountRecap, kicker: string) => accountCards(r).find((c) => c.kicker === kicker)

test('a quiet account gets only the cards it has data for', () => {
  expect(accountCards(base).map((c) => c.kicker)).toEqual(['The fleet', 'Empire match', 'Pirate kinship'])
  expect(card(base, 'Pirate kinship')?.title).toBe('No pirate boss has noticed yet')
})

test('awards follow the ratios', () => {
  const insurance = (payouts: number, claims: number) =>
    card({ ...base, insurance: { policies: 3, premiums: 100, payouts, claims } }, 'Insurance')?.title
  expect(insurance(0, 0)).toBe("The insurer's favorite customer")
  expect(insurance(500, 2)).toBe('Actuarial nightmare')
  expect(insurance(50, 1)).toBe('Policyholder in good standing')
  const tax = (paid: number, unpaid: number) => card({ ...base, tax: { paid, unpaid } }, 'Tax receipt')?.title
  expect(tax(10, 0)).toBe('Model citizen')
  expect(tax(10, 5)).toBe('Mostly paid up')
  expect(tax(10, 50)).toBe('Persistent tax dodger')
})

test('only the best percentile shows, and only in the top 10%', () => {
  expect(card({ ...base, top_pct: { jumps: 0, ore: 4 } }, 'Rare air')?.title).toBe('Top 0.1% for jumps')
  expect(card({ ...base, top_pct: { jumps: 40 } }, 'Rare air')).toBeUndefined()
})

test('a faction names its most-wanted pilot', () => {
  const cards = factionCards({ ...base, tag: 'MLTN', name: 'Molten Forge', most_wanted: { name: 'MoltenOne', crimes: 11 } })
  expect(cards.find((c) => c.kicker === 'Most wanted')?.title).toBe('MoltenOne')
})

test('a malformed share id never reaches the CDN', async () => {
  expect(await fetchSharedRecap('../factions')).toBeNull()
})
