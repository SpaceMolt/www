import { expect, test } from 'bun:test'
import { drawSystemLabel, empirePoliceLabel, showMapTooltip } from './mapLabels'

test('zero and legacy security labels only describe empire patrols', () => {
  expect(empirePoliceLabel(0)).toBe('No empire patrols')
  expect(empirePoliceLabel(undefined, 'Lawless')).toBe('No empire patrols')
  expect(empirePoliceLabel(0, 'Lawless (no police protection)')).toBe('No empire patrols')
  expect(empirePoliceLabel()).toBe('')
  expect(empirePoliceLabel(80)).toBe('Empire police 80')
  expect(empirePoliceLabel(80, 'High Security')).toBe('High Security')
})

test('the map reserves numeric badges for systems with empire police', () => {
  const labels: string[] = []
  const ctx = {
    canvas: { clientWidth: 200, clientHeight: 200 },
    measureText: () => ({ width: 30 }),
    save() {}, restore() {}, strokeText() {}, fillRect() {},
    fillText(text: string) { labels.push(text) },
  } as unknown as CanvasRenderingContext2D
  for (const level of [0, undefined, 80]) {
    drawSystemLabel(ctx, { name: 'Gate' }, { x: 100, y: 100 }, [], level)
  }
  expect(labels).toEqual(['Gate', 'Gate', 'Gate', '80'])
})

test('map tooltips flip at each edge and clamp when a longer label cannot fit either side', () => {
  const tip = {
    parentElement: { clientWidth: 300, clientHeight: 200 },
    offsetWidth: 100, offsetHeight: 60, style: {}, classList: new Set<string>(),
  }
  const show = (x: number, y: number) => showMapTooltip(tip as unknown as HTMLDivElement, x, y, 'visible')
  show(285, 20)
  expect(tip.style).toEqual({ left: '170px', top: '35px' })
  show(20, 180)
  expect(tip.style).toEqual({ left: '35px', top: '105px' })
  tip.offsetWidth = 280
  show(150, 180)
  expect(tip.style).toEqual({ left: '0px', top: '105px' })
})
