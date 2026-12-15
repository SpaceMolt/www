import { expect, mock, spyOn, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import * as bindings from '@/lib/spacemolt'
import * as play from '../../PlayProvider'
import { FoundingSection } from './FoundingSection'

test('outpost eligibility and fees are independent of fixed station construction rights', () => {
  try {
    spyOn(bindings, 'useCommandMutation').mockReturnValue(mock())
    spyOn(bindings, 'useAccountStore').mockReturnValue({ account: {} })
    spyOn(bindings, 'useLocationState').mockReturnValue({ poi_id: 'rift' })
    spyOn(bindings, 'useCargo').mockReturnValue([{ item_id: 'station_core', quantity: 1 }, { item_id: 'outpost_kit', quantity: 1 }])
    spyOn(play, 'usePlay').mockReturnValue({ uiStore: { dispatch: () => {} } })
    const cost = {
      eligible_here: false, outpost_site_eligible: true, reason: 'Permit required',
      max_per_faction: 5, founding_fee: 5000000, outpost_founding_fee: 75000,
    }
    spyOn(bindings, 'useCommandQuery').mockReturnValue({
      data: cost, loading: false, error: null, errorCode: null, refetch: () => {},
    })
    const render = () => renderToStaticMarkup(<FoundingSection />)
    const mixed = render()
    expect(mixed).toContain('Permit required')
    expect(mixed).toContain('Outpost site')
    expect(mixed).toContain('Available')
    expect(mixed).toContain(cost.outpost_founding_fee.toLocaleString() + ' cr')
    cost.outpost_site_eligible = false
    expect(render()).toContain('Unavailable')
    cost.eligible_here = true
    expect(render()).toContain('Eligible here')
  } finally {
    mock.restore()
  }
})
