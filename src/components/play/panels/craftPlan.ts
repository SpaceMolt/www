import { availableQuantity, canCraftRecipe, type ItemQty } from '@/lib/crafting'
import type { Facility, Recipe } from '../types'

// The server converts an output quantity to whole runs with the first output's yield.
const perRun = (recipe: Recipe) => Math.max(1, recipe.outputs?.[0]?.quantity ?? 1)

export const runsFor = (recipe: Recipe, quantity: number) => Math.max(1, Math.ceil(quantity / perRun(recipe)))

type InputStores = { personal: ItemQty[]; faction: ItemQty[]; source?: string; deliverTo?: string; canUseFaction?: boolean }

/**
 * The store the server takes this craft's inputs from (gameserver crafting.go):
 * `source`, else `deliverTo`. With both on auto it uses personal storage, or
 * faction storage when only that covers the job and the pilot has manage_treasury.
 */
export function inputStoreFor(recipe: Recipe, { personal, faction, source = '', deliverTo = '', canUseFaction = false }: InputStores): 'storage' | 'faction' {
  const store = source || deliverTo
  if (store) return store === 'faction' ? 'faction' : 'storage'
  const fallback = canUseFaction && !canCraftRecipe(recipe, personal).craftable && canCraftRecipe(recipe, faction).craftable
  return fallback ? 'faction' : 'storage'
}

/** Most output items `items` can pay for, in whole runs. */
export function maxCraftable(recipe: Recipe, items: ItemQty[]): number {
  const inputs = recipe.inputs ?? []
  if (inputs.length === 0) return 0
  const runs = Math.min(...inputs.map((i) => Math.floor(availableQuantity(i.item_id, items) / i.quantity)))
  return runs * perRun(recipe)
}

/** Inputs that storage lacks for `runs`, capped at what cargo holds — the deposit that fills the gap. */
export function missingFromCargo(recipe: Recipe, runs: number, storage: ItemQty[], cargo: ItemQty[]): ItemQty[] {
  return (recipe.inputs ?? [])
    .map((i) => ({
      item_id: i.item_id,
      quantity: Math.min(
        availableQuantity(i.item_id, cargo),
        i.quantity * runs - availableQuantity(i.item_id, storage),
      ),
    }))
    .filter((i) => i.quantity > 0)
}

export type Ask = { price_each: number; quantity: number; my_quantity?: number }
export type BuyLine = ItemQty & { cost: number; short: number }

/**
 * Inputs that `held` (storage + cargo) lacks for `runs`, priced by walking the
 * cheapest asks first. Own orders are skipped: the server never self-matches.
 * `short` is what the local book cannot fill. Cost leaves out sales tax.
 */
export const buyPlan = (recipe: Recipe, runs: number, held: ItemQty[], asksFor: (itemId: string) => Ask[]): BuyLine[] =>
  (recipe.inputs ?? [])
    .map((i) => ({ item_id: i.item_id, quantity: i.quantity * runs - availableQuantity(i.item_id, held) }))
    .filter((i) => i.quantity > 0)
    .map((i) => [...asksFor(i.item_id)]
      .sort((a, b) => a.price_each - b.price_each)
      .reduce((line, a) => {
        const take = Math.min(line.short, a.quantity - (a.my_quantity ?? 0))
        return take > 0 ? { ...line, cost: line.cost + take * a.price_each, short: line.short - take } : line
      }, { ...i, cost: 0, short: i.quantity }))

/** Sum two inventories by item id. */
export const combineItems = (a: ItemQty[], b: ItemQty[]): ItemQty[] =>
  Object.entries(
    [...a, ...b].reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.item_id]: (acc[i.item_id] ?? 0) + i.quantity }), {}),
  ).map(([item_id, quantity]) => ({ item_id, quantity }))

/** Venue choice for hand-crafting. No choice at all lets the server pick a venue. */
export const WORKSHOP = 'workshop'

/** Craft arguments for a venue choice; spread after the shared preset, which a workshop choice overrides. */
export const venueArgs = (choice: string | undefined): { facility_id?: string; preset?: 'workshop' } =>
  choice === WORKSHOP ? { preset: 'workshop' } : choice ? { facility_id: choice } : {}

/**
 * Venue button text. A facility-only recipe never runs in the workshop, and the server's
 * auto-route may rent a facility for it, so it shows the lowest rental fee.
 */
export function venueLabel(choice: string | undefined, facilityOnly: boolean, facilities: Facility[], rentals: Facility[]): string {
  if (choice === WORKSHOP && !facilityOnly) return 'Station Workshop'
  const chosen = [...facilities, ...rentals].find((f) => f.facility_id === choice)
  if (chosen) {
    const fee = rentals.includes(chosen) ? chosen.production?.rental_fee_per_run : 0
    return `${chosen.custom_name || chosen.name}${fee ? ` · ${fee.toLocaleString()} cr/run` : ''}`
  }
  if (!facilityOnly || rentals.length === 0) return 'Auto venue'
  const fee = Math.min(...rentals.map((f) => f.production?.rental_fee_per_run ?? 0))
  return `Auto venue · rental from ${fee.toLocaleString()} cr/run`
}
