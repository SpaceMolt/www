// Battle backdrops use a single 960 x 540 drawing behind the replay's starfield.
import type { Poi } from '@/components/play/panels/systemMapBodies'
import { central } from './poi/central'
import { core } from './poi/core'
import { debris } from './poi/debris'
import { frontier } from './poi/frontier'
import { home } from './poi/home'
import { markets } from './poi/markets'
import { artifacts, mist } from './poi/mist'
import { surface, type Ctx } from './poi/paint'
import { faction, gate, mobile, outpost } from './poi/player'
import { rim } from './poi/rim'
import { star, wormhole } from './poi/stellar'
import { world } from './poi/worlds'

type Scene = (ctx: Ctx, poi: Poi) => void

const structures: Record<string, Scene> = {
  sol_central: central,
  the_core: core,
  ...home,
  ...markets,
  ...rim,
  ...frontier,
  ...artifacts,
}

const field: Scene = (ctx, p) => debris(ctx, p.id, p.type, p.class ?? p.type)
const cloud: Scene = (ctx, p) => mist(ctx, p.id, p.type, p.class ?? p.type, p.description ?? '')
const passage: Scene = (ctx, p) => wormhole(ctx, p.id, p.type)
const bodies: Record<string, Scene> = {
  planet: (ctx, p) => world(ctx, p.id, p.class ?? 'terran'),
  moon: (ctx, p) => world(ctx, p.id, 'moon'),
  sun: (ctx, p) => star(ctx, p.id, p.class ?? 'G2V'),
  asteroid_belt: field,
  asteroid: field,
  ice_field: field,
  nebula: cloud,
  gas_cloud: cloud,
  relic: (ctx, p) => {
    if (p.class === 'megastructure') return frontier.the_threshold(ctx)
    if (p.class === 'alien_artifact') return artifacts.the_array(ctx)
    field(ctx, p)
  },
  wormhole_entrance: passage,
  wormhole_exit: passage,
  wormhole_collapsed: passage,
}

// Reuse each empire's architecture for stations without a dedicated drawing.
const scenes: Record<string, Scene> = {
  ...structures,
  ...bodies,
  stronghold: rim.korr_fortress,
  frontier: rim.mobile_capital,
  solarian: home.nova_terra_central,
  voidborn: home.synchrony_hub,
  crimson: markets.the_rampart_checkpoint,
  nebula_station: markets.cargo_lanes_freight_depot,
  outerrim: rim.deep_range_outpost,
  mobile,
  outpost,
  gate_online: (ctx) => gate(ctx, true),
  gate_offline: (ctx) => gate(ctx, false),
  faction: (ctx, p) => {
    const color = p.station_faction_color ?? ''
    faction(ctx, p.station_faction_tag ?? '', /^#[0-9a-f]{6}$/i.test(color) ? color : '#2dd4bf')
  },
}

export function backdropScene(p: Poi): string | undefined {
  if (Object.hasOwn(structures, p.id)) return p.id
  if (p.type !== 'station') return Object.hasOwn(bodies, p.type) ? p.type : undefined
  if (p.stronghold) return 'stronghold'
  if (p.base_id === 'frontier_station') return 'frontier'
  if (p.gate_to_system) return p.gate_online ? 'gate_online' : 'gate_offline'
  if (p.base_type === 'mobile_base') return 'mobile'
  if (p.base_type === 'outpost') return 'outpost'
  if (p.station_faction_id) return 'faction'
  if (p.station_empire === 'nebula') return 'nebula_station'
  if (['solarian', 'voidborn', 'crimson', 'outerrim'].includes(p.station_empire ?? '')) return p.station_empire
  return 'outpost'
}

// Capital systems and Solarian colonies share the original landmark opacity.
const landmarks = new Set([
  'sol_central',
  'main_belt',
  'kuiper_ice_fields',
  'jovian_extraction_zone',
  'sirius_observatory_station',
  'nova_terra_central',
  'alpha_centauri_colonial_station',
  'procyon_colonial_station',
  'nexus_star',
  'the_core',
  'material_harvesters',
  'stellar_siphon',
  'null_matter_anomaly',
  'cryogenic_reserve',
  'krynns_fury',
  'war_citadel',
  'war_materials',
  'furnace_vents',
  'shattered_comet_graves',
  'grand_exchange',
  'commerce_fields',
  'trade_winds',
  'frostmarket_flats',
  'frontier_star',
  'mobile_capital',
  'veil_nebula',
  'drifters_haze',
  'icecap_drift',
  'pioneer_fields',
])
const opacity: Record<string, number> = {
  sun: 0.5,
  gas_cloud: 0.5,
  nebula: 0.5,
  station: 0.5,
  asteroid_belt: 0.6,
  ice_field: 0.6,
  wormhole_exit: 0.36,
}

// Broad, luminous disks can fill the whole battle area on a phone. Leave
// dimmer stars, black holes (BH) and the darker rocky worlds at full strength.
export function backdropOpacity(p: Poi): number {
  if (p.type === 'sun') {
    const cls = p.class ?? 'G2V'
    if (/^[OBAF]\d/.test(cls)) return 0.34
    if (cls.startsWith('G') || cls === 'WR' || p.id === 'alzirr_a') return 0.4
  }
  if (p.type === 'planet' && (p.class === 'jovian' || p.class === 'hothouse')) return 0.44
  return landmarks.has(p.id) ? 0.55 : (opacity[p.type] ?? 0.55)
}

let last: { key: string; layer: HTMLCanvasElement } | undefined

export function drawPoiScene(ctx: Ctx, p: Poi, width: number, height: number) {
  const scene = backdropScene(p)
  if (!scene || width < 1 || height < 1) return

  // Keep the subject near x=700 in frame on narrow screens. On wide screens,
  // blend the left edge into the starfield instead of cropping the top and bottom.
  const w = (height * 960) / 540
  const wide = width > w
  const x = Math.max(width - w, width / 2 - (w * 700) / 960)
  const key = JSON.stringify([scene, p.id, p.type, p.class, p.description, p.station_faction_tag, p.station_faction_color, wide])
  if (last?.key !== key) {
    const layer = surface(960, 540)
    layer.save()
    scenes[scene](layer, p)
    layer.restore()
    if (wide) {
      const fade = layer.createLinearGradient(0, 0, 160, 0)
      fade.addColorStop(0, 'black')
      fade.addColorStop(1, 'transparent')
      layer.globalCompositeOperation = 'destination-out'
      layer.fillStyle = fade
      layer.fillRect(0, 0, 160, 540)
    }
    last = { key, layer: layer.canvas }
  }
  ctx.save()
  ctx.globalAlpha = backdropOpacity(p)
  ctx.drawImage(last.layer, x, 0, w, height)
  ctx.restore()
}
