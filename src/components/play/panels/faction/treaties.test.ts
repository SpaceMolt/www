import { describe, expect, it } from 'bun:test'
import type { TreatyInfo } from '@spacemolt/lib'
import {
  LAW_TYPES, SAMPLES, canEditClause, draftFromAmendment, draftFromTreaty, draftTerms, emptyDraft, feeBps, groupTreaties, intelSources, joinedWars,
  lawDraft, mineItemIDs, newClause, resolveFaction, validateDraft, treatyAcceptance, pirateTrialExtension,
} from './treaties'

const ids = { us: 'f_us', them: 'BETA' }

const treaty = (fields: Partial<TreatyInfo>): TreatyInfo => ({
  id: 't', kind: 'treaty', name: 'T', status: 'active', version: 1, public: false, created_at: '', proposed_by: 'f_us', clauses: [],
  parties: [{ faction_id: 'f_us', label: 'Us [US]' }, { faction_id: 'f_b', label: 'Beta [BETA]' }],
  ...fields,
})

describe('pirate treaty replies', () => {
  it('lists a converted office in force and preserves the crew note and docking terms on amendment', () => {
    const crew = 'pirate_kael'
    const converted = treaty({
      proposed_by: crew, preamble: 'Keep your berth.',
      parties: [{ faction_id: ids.us, label: 'Us' }, { faction_id: crew, label: 'Kael' }],
      clauses: [{ type: 'docking', grantor: crew, base_id: 'home' }],
    })
    expect(groupTreaties([converted], ids.us)).toMatchObject({ inForce: [converted], received: [], sent: [] })
    const draft = draftFromTreaty(converted, ids.us, { keepEnd: true })
    expect(draft).toMatchObject({ preamble: converted.preamble, duration: '' })
    expect(draftTerms(draft, { us: ids.us, them: crew }).clauses).toEqual(converted.clauses)
  })

  it('allows indefinite accords and fixed offers from 3 to 90 days', () => {
    const validate = (duration: string) => validateDraft(emptyDraft({ duration, clauses: [newClause('non_aggression')] }), { crew: true })
    for (const days of ['', '0', '3', '5', '14', '30', '90']) expect(validate(days)).toEqual([])
    for (const days of ['-1', '1', '2', '3.5', '91']) expect(validate(days)).toHaveLength(1)
  })

  it('distinguishes a trial extension from a counterable amendment', () => {
    const offer = { ...treaty({ proposed_by: 'pirate_kael' }), keep_ends_at: false }
    expect(pirateTrialExtension(treaty({ duration_days: 3, amendment: offer }))).toBe(true)
    expect(pirateTrialExtension(treaty({ duration_days: 3, amendment: { ...offer, keep_ends_at: true } }))).toBe(false)
    expect(pirateTrialExtension(treaty({ duration_days: 3, amendment: { ...offer, proposed_by: 'f_b' } }))).toBe(false)
  })

  it('sends the displayed counter version even when the active version differs', () => {
    const crew = 'pirate_kael'
    const offer = treaty({ status: 'proposed', proposed_by: crew, version: 2 })
    expect(treatyAcceptance(offer)).toEqual({ treaty_id: 't', to_version: 2 })
    const amendment = { ...offer, proposed_by: ids.us, amendment: { ...offer, version: 4 } }
    expect(treatyAcceptance(amendment)).toEqual({ treaty_id: 't', to_version: 4 })
    expect(treatyAcceptance(treaty({}))).toEqual({ treaty_id: 't' })
  })

  it('requires the stronghold for docking and rejects terms crews cannot sign', () => {
    const check = (clause: ReturnType<typeof newClause>) => validateDraft(emptyDraft({ clauses: [clause] }), { crew: true })
    const dock = newClause('docking', { grantor: 'them' })
    expect(check(dock).join()).toContain('stronghold')
    expect(check({ ...dock, base_id: 'home' })).toEqual([])
    expect(check(newClause('non_aggression', { grantor: 'us' }))).not.toEqual([])
    expect(check(newClause('non_aggression', { text: 'except Sundays' }))).not.toEqual([])
    expect(check(newClause('territorial_access', { permit: lawDraft('extraction'), recipients: 'pirate_kael' })).join()).toContain('right')
    expect(check(newClause('tribute', { credits: '1000' })).join()).toContain('docking')
    expect(validateDraft(emptyDraft({ clauses: [newClause('docking')] }))).toEqual([])
  })

  it('takes a crew ID or its private chat address without matching a faction name', () => {
    const factions = [{ id: 'f-other', name: 'pirate_kael', tag: 'KAEL' }]
    expect(resolveFaction('crew:pirate_kael', factions)).toBe('pirate_kael')
    expect(resolveFaction('pirate_kael', factions)).toBe('pirate_kael')
    expect(resolveFaction('pirate_traders', [{ ...factions[0], name: 'pirate_traders' }])).toBe('f-other')
    expect(resolveFaction('KAEL', factions)).toBe('f-other')
  })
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

describe('territorial terms', () => {
  const solo = { proclamation: true }
  const code = (...laws: ReturnType<typeof lawDraft>[]) => emptyDraft({ clauses: [newClause('law_code', { laws })] })

  it('preserves claim IDs and the proposed code, without copying the effective schedule back', () => {
    const laws = [
      { type: 'entry' }, { type: 'extraction' }, { type: 'murder', fine: 12000 }, { type: 'piracy' }, { type: 'mine_placement' },
      { type: 'contraband', cargo: ['marker_mines'], fitted: ['mine_launcher_i'] },
      { type: 'hunting', all_wild: true }, { type: 'livestock' }, { type: 'fleet_passage', max_guns: 0, fine: 2000 },
    ]
    const claim = { type: 'claim', systems: ['rift', 'blackthorn'] }
    const decl = treaty({ clauses: [
      { ...claim, system_names: ['Rift', 'Blackthorn'] },
      { type: 'law_code', laws, law_schedule: [{ type: 'hunting', species: ['glintfin'] }] },
    ] })
    const draft = draftFromTreaty(decl, ids.us, { keepEnd: true })
    expect(validateDraft(draft, solo)).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([claim, { type: 'law_code', laws }])
    expect(validateDraft(draft, { ...solo, parties: 2 })).toHaveLength(2)
    expect(validateDraft(draft)).toHaveLength(2)
  })

  it('keeps an objection separate from the parties and only accepts it on a solo proclamation', () => {
    const objection = { type: 'object_claim', claimant: 'f_other', systems: ['rift', 'blackthorn'] }
    const draft = draftFromTreaty(treaty({ clauses: [objection] }), ids.us)
    const options = { ...solo, author: [ids.us, 'US'] }
    expect(validateDraft(draft, options)).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([objection])
    expect(validateDraft(draft, { ...solo, parties: 2 })).toHaveLength(1)
    expect(validateDraft(draft)).toHaveLength(1)
    for (const claimant of ['', 'X, Y', ids.us, 'us']) {
      draft.clauses[0].claimant = claimant
      expect(validateDraft(draft, options)).toHaveLength(1)
    }
    draft.clauses[0] = newClause('object_claim', { claimant: 'X' })
    expect(validateDraft(draft, options)).toHaveLength(1)
  })

  it('requires explicit recipients, one grantor and eligible systems for construction permits', () => {
    const permit = newClause('construction_permit', { systems: 'Rift, LHS 1140', recipients: 'BETA' })
    const draft = emptyDraft({ clauses: [permit] })
    expect(validateDraft(draft)).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([{ type: 'construction_permit', grantor: ids.us, recipients: ['BETA'], systems: ['Rift', 'LHS 1140'] }])
    for (const change of [{ systems: '' }, { grantor: 'both' }, { recipients: '' }]) {
      expect(validateDraft(emptyDraft({ clauses: [{ ...permit, ...change }] }))).toHaveLength(1)
    }
    expect(validateDraft(draft, solo)).toHaveLength(1)
    expect(validateDraft(draft, { grantOnly: true })).toHaveLength(1)
  })

  it('preserves war recognition when editing a combat law and omits it when turned off', () => {
    for (const type of ['aggression', 'murder']) {
      const clauses = [{ type: 'law_code', laws: [{ type, fine: 500, respect_declared_wars: true }] }]
      const draft = draftFromTreaty(treaty({ clauses }), ids.us)
      expect(draftTerms(draft, ids).clauses).toEqual(clauses)
      draft.clauses[0].laws[0].respect_declared_wars = false
      expect(draftTerms(draft, ids).clauses).toEqual([{ type: 'law_code', laws: [{ type, fine: 500 }] }])
    }
  })

  it('rejects duplicate codes and conflicting laws, missing scopes and unsafe numbers', () => {
    const one = code(lawDraft('entry'))
    expect(validateDraft({ ...one, clauses: [...one.clauses, ...one.clauses] }, solo)).toHaveLength(1)
    for (const invalid of [
      code(), code(lawDraft('murder'), lawDraft('aggression')), code(lawDraft('contraband')), code(lawDraft('hunting')),
      code({ ...lawDraft('entry'), fine: '9007199254740992' }), code({ ...lawDraft('livestock'), fine: '-1' }),
      ...['', '0.5', '-2', '51'].map(max_guns => code({ ...lawDraft('fleet_passage'), max_guns })),
    ]) expect(validateDraft(invalid, solo)).toHaveLength(1)
    const draft = code({ ...lawDraft('fleet_passage'), max_guns: '50' }, { ...lawDraft('hunting'), species: ' glintfin, crab ' })
    expect(validateDraft(draft, solo)).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([{ type: 'law_code', laws: [
      { type: 'fleet_passage', max_guns: 50 }, { type: 'hunting', species: ['glintfin', 'crab'] },
    ] }])
  })

  it('keeps every right explicit when countering an amendment, including a permit without a gun limit', () => {
    const scopes = {
      hunting: { species: ['glintfin'] }, livestock: { brands: ['ranch_owner'] },
      contraband: { cargo: ['marker_mines', 'scrap_mines'], fitted: ['mine_launcher_i'] },
    }
    const clauses = LAW_TYPES.map(right => ({
      type: 'territorial_access', grantor: 'f_us', recipients: ['f_b'], right, ...scopes[right],
    }))
    const t = treaty({ amendment: { version: 2, proposed_by: 'f_b', at: '', name: 'Permits', public: false, clauses } })
    const draft = draftFromAmendment(t, ids.us)
    expect(validateDraft(draft)).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual(clauses.map(c => ({ ...c, recipients: ['BETA'] })))
  })

  it('keeps the claimant and the exact permit recipients on a multiparty agreement', () => {
    const base = treaty({})
    const t = treaty({
      parties: [...base.parties, { faction_id: 'f_c', label: 'Gamma [GAMM]' }],
      clauses: [
        { type: 'acknowledge_claim', grantor: 'f_b', recipients: ['f_us'], systems: ['rift'] },
        { type: 'territorial_access', grantor: 'f_c', recipients: ['f_us', 'f_b'], right: 'fleet_passage' },
        { type: 'construction_permit', grantor: 'f_c', recipients: ['f_us', 'f_b'], systems: ['rift'] },
      ],
    })
    const draft = draftFromTreaty(t, ids.us)
    expect(validateDraft(draft, { parties: 3 })).toEqual([])
    expect(draftTerms(draft, ids).clauses).toEqual([
      { type: 'acknowledge_claim', grantor: 'BETA', recipients: ['US'], systems: ['rift'] },
      { type: 'territorial_access', grantor: 'GAMM', recipients: ['US', 'BETA'], right: 'fleet_passage' },
      { type: 'construction_permit', grantor: 'GAMM', recipients: ['US', 'BETA'], systems: ['rift'] },
    ])
    expect(validateDraft(draft, { grantOnly: true })).toHaveLength(3)
    draft.clauses[0].recipients = 'US, GAMM'
    draft.clauses[1].recipients = ''
    expect(validateDraft(draft)).toHaveLength(2)
    for (const right of ['contraband', 'hunting', 'livestock'] as const) {
      const clause = newClause('territorial_access', { recipients: 'BETA', permit: lawDraft(right) })
      expect(validateDraft(emptyDraft({ clauses: [clause] }))).toHaveLength(1)
    }
  })

  it('uses only actual catalog mine items and freezes their IDs in the selected scope', () => {
    const items = [
      { id: 'mine_launcher_i', ammo_type: 'mine' }, { id: 'minerals' }, { id: 'miner', effect: { subtype: 'mining' } },
      { id: 'marker_mines', effect: { mine: {} } }, { id: 'hidden_charge', effect: { mine: {} } },
    ]
    const cargo = mineItemIDs(items).join(', ')
    items.push({ id: 'later_mine', effect: { mine: {} } })
    const d = code({ ...lawDraft('contraband'), cargo })
    expect(draftTerms(d, ids).clauses).toEqual([{ type: 'law_code', laws: [{ type: 'contraband', cargo: ['hidden_charge', 'marker_mines'] }] }])
  })

  it('blocks editing unknown terms before a replacement could drop them', () => {
    expect(canEditClause({ type: 'law_code', laws: [{ type: 'entry' }, { type: 'new_law' }] })).toBe(false)
    expect(canEditClause({ type: 'territorial_access', right: 'new_right' })).toBe(false)
    expect(canEditClause({ type: 'law_code', law_schedule: [{ type: 'entry' }] })).toBe(false)
    expect(canEditClause({ type: 'territorial_access', right: 'fleet_passage' })).toBe(true)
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
