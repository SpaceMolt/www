import { describe, expect, it } from 'bun:test'
import type { TreatyInfo } from '@spacemolt/lib'
import {
  SAMPLES, draftFromAmendment, draftFromTreaty, draftTerms, emptyDraft, feeBps, groupTreaties, intelSources, joinedWars, newClause, resolveFaction, validateDraft,
} from './treaties'

const ids = { us: 'f_us', them: 'BETA' }

const treaty = (fields: Partial<TreatyInfo>): TreatyInfo => ({
  id: 't', kind: 'treaty', name: 'T', status: 'active', version: 1, public: false, created_at: '', proposed_by: 'f_us', clauses: [],
  parties: [{ faction_id: 'f_us', label: 'Us [US]' }, { faction_id: 'f_b', label: 'Beta [BETA]' }],
  ...fields,
})

describe('feeBps', () => {
  it('turns percent into basis points within 0-10%', () => {
    expect(feeBps('0.25')).toBe(25)
    expect(feeBps('10')).toBe(1000)
    expect(feeBps('0')).toBe(0)
    expect(feeBps('10.5')).toBeNull()
    expect(feeBps('-1')).toBeNull()
    expect(feeBps('')).toBeNull()
  })
})

describe('validateDraft', () => {
  const draft = (...clauses: ReturnType<typeof newClause>[]) => emptyDraft({ clauses })

  it('needs a clause', () => {
    expect(validateDraft(emptyDraft())).toEqual(['A treaty needs at least one clause.'])
  })

  it('mirrors the server clause rules', () => {
    expect(validateDraft(draft(newClause('signing_payment', { grantor: 'both', credits: '5' })))).toEqual(['Clause 1: a payment needs a grantor: the party that pays.'])
    expect(validateDraft(draft(newClause('tribute', { credits: '0' })))).toEqual(['Clause 1: credits must be at least 1.'])
    expect(validateDraft(draft(newClause('market_fee', { fee_percent: '11' })))).toEqual(['Clause 1: market fee must be 0% to 10%.'])
    expect(validateDraft(draft(newClause('fuel', { mode: 'price' })))).toEqual(['Clause 1: price must be at least 1 credit.'])
    expect(validateDraft(draft(newClause('fuel', { mode: 'bunker' })))).toEqual([])
    expect(validateDraft(draft(newClause('repair_price')))).toEqual([])
    expect(validateDraft(draft(newClause('free_text')))).toEqual(['Clause 1: free_text needs text.'])
    expect(validateDraft(draft(newClause('service_access')))).toEqual(['Clause 1: service_access needs services.'])
    expect(validateDraft(draft(newClause('end_war')))).toEqual(['Clause 1: pick the war to end.'])
  })

  it('allows only grant-able clauses in a grant', () => {
    expect(validateDraft(draft(newClause('docking'), newClause('defense_pact')), { grantOnly: true }))
      .toEqual(['Clause 2: Defense pact cannot be granted one-sidedly; propose a treaty instead.'])
  })

  it('checks the duration', () => {
    expect(validateDraft(emptyDraft({ duration: '3651', clauses: [newClause('docking')] }))).toEqual(['Duration must be 0 (indefinite) to 3650 days.'])
    expect(validateDraft(emptyDraft({ duration: '30', clauses: [newClause('docking')] }))).toEqual([])
  })
})

describe('draftTerms', () => {
  it('keeps chart grants independent of readings through edits', () => {
    const terms = draftTerms(emptyDraft({ clauses: [newClause('intel_sharing'), newClause('chart_sharing')] }), ids)
    expect(terms.clauses).toEqual([{ type: 'intel_sharing', intel: 'both' }, { type: 'chart_sharing' }])

    const signed = treaty({ clauses: [{ type: 'intel_sharing', intel: 'both' }] })
    expect(draftTerms(draftFromTreaty(signed, ids.us), ids).clauses).toEqual(signed.clauses)

    const grant = treaty({ clauses: [{ type: 'chart_sharing', grantor: 'f_us', recipients: ['f_b'] }] })
    const draft = draftFromTreaty(grant, ids.us)
    expect(validateDraft(draft, { grantOnly: true })).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([{ type: 'chart_sharing', grantor: 'f_us', recipients: ['BETA'] }])
  })

  it('sends only the fields each clause type takes', () => {
    const terms = draftTerms(emptyDraft({
      name: ' Pact ', duration: '',
      clauses: [
        newClause('market_fee', { grantor: 'us', base_id: 'base_1', fee_percent: '1.5' }),
        newClause('docking', { base_id: 'ignored' }),
        newClause('fuel', { grantor: 'them', mode: 'bunker', price: '9' }),
        newClause('signing_payment', { grantor: 'them', credits: '25000' }),
      ],
    }), ids)
    expect(terms).toEqual({
      name: 'Pact', public: false,
      clauses: [
        { type: 'market_fee', grantor: 'f_us', base_id: 'base_1', fee_bps: 150 },
        { type: 'docking' },
        { type: 'fuel', grantor: 'BETA', mode: 'bunker' },
        { type: 'signing_payment', grantor: 'BETA', credits: 25000 },
      ],
    })
  })
})

