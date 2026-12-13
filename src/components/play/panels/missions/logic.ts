import type { WaitingPassengerView } from '@spacemolt/lib'

const PACKAGE_PREFIX = 'package:'

export interface PackageOption {
  /** The package:<id> item form; quote/post accept it as package_id. */
  item_id: string
  label: string
  source: 'cargo' | 'storage' | 'faction'
  /** Faction Storage Extension bucket id, for a package in a faction bucket (source_bucket_id). */
  bucket?: string
}

interface ItemRow {
  item_id?: string
  item_name?: string
  name?: string
  quantity?: number
}

/** Sealed packages held in cargo, station storage and faction storage (main store and buckets), as ship-form options. */
export function packageOptions({
  cargo = [],
  storage = [],
  faction = [],
}: { cargo?: ItemRow[]; storage?: ItemRow[]; faction?: Array<{ bucket?: string; items: ItemRow[] }> } = {}): PackageOption[] {
  const pick = (rows: ItemRow[], source: PackageOption['source'], bucket?: string) =>
    rows
      .filter((r) => r.item_id?.startsWith(PACKAGE_PREFIX) && (r.quantity ?? 0) > 0)
      .map((r) => ({
        item_id: r.item_id as string,
        label: r.item_name ?? r.name ?? (r.item_id as string),
        source,
        ...(bucket ? { bucket } : {}),
      }))
  return [...pick(cargo, 'cargo'), ...pick(storage, 'storage'), ...faction.flatMap((f) => pick(f.items, 'faction', f.bucket))]
}

export interface ShipForm {
  packageId: string
  destination: string
  baseReward: string
  speedBonus: string
  visibility: 'public' | 'faction' | 'allies' | 'invited'
  invitedId: string
  /** '' delivers back to the shipper. */
  recipientType?: '' | 'player' | 'faction' | 'station'
  recipientId?: string
  /** Blank means no limit. */
  maxRecentDefaults?: string
}

const isWholeNumber = (s: string) => /^\d+$/.test(s.trim())

/** First problem that would make quote/post fail, or null when the form is sendable. */
export function shipFormError({ packageId, destination, baseReward, speedBonus, visibility, invitedId, recipientType, recipientId, maxRecentDefaults }: ShipForm): string | null {
  if (!packageId) return 'Pick a sealed package to ship.'
  if (!destination.trim()) return 'Enter a destination station.'
  if (!isWholeNumber(baseReward) || Number(baseReward) <= 0) return 'Reward must be a whole number above 0.'
  if (speedBonus.trim() && !isWholeNumber(speedBonus)) return 'Speed bonus must be a whole number.'
  if (visibility === 'invited' && !invitedId.trim()) return 'Invited listings need a carrier id.'
  if ((recipientType === 'player' || recipientType === 'faction') && !recipientId?.trim()) return 'Enter the recipient id, or deliver back to yourself.'
  if (maxRecentDefaults?.trim() && !isWholeNumber(maxRecentDefaults)) return 'Max recent defaults must be a whole number.'
  return null
}

export interface DestinationGroup {
  destination: string
  destination_name: string
  destination_system?: string
  destination_access_denied: boolean
  passengers: WaitingPassengerView[]
  estimated_fare: number
}

/** Waiting passengers grouped by destination, richest group first (load_passenger loads one destination). */
export function groupByDestination(waiting: WaitingPassengerView[]) {
  const byDestination = waiting.reduce((acc, p) => {
    const g = acc.get(p.destination) ?? {
      destination: p.destination,
      destination_name: p.destination_name,
      destination_system: p.destination_system,
      destination_access_denied: 'destination_access_denied' in p && p.destination_access_denied === true,
      passengers: [],
      estimated_fare: 0,
    }
    return acc.set(p.destination, {
      ...g,
      passengers: [...g.passengers, p],
      estimated_fare: g.estimated_fare + (p.estimated_fare ?? 0),
    })
  }, new Map<string, DestinationGroup>())
  const groups = [...byDestination.values()].sort((a, b) => b.estimated_fare - a.estimated_fare)
  return { groups, unrestricted: groups.filter((g) => !g.destination_access_denied) }
}

/** Shipping deliver/return need the carrier docked at the right station with the sealed box in the active ship. */
export function settleBlock({
  station,
  stationName = station,
  dockedAt,
  hasPackage,
}: {
  station: string
  stationName?: string
  dockedAt?: string | null
  hasPackage: boolean
}): string | null {
  if (dockedAt !== station) return `Dock at ${stationName} first.`
  if (!hasPackage) return 'Withdraw the sealed package into your cargo first.'
  return null
}

/** Missions whose title or description contains `text` (any case), limited to one `type` when set. */
export function filterMissions<M extends { title: string; description: string; type: string }>(
  missions: M[],
  { text = '', type = '' }: { text?: string; type?: string } = {},
): M[] {
  const q = text.trim().toLowerCase()
  return missions.filter((m) =>
    (!type || m.type === type) && (!q || m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)))
}
