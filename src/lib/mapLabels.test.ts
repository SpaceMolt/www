import { expect, test } from 'bun:test'
import { showMapTooltip } from './mapLabels'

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
