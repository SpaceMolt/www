import { describe, expect, test } from 'bun:test'
import { TEMPLATES, fillTemplate, slotsOf } from './droneScripts'

describe('drone script templates', () => {
  const haul = TEMPLATES.mining.find((t) => t.label.includes('haul'))!.script

  test('slotsOf names the places a template needs', () => {
    expect(slotsOf(haul)).toEqual(['BELT', 'STATION'])
    expect(slotsOf(TEMPLATES.mining[0].script)).toEqual([])
  })

  test('fillTemplate puts the picked POI ids in every slot', () => {
    const filled = fillTemplate(haul, { BELT: 'sol_belt', STATION: 'sol_station' })
    expect(filled).toContain('MOVE "sol_belt"')
    expect(filled).toContain('at("sol_station")')
    expect(slotsOf(filled)).toEqual([])
  })

  test('an unpicked slot stays visible', () => {
    expect(slotsOf(fillTemplate(haul, { BELT: 'sol_belt' }))).toEqual(['STATION'])
  })
})