describe('draftFromAmendment', () => {
  const base = { id: 't', kind: 'treaty', name: 'Pact', public: true, duration_days: 30, clauses: [], parties: [], status: 'active', version: 1, proposed_by: 'f_us', created_at: '' }
  it('keeps the end date as a blank duration, and indefinite as 0', () => {
    const amendment = { version: 2, proposed_by: 'f_b', at: '', name: 'Pact II', public: true, clauses: [] }
    expect(draftFromAmendment({ ...base, amendment: { ...amendment, keep_ends_at: true } } as TreatyInfo, 'f_us')).toMatchObject({ name: 'Pact II', duration: '' })
    expect(draftFromAmendment({ ...base, amendment } as TreatyInfo, 'f_us')).toMatchObject({ duration: '0' })
    expect(draftTerms(draftFromAmendment({ ...base, amendment: { ...amendment, keep_ends_at: true } } as TreatyInfo, 'f_us'), ids)).not.toHaveProperty('duration_days')
  })
})

describe('samples', () => {
  it('every sample is valid and matches the documented terms', () => {
    const war = { war_url: 'https://www.spacemolt.com/wars/w1', declared_by: '', our_kills: 0, started_at: '', target_faction_id: 'f_b', target_faction_name: 'Beta', target_faction_tag: 'BETA', their_kills: 0 }
    for (const s of SAMPLES) expect(validateDraft(s.draft({ ourStation: 'base_us', war }))).toEqual([])
    const trade = draftTerms(SAMPLES.find((s) => s.key === 'trade')!.draft({ ourStation: 'base_us' }), ids)
    expect(trade.duration_days).toBe(90)
    expect(trade.clauses.slice(0, 3)).toEqual([
      { type: 'docking', grantor: 'f_us', base_id: 'base_us' },
      { type: 'service_access', grantor: 'f_us', base_id: 'base_us', services: ['market'] },
      { type: 'market_fee', grantor: 'f_us', base_id: 'base_us', fee_bps: 25 },
    ])
    const peace = draftTerms(SAMPLES.find((s) => s.key === 'peace')!.draft({ ourStation: '', war }), ids)
    expect(peace.clauses).toEqual([
      { type: 'end_war', war_id: 'w1' }, { type: 'non_aggression' }, { type: 'signing_payment', grantor: 'f_us', credits: 50000 },
    ])
  })
})

describe('draftFromTreaty', () => {
  it('round-trips an offer into the builder from our side', () => {
    const offer = treaty({
      name: 'Accord', duration_days: 30, public: true,
      clauses: [{ type: 'market_fee', grantor: 'f_b', fee_bps: 25 }, { type: 'tribute', grantor: 'f_us', credits: 100 }, { type: 'docking' }],
    })
    const draft = draftFromTreaty(offer, 'f_us')
    expect(draft.duration).toBe('30')
    expect(draft.clauses.map((c) => c.grantor)).toEqual(['them', 'us', 'both'])
    expect(draftTerms(draft, { us: 'f_us', them: 'f_b' }).clauses).toEqual(offer.clauses)
  })
})

describe('groupTreaties', () => {
  it('splits the list into the panel groups', () => {
    const list = [
      treaty({ id: 'active' }),
      treaty({ id: 'received', status: 'proposed', proposed_by: 'f_b', signed_by: ['f_b'] }),
      treaty({ id: 'sent', status: 'proposed', signed_by: ['f_us'] }),
      treaty({ id: 'embargo', kind: 'declaration', declaration_type: 'embargo' }),
      treaty({ id: 'war', kind: 'declaration', declaration_type: 'war', parties: [{ faction_id: 'f_b', label: 'B' }, { faction_id: 'f_us', label: 'U' }] }),
    ]
    const g = groupTreaties(list, 'f_us')
    expect([g.inForce, g.received, g.sent, g.byUs, g.againstUs].map((l) => l.map((t) => t.id))).toEqual([['active'], ['received'], ['sent'], ['embargo'], ['war']])
  })
})

