'use client'

import type { GetBaseResponse } from '@spacemolt/lib'
import { ItemChips, Notes, Stat, StatList, type Chip } from '../../shared'
import { formatItemId, groupBy } from '@/data/catalog'
import { useCatalog } from '@/lib/spacemolt'
import { formatNumber, titleCase } from '@/lib/format'

type Material = { item_id: string; name?: string; quantity_in_storage: number; quantity_required: number; quantity_missing?: number }

export const materialChips = <M extends Material>(items: M[] | undefined, tip?: (m: M) => string): Chip[] | undefined =>
  items?.map((m) => ({
    id: m.item_id,
    name: m.name ?? formatItemId(m.item_id),
    value: `${formatNumber(m.quantity_in_storage)}/${formatNumber(m.quantity_required)}`,
    bad: Boolean(m.quantity_missing),
    tip: tip?.(m),
  }))

/** Shortages and blockers at the empire-backed mint. get_base sends this only for a station with a mint that is held back. */
export function StationMint({ mint }: { mint: NonNullable<GetBaseResponse['sovereign_mint']> }) {
  return (
    <>
      <ItemChips
        title={`${mint.output_name ?? formatItemId(mint.output_item_id)} inputs (${titleCase(mint.status).toLowerCase()})`}
        items={materialChips(mint.shortages, (s) => (s.buy_order_available ? 'The station has a buy order for this input.' : 'The station has no buy order for this input.'))}
      />
      <ItemChips
        title="Inputs priced above the station's bid"
        items={mint.price_limits?.map((p) => ({
          id: p.item_id,
          name: p.name,
          value: `bid ${formatNumber(p.station_buy_price)} / ask ${formatNumber(p.lowest_sell_price)} cr`,
        }))}
      />
      <Notes warn notes={[mint.remediation, ...(mint.internal_blockers ?? []).map((x) => x.remediation)]} />
    </>
  )
}

/** Materials for the next pirate hull. get_base sends this only at a pirate stronghold that needs one. */
export function StationPirateRecovery({ pirate }: { pirate: NonNullable<GetBaseResponse['pirate_recovery']> }) {
  return (
    <ItemChips
      title={`${pirate.ship_name} (${titleCase(pirate.status).toLowerCase()})`}
      items={materialChips(pirate.materials, (p) => `${formatNumber(p.quantity_incoming)} incoming. Station bids ${formatNumber(p.bid_price)} cr for ${formatNumber(p.bid_quantity)}.`)}
    />
  )
}

// The installed SDK predates degraded_services.
type Terms = GetBaseResponse & { degraded_services?: Record<string, string> }

/** Prices, access rules, services short of upkeep, contraband and visitor appeal for the docked base. */
export function StationTerms({ data }: { data: Terms }) {
  const { base, services } = data
  return (
    <>
      <StatList>
        {data.fuel_price_all_in != null && (
          <Stat
            label="Fuel"
            tip={data.fuel_tax_per_unit ? `${formatNumber(data.fuel_price ?? 0)} cr plus ${formatNumber(data.fuel_tax_per_unit)} cr empire tax` : undefined}
          >
            {formatNumber(data.fuel_price_all_in)} cr/unit
          </Stat>
        )}
        {base.repair_price_per_hull != null && <Stat label="Repair">{formatNumber(base.repair_price_per_hull)} cr/hull</Stat>}
        {base.market_fee_bps != null && <Stat label="Market fee">{base.market_fee_bps / 100}%</Stat>}
        <Stat label="Docking">{base.public_access ? 'Public' : 'Restricted'}</Stat>
        {base.pirate_rep_required ? <Stat label="Pirate rep needed">{formatNumber(base.pirate_rep_required)}</Stat> : null}
        {base.faction_id && <Stat label="Outsider facilities">{base.allow_outsider_facilities ? 'Allowed' : 'Not allowed'}</Stat>}
        <Stat label="Contraband rules">{titleCase(base.contraband_mode)}</Stat>
        {data.dining_points != null && <Stat label="Dining appeal">{formatNumber(data.dining_points)}</Stat>}
        {data.leisure_points != null && <Stat label="Leisure appeal">{formatNumber(data.leisure_points)}</Stat>}
        {data.tourism_revenue != null && <Stat label="Tourism revenue">{formatNumber(data.tourism_revenue)} cr</Stat>}
      </StatList>
      <ItemChips
        title="Services"
        items={services.map((s) => ({ id: s, name: titleCase(s), value: base.service_access?.[s] ? titleCase(base.service_access[s]) : '' }))}
      />
      <Notes
        warn
        notes={Object.entries(data.degraded_services ?? {}).map(([s, text]) => `${titleCase(s)}${services.includes(s) ? '' : ' (offline)'}: short of upkeep. ${text}`)}
      />
      <ItemChips title="Contraband here" items={base.contraband_items?.map((id) => ({ id, name: formatItemId(id), value: '' }))} />
    </>
  )
}

/** Installed facility definitions, grouped by category, duplicates counted. */
export function StationFacilities({ ids }: { ids: string[] }) {
  const { data: catalog } = useCatalog()
  if (!catalog) return null
  const def = (id: string) => catalog.facility(id)
  const counts = ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<string, number>())
  const groups = Object.entries(groupBy([...counts], ([id]) => def(id)?.category ?? 'other'))
    .sort(([a], [b]) => a.localeCompare(b))
  return (
    <>
      {groups.map(([category, entries]) => (
        <ItemChips
          key={category}
          title={`${titleCase(category)} (${entries.reduce((sum, [, n]) => sum + n, 0)})`}
          items={entries
            .map(([id, n]) => ({ id, name: def(id)?.name ?? formatItemId(id), value: n > 1 ? `×${n}` : '', tip: def(id)?.description }))
            .sort((a, b) => a.name.localeCompare(b.name))}
        />
      ))}
    </>
  )
}
