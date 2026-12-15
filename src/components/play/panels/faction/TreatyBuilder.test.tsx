import { expect, mock, spyOn, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import * as bindings from '@/lib/spacemolt'
import { TreatyBuilder, type BuilderMode } from './TreatyBuilder'
import { emptyDraft, lawDraft, newClause, type ClauseDraft } from './treaties'

function editor(mode: BuilderMode, clauses: ClauseDraft[] = [], others = '') {
  try {
    spyOn(bindings, 'useStations').mockReturnValue({ data: [], error: null })
    spyOn(bindings, 'useCatalog').mockReturnValue({ data: { items: [{ id: 'marker_mines', effect: { mine: {} } }] }, error: null })
    return renderToStaticMarkup(<TreatyBuilder mode={mode} initial={emptyDraft({ clauses, others })}
      usId="alpha" usName="Alpha" target="Beta" targetId="beta" parties={mode === 'counter' ? ['BETA'] : []} onTarget={() => {}} wars={[]} busy={false}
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
  for (const type of ['claim', 'law_code']) {
    expect(solo).toContain(`value="${type}"`)
    for (const other of [joint, grant, treaty]) expect(other).not.toContain(`value="${type}"`)
  }
  for (const type of ['acknowledge_claim', 'territorial_access']) {
    expect(treaty).toContain(`value="${type}"`)
    for (const other of [solo, joint, grant]) expect(other).not.toContain(`value="${type}"`)
  }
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
