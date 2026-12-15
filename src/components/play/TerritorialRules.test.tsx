import React from 'react'
import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { HuntRestrictions, ScanResultModal } from './shared/ScanResultModal'
import { RouteCustoms } from './panels/missions/ShippingTab'

const contact = { target_id: 'pilot', username: 'Courier', success: true, revealed_info: ['username'] }

test('a weak ship scan leaves the fit unknown, a strong scan can confirm no modules', () => {
  const weak = renderToStaticMarkup(<ScanResultModal scan={contact} onClose={() => {}} />)
  expect(weak).toContain('Unknown')
  const empty = renderToStaticMarkup(<ScanResultModal scan={{ ...contact, fitted: [] }} onClose={() => {}} />)
  expect(empty).toContain('None')
  expect(empty).not.toContain('Unknown')
  const failed = renderToStaticMarkup(<ScanResultModal scan={{ target_id: 'pilot', success: false, revealed_info: [] }} onClose={() => {}} />)
  expect(failed).not.toContain('Fitted')
})

test('a ship scan shows each fitted module and only the ammunition revealed by the scanner', () => {
  const fitted = [{ type_id: 'mine_launcher_i' }, { type_id: 'mine_launcher_i', loaded_ammo_id: 'marker_mines', current_ammo: 3 }]
  const ship = renderToStaticMarkup(<ScanResultModal scan={{ ...contact, fitted }} onClose={() => {}} />)
  expect(ship.match(/Mine Launcher I/g)).toHaveLength(2)
  expect(ship.match(/3 × Marker Mines/g)).toHaveLength(1)
})

test('hunt cards and creature scans show only the restrictions supplied for this pilot', () => {
  const animal = { ...contact, username: 'Glintfin', revealed_info: ['species'], brand_faction: '[BELL] Bell Union', brand_ranch: 'The Ranch' }
  const protectedAnimal = { ...animal, hunt_restrictions: ['[ALPH] livestock', '[GAMM] livestock'] }
  expect(renderToStaticMarkup(<HuntRestrictions target={animal} />)).toBe('')
  const scan = renderToStaticMarkup(<ScanResultModal scan={protectedAnimal} onClose={() => {}} />)
  expect(scan).toContain('[BELL] Bell Union')
  expect(scan).toContain('The Ranch')
  const battle = renderToStaticMarkup(<HuntRestrictions target={protectedAnimal} name="Glintfin" />)
  expect(battle).toContain('Glintfin')
  for (const html of [
    renderToStaticMarkup(<HuntRestrictions target={protectedAnimal} />),
    battle, scan,
  ]) {
    expect(html).toContain('[ALPH] livestock, [GAMM] livestock')
    expect(html).not.toContain('Fitted')
  }
})

test('freight previews show only public rules, including scheduled changes', () => {
  const entry = {
    system_id: 'blackthorn', faction_id: 'hive', faction_tag: 'HIVE',
    rules: [
      { type: 'contraband', cargo: ['marker_mines'], fine: 500 },
      { type: 'contraband', fitted: ['mine_launcher_i'], effective_at: '2026-12-22T14:00:00Z' },
    ],
    appraisal_lines: [{ item_id: 'private_manifest' }],
  }
  const html = renderToStaticMarkup(<RouteCustoms entries={[entry]} />)
  for (const term of ['Blackthorn', '[HIVE]', 'Marker Mines', '500 cr', 'Mine Launcher I', '2026-12-22', 'UTC']) {
    expect(html).toContain(term)
  }
  expect(html).not.toContain('private_manifest')
  expect(renderToStaticMarkup(<RouteCustoms />)).toContain('uncharted')
})
