import { describe, expect, it } from 'bun:test'
import { fineActions } from './FinesSection'

const fine = { fine_id: 'one', law: 'aggression', faction_id: 'pirate_kael', credits: 40000, status: 'open' }
const bill = { ...fine, treaty: { treaty_id: 'accord', version: 3, debtor: 'ours', evidence: '', remedy: '', deadline: '' } }
const pilot = { canSpend: false, canReview: false, canIssue: false }

describe('faction notices', () => {
  it('names the actual wallet and never charges an individual for the faction', () => {
    expect(fineActions(fine, false, pilot)[0].message).toContain('your wallet')
    expect(fineActions(bill, false, pilot)).toEqual([])
    expect(fineActions(bill, false, { ...pilot, canSpend: true })[0].message).toContain('faction treasury')
  })

  it('distinguishes a request for review from waiving our own claim', () => {
    const officer = { ...pilot, canReview: true, canIssue: true }
    expect(fineActions(bill, false, officer).map(a => a.label)).toEqual(['Request review'])
    expect(fineActions(bill, true, officer).map(a => a.label)).toEqual(['Waive'])
    expect(fineActions({ ...bill, status: 'paid' }, false, officer)).toEqual([])
  })
})
