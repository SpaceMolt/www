import { expect, mock, spyOn, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import * as bindings from '@/lib/spacemolt'
import { TreatyBuilder, type BuilderMode } from './TreatyBuilder'
import { emptyDraft, lawDraft, newClause, type ClauseDraft } from './treaties'

function editor(mode: BuilderMode, clauses: ClauseDraft[] = [], others = '', parties = mode === 'counter' || mode === 'amend' ? ['BETA'] : [], targetId = 'beta') {
  try {
    spyOn(bindings, 'useStations').mockReturnValue({ data: [], error: null })
    spyOn(bindings, 'useCatalog').mockReturnValue({ data: { items: [{ id: 'marker_mines', effect: { mine: {} } }] }, error: null })
    return renderToStaticMarkup(<TreatyBuilder mode={mode} initial={emptyDraft({ clauses, others })}
      usId="alpha" usName="Alpha" usTag="ALPH" target="Beta" targetId={targetId} parties={parties} onTarget={() => {}} wars={[]} busy={false}
      onSubmit={() => {}} onCancel={() => {}} />)
  } finally {
    mock.restore()
  }
}

test('only solo proclamations offer claims and codes, even with a target left in the faction panel', () => {
  const solo = editor('proclamation')
  const joint = editor('proclamation', [], 'BETA')
  const grant = editor('grant')
  const treaty = editor('propose')
  for (const type of ['claim', 'law_code', 'object_claim']) {
    expect(solo).toContain(`value="${type}"`)
    for (const other of [joint, grant, treaty]) expect(other).not.toContain(`value="${type}"`)
  }
  for (const type of ['acknowledge_claim', 'territorial_access', 'construction_permit']) {
    expect(treaty).toContain(`value="${type}"`)
    for (const other of [solo, joint, grant]) expect(other).not.toContain(`value="${type}"`)
  }
})

test('an objection names an outside claimant, while construction consent is a grant between parties', () => {
  const objection = editor('proclamation', [newClause('object_claim', { claimant: 'DELT', systems: 'Rift' })])
  expect(objection).toContain('value="DELT"')
  expect(objection).toContain('Rift')
  expect(objection).not.toContain('aria-label="Grantor"')
  const permit = editor('propose', [newClause('construction_permit', { systems: 'Blackthorn' })])
  expect(permit).toMatch(/readOnly[^>]*value="beta"/)
  expect(permit).toContain('Blackthorn')
  expect(permit).toContain('aria-label="Grantor"')
})

test('two-party territorial terms follow the current target and grantor while explicit multiparty recipients stay editable', () => {
  const terms = [
    newClause('territorial_access', { recipients: 'old-target' }),
    newClause('acknowledge_claim', { grantor: 'them', systems: 'rift' }),
  ]
  const pair = editor('propose', terms)
  expect(pair).not.toContain('old-target')
  expect(pair).toMatch(/readOnly[^>]*value="beta"/)
  expect(pair).toMatch(/readOnly[^>]*value="alpha"/)
  const group = editor('propose', terms, 'old-target')
  expect(group).toMatch(/Recipients · [^<]*<\/span><input[^>]*value="old-target"/)
  expect(group).not.toContain('readOnly')
})

for (const others of ['DELT', '']) {
  test(`a removed grantor stays visible and blocks submission with ${others ? 'three' : 'two'} parties`, () => {
    for (const type of ['territorial_access', 'acknowledge_claim', 'construction_permit', 'tribute', 'docking'] as const) {
      const clause = newClause(type, { grantor: 'GAMM', recipients: 'alpha', systems: 'rift', credits: '5' })
      const html = editor('propose', [clause], others)
      const picker = html.match(/<select[^>]*aria-label="Grantor"[^>]*>.*?<\/select>/)?.[0] ?? ''
      expect(picker).toMatch(/<option[^>]*selected[^>]*>[^<]*GAMM[^<]*<\/option>/)
      expect(picker).toContain('Choose a grantor')
      const submit = html.match(/<button[^>]*>(?:(?!<\/button>).)*Propose Treaty<\/button>/)?.[0] ?? ''
      expect(submit).toMatch(/^<button[^>]*disabled/)
    }
  })
}

test('an explicit grantor can stay by ID on a proposal or by tag on an existing treaty', () => {
  const term = newClause('territorial_access', { grantor: 'beta', recipients: 'alpha' })
  const pair = editor('propose', [term])
  expect(pair).toMatch(/<option value="them" selected[^>]*>They give/)
  expect(pair).toMatch(/readOnly[^>]*value="alpha"/)
  const grant = { ...term, grantor: 'GAMM', recipients: 'alpha, BETA' }
  for (const html of [
    editor('propose', [grant], 'GAMM'),
    editor('amend', [grant], 'GAMM'),
    editor('counter', [grant], '', ['BETA', 'GAMM']),
  ]) {
    expect(html).toMatch(/<option value="GAMM" selected[^>]*>GAMM gives/)
    expect(html).toContain('value="alpha, BETA"')
    expect(html).not.toContain('Choose a grantor')
    expect(html).not.toMatch(/<button[^>]*disabled/)
  }
})

test('only combat laws can recognize declared wars, and recognition defaults to off', () => {
  for (const type of ['murder', 'aggression'] as const) {
    const law = lawDraft(type)
    const render = () => editor('proclamation', [newClause('law_code', { laws: [law] })])
    expect(render()).toMatch(/<input type="checkbox"\/>Respect declared wars/)
    law.respect_declared_wars = true
    expect(render()).toMatch(/<input type="checkbox" checked=""\/>Respect declared wars/)
    expect(editor('propose', [newClause('territorial_access', { permit: law })])).not.toContain('Respect declared wars')
  }
  expect(editor('proclamation', [newClause('law_code', { laws: [lawDraft('piracy')] })])).not.toContain('Respect declared wars')
})

test('a fleet restriction accepts zero and the permit carries no gun limit or system field', () => {
  const fleet = { ...lawDraft('fleet_passage'), max_guns: '0' }
  const law = editor('proclamation', [newClause('law_code', { laws: [fleet, lawDraft('contraband')] })])
  expect(law).toContain('Maximum fitted guns per jump')
  expect(law).toContain('value="0"')
  expect(law).toContain('Add all mines')
  const right = editor('counter', [newClause('territorial_access', { permit: fleet, recipients: 'BETA' })])
  expect(right).toContain('value="BETA"')
  expect(right).toContain('value="fleet_passage"')
  expect(right).not.toContain('Maximum fitted guns per jump')
  expect(right).toContain('Only the leader’s permit applies')
  expect(right).not.toContain('Systems ·')
})

test('crew offers show the stronghold requirement and only negotiable rights', () => {
  const html = editor('propose', [
    newClause('docking', { grantor: 'them' }), newClause('non_aggression'), newClause('territorial_access'),
  ], '', [], 'pirate_kael')
  expect(html).toContain('Stronghold base ID')
  expect(html).not.toContain('blank = all their stations')
  expect(html).not.toContain('Optional wording')
  expect(html).not.toContain('aria-label="Grantor"')
  expect(html).toContain('value="mine_placement"')
  expect(html).not.toContain('value="extraction"')
})