describe('intelSources', () => {
  it('lists chart-only sources once and respects recipients and embargoes', () => {
    const charts = treaty({ clauses: [{ type: 'chart_sharing', grantor: 'f_b', recipients: ['f_us'] }] })
    const readings = treaty({ clauses: [{ type: 'intel_sharing', intel: 'mines' }] })
    const embargo = treaty({ kind: 'declaration', declaration_type: 'embargo', parties: [...charts.parties].reverse() })
    const sources = (...list: TreatyInfo[]) => intelSources(list, ids.us, 'intel_sharing').map((p) => p.faction_id)
    expect(sources(charts)).toEqual(['f_b'])
    expect(sources(charts, readings)).toEqual(['f_b'])
    expect(sources(charts, readings, embargo)).toEqual([])
    expect(sources(charts, { ...embargo, parties: charts.parties })).toEqual(['f_b'])
    expect(sources(treaty({ clauses: [{ type: 'chart_sharing', grantor: 'f_b', recipients: ['f_c'] }] }))).toEqual([])
    expect(intelSources([charts], ids.us, 'trade_intel_sharing')).toEqual([])
  })

  it('combines query filters only for the rights each source grants', () => {
    const mines = treaty({ clauses: [{ type: 'intel_sharing', intel: 'mines' }] })
    const both = treaty({ clauses: [{ type: 'intel_sharing', intel: 'both' }] })
    const charts = treaty({ clauses: [{ type: 'chart_sharing' }] })
    const source = (...list: TreatyInfo[]) => intelSources(list, ids.us, 'intel_sharing')[0]
    expect(source(mines)).toMatchObject({ charts: false, resources: false })
    expect(source(both)).toMatchObject({ charts: false, resources: true })
    expect(source(charts)).toMatchObject({ charts: true, resources: false })
    expect(source(both, charts)).toMatchObject({ charts: true, resources: true })
  })

  it('lists factions that give us intel', () => {
    const list = [
      treaty({ id: 'mutual', clauses: [{ type: 'intel_sharing' }] }),
      treaty({ id: 'ours', clauses: [{ type: 'intel_sharing', grantor: 'f_us' }], parties: [{ faction_id: 'f_us', label: 'U' }, { faction_id: 'f_c', label: 'C' }] }),
      treaty({ id: 'offer', status: 'proposed', clauses: [{ type: 'intel_sharing' }], parties: [{ faction_id: 'f_us', label: 'U' }, { faction_id: 'f_d', label: 'D' }] }),
    ]
    expect(intelSources(list, 'f_us', 'intel_sharing').map((p) => p.faction_id)).toEqual(['f_b'])
    expect(intelSources(list, 'f_us', 'trade_intel_sharing')).toEqual([])
  })
})

describe('joinedWars', () => {
  it('reads the wars from a confirm_wars_required error', () => {
    expect(joinedWars("This treaty's war pact joins these wars at once: Beta [BETA] against Red [RED]; Beta [BETA] against Blue [BLU]. Accept again with confirm_wars: true."))
      .toEqual(['Beta [BETA] against Red [RED]', 'Beta [BETA] against Blue [BLU]'])
    expect(joinedWars('Something else')).toEqual([])
  })
})

describe('resolveFaction', () => {
  it('matches a listed faction by id, tag or name', () => {
    const factions = [{ id: 'f_b', tag: 'BETA', name: 'Beta Corp' }]
    expect(resolveFaction('beta corp', factions)).toBe('f_b')
    expect(resolveFaction('BETA', factions)).toBe('f_b')
    expect(resolveFaction(' GAMA ', factions)).toBe('GAMA')
  })
})

describe('multi-party treaties', () => {
  const trio = (fields: Partial<TreatyInfo> & Record<string, unknown>) => treaty({
    parties: [{ faction_id: 'f_us', label: 'Us [US]' }, { faction_id: 'f_b', label: 'Beta [BETA]' }, { faction_id: 'f_c', label: 'Gamma [GAMM]' }],
    ...fields,
  })

  it('groups by signature: waiting for us, or signed by us and waiting for others; invitations count as received', () => {
    const list = [
      trio({ id: 'waits', status: 'proposed', proposed_by: 'f_b', signed_by: ['f_b'] }),
      trio({ id: 'signed', status: 'proposed', proposed_by: 'f_b', signed_by: ['f_b', 'f_us'] }),
      treaty({
        id: 'invite', parties: [{ faction_id: 'f_b', label: 'Beta [BETA]' }, { faction_id: 'f_c', label: 'Gamma [GAMM]' }],
        amendment: { version: 2, proposed_by: 'f_b', at: '', name: 'T', public: false, clauses: [] }, signed_by: ['f_b'],
      }),
    ]
    const g = groupTreaties(list, 'f_us')
    expect([g.received, g.sent, g.inForce].map((l) => l.map((t) => t.id))).toEqual([['waits', 'invite'], ['signed'], []])
  })

  it('needs one recipient for a payment among three parties, and sends it', () => {
    const pay = newClause('tribute', { grantor: 'us', credits: '50' })
    expect(validateDraft(emptyDraft({ clauses: [pay] }), { parties: 3 })).toEqual([
      'Clause 1: with more than two parties, a payment needs exactly one recipient: the party that is paid.',
    ])
    const toBeta = { ...pay, recipients: 'BETA' }
    expect(validateDraft(emptyDraft({ clauses: [toBeta] }), { parties: 3 })).toEqual([])
    expect(draftTerms(emptyDraft({ clauses: [toBeta] }), ids).clauses[0]).toMatchObject({ grantor: 'f_us', recipients: ['BETA'] })
  })

  it('names a third party as grantor by its tag when editing a treaty of three', () => {
    const t = trio({ clauses: [{ type: 'docking', grantor: 'f_c', recipients: ['f_us'] }] })
    expect(draftFromTreaty(t, 'f_us').clauses[0]).toMatchObject({ grantor: 'GAMM', recipients: 'US' })
  })
})
