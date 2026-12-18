import type { Poi } from '@/components/play/panels/systemMapBodies'
import type { BattleSummary } from './types'

/** The log supplies the location. Only public map entries can refine its appearance. */
export async function fetchBattlePoi(
  { battle_id, origin_poi, origin_poi_name, origin_poi_type, system_id }: Pick<BattleSummary,
    'battle_id' | 'origin_poi' | 'origin_poi_name' | 'origin_poi_type' | 'system_id'>,
  signal: AbortSignal,
): Promise<Poi | undefined> {
  if (!origin_poi) {
    return origin_poi_type ? { id: battle_id, name: origin_poi_name ?? '', type: origin_poi_type } : undefined
  }
  if (!system_id) return
  const server = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'
  const response = await fetch(`${server}/api/map/system/${encodeURIComponent(system_id)}`, { signal })
  if (!response.ok) return
  const map: { pois?: Poi[]; is_stronghold?: boolean } = await response.json()
  const found = map.pois?.find(p => p.id === origin_poi)
  return found && { ...found, stronghold: map.is_stronghold && found.type === 'station' }
}
