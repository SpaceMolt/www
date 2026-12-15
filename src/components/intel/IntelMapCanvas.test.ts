import { describe, it, expect } from 'bun:test'
import {
  EMPIRE_NAMES,
  battleHeatCounts,
  buildTrailFocus,
  getStationRingStyle,
  isConnectionTrailFocused,
  isWormholeActive,
  minefieldRings,
  shouldDimSystemForTrailFocus,
  shouldShowSystemLabel,
  systemVisibility,
} from './IntelMapCanvas'
import { CANONICAL_EMPIRE_FULL_NAMES, expectExactEmpireKeys } from '@/test/canonicalEmpires'
import type { KnownWormhole, PublicStation, TrailSegment, TransitMarker } from '@/lib/intelTypes'

describe('IntelMapCanvas EMPIRE_NAMES', () => {
  it('has exactly the 5 canonical empire ids as keys (no stray, typo\'d, or missing keys)', () => {
    expectExactEmpireKeys(Object.keys(EMPIRE_NAMES))
  })

  it('matches the canonical full empire names from en.json for every empire', () => {
    for (const [id, canonicalName] of Object.entries(CANONICAL_EMPIRE_FULL_NAMES)) {
      expect(EMPIRE_NAMES[id]).toBe(canonicalName)
    }
  })
})

describe('Recon territory visibility', () => {
  const explored = new Set(['known'])
  const intel = new Set(['frontier'])
  const layers = { fog: true, intel: true }

  it('hides uncharted claims on the map, tooltip and system panel', () => {
    expect(systemVisibility('unknown', layers, explored, intel)).toBe('unknown')
    expect(systemVisibility('known', layers, explored, intel)).toBe('explored')
    expect(systemVisibility('frontier', layers, explored, intel)).toBe('intel')
    expect(systemVisibility('frontier', { ...layers, intel: false }, explored, intel)).toBe('unknown')
    expect(systemVisibility('unknown', { ...layers, fog: false }, explored, intel)).toBe('explored')
  })
})

describe('IntelMapCanvas label policy', () => {
  it('hides every canvas label when the names layer is disabled', () => {
    expect(shouldShowSystemLabel(false, false, true, 4, 1)).toBe(false)
  })

  it('leaves the hover tooltip as the only name shown while hovering', () => {
    expect(shouldShowSystemLabel(true, true, false, 0, 1)).toBe(false)
    expect(shouldShowSystemLabel(true, true, true, 4, 1)).toBe(false)
  })

  it('keeps selected, occupied, and close-zoom labels when names are enabled', () => {
    expect(shouldShowSystemLabel(true, false, true, 0, 0.01)).toBe(true)
    expect(shouldShowSystemLabel(true, false, false, 1, 0.05)).toBe(true)
    expect(shouldShowSystemLabel(true, false, false, 0, 0.16)).toBe(true)
    expect(shouldShowSystemLabel(true, false, false, 0, 0.1)).toBe(false)
  })
})

describe('IntelMapCanvas trail focus', () => {
  const trails: TrailSegment[] = [
    { agentId: 'agent-1', color: '#00d4ff', from: 'a', to: 'b', age: 0 },
    { agentId: 'agent-1', color: '#00d4ff', from: 'b', to: 'a', age: 0.5 },
  ]
  const transits: TransitMarker[] = [
    { agentId: 'agent-2', color: '#00d4ff', from: 'b', to: 'c', startTick: 10, arrivalTick: 20 },
  ]

  it('focuses trail and active-transit endpoints with undirected connections', () => {
    const focus = buildTrailFocus(trails, transits)
    expect([...focus.systems].sort()).toEqual(['a', 'b', 'c'])
    expect(isConnectionTrailFocused(focus.connections, 'a', 'b')).toBe(true)
    expect(isConnectionTrailFocused(focus.connections, 'b', 'a')).toBe(true)
    expect(isConnectionTrailFocused(focus.connections, 'b', 'c')).toBe(true)
    expect(isConnectionTrailFocused(focus.connections, 'a', 'c')).toBe(false)
  })

  it('focuses a void drift on its launch system only, since it has no destination', () => {
    const focus = buildTrailFocus([], [
      { agentId: 'agent-3', color: '#00d4ff', from: 'a', to: '', startTick: 10, arrivalTick: 0 },
    ])
    expect([...focus.systems]).toEqual(['a'])
    expect(focus.connections.size).toBe(0)
  })

  it('dims off-trail systems while keeping hover and selection inspectable', () => {
    const focus = buildTrailFocus(trails, transits)
    expect(shouldDimSystemForTrailFocus(true, focus.systems, 'outside', false, false)).toBe(true)
    expect(shouldDimSystemForTrailFocus(true, focus.systems, 'outside', true, false)).toBe(false)
    expect(shouldDimSystemForTrailFocus(true, focus.systems, 'outside', false, true)).toBe(false)
    expect(shouldDimSystemForTrailFocus(true, focus.systems, 'a', false, false)).toBe(false)
    expect(shouldDimSystemForTrailFocus(false, focus.systems, 'outside', false, false)).toBe(false)
  })

  it('deliberately leaves the whole topology low-profile when no trail is in the window', () => {
    const focus = buildTrailFocus([], [])
    expect(shouldDimSystemForTrailFocus(true, focus.systems, 'a', false, false)).toBe(true)
    expect(isConnectionTrailFocused(focus.connections, 'a', 'b')).toBe(false)
  })
})

describe('IntelMapCanvas minefields', () => {
  it('keeps both rings outside the outline of a hovered home system', () => {
    const [own, hostile] = minefieldRings([
      { kind: 'own', count: 4 },
      { kind: 'hostile', count: 7 },
    ], true)
    const homeOutline = 6 * 1.6 * 1.5 + 4
    expect(own.radius * 6).toBeGreaterThan(homeOutline + 2)
    expect(hostile.radius * 6).toBeGreaterThan(own.radius * 6 + 2)
  })

  it('shares the inner ring between named factions and reserves the outer ring for hostiles', () => {
    const amber = { faction_id: 'a', tag: 'AMBR', name: 'Amber Fleet', color: '#ffaa00', intel_level: 1, system_count: 1 }
    const blue = { ...amber, faction_id: 'b', tag: 'BLUE', name: 'Blue Fleet', color: '#0099ff' }
    const [a, b, hostile] = minefieldRings([
      { kind: 'own', count: 484, faction: amber },
      { kind: 'own', count: 1, faction: blue },
      { kind: 'hostile', count: 7 },
    ])
    expect(a).toMatchObject({ label: 'Amber Fleet', color: '#ffaa00', count: 484 })
    expect(b).toMatchObject({ label: 'Blue Fleet', color: '#0099ff', count: 1 })
    expect(b.radius).toBe(a.radius)
    expect(b.start).toBe(a.end)
    expect(b.end - a.start).toBeCloseTo(2 * Math.PI)
    expect(hostile).toMatchObject({ label: 'Hostile', color: '#ff4d5e', count: 7 })
    expect(hostile.radius).toBeGreaterThan(a.radius)
  })
})

describe('IntelMapCanvas station circles', () => {
  it('preserves the system node color and distinguishes faction ownership with a dashed ring', () => {
    const factionStation = { faction_id: 'faction-1', faction_color: '#ff3355' } as PublicStation
    const npcStation = {} as PublicStation
    expect(getStationRingStyle([factionStation], '#66ccff')).toEqual({
      color: '#ff3355',
      dashed: true,
    })
    expect(getStationRingStyle([npcStation], '#66ccff')).toEqual({
      color: '#66ccff',
      dashed: false,
    })
  })

  it('keeps a neutral dashed ring for different owners regardless of registry order', () => {
    const a = { faction_id: 'a', faction_color: '#ff3355' } as PublicStation
    const b = { faction_id: 'b', faction_color: '#00ffff' } as PublicStation
    for (const list of [[a, b], [b, a]]) {
      expect(getStationRingStyle(list, '#66ccff')).toEqual({ color: '#66ccff', dashed: true })
    }
    expect(getStationRingStyle([a, a], '#66ccff')).toEqual({ color: '#ff3355', dashed: true })
  })

  it('derives a stable green-to-teal fallback from an uncolored faction id', () => {
    const uncoloredFaction = { faction_id: 'faction-without-color' } as PublicStation
    const anotherFaction = { faction_id: 'another-faction' } as PublicStation
    const first = getStationRingStyle([uncoloredFaction], '#5a6a7a')
    const repeated = getStationRingStyle([uncoloredFaction], '#5a6a7a')
    const another = getStationRingStyle([anotherFaction], '#5a6a7a')

    expect(first).toEqual(repeated)
    expect(first.dashed).toBe(true)
    expect(first.color).not.toBe(another.color)

    // Canonical empire hues: Solarian yellow, Voidborn purple, Crimson red,
    // Nebula cyan, and Outer Rim teal. Generated faction hues stay visibly
    // separated from every one, including the nearest two bounding this band.
    const empireHues = [51, 283, 355, 190, 172]
    const generatedHues = Array.from({ length: 256 }, (_, index) => {
      const color = getStationRingStyle(
        [{ faction_id: `faction-${index}` } as PublicStation],
        '#5a6a7a',
      ).color
      return Number(color.match(/^hsl\((\d+)/)?.[1])
    })
    const minimumEmpireDistance = Math.min(
      ...generatedHues.flatMap((hue) =>
        empireHues.map((empireHue) => {
          const directDistance = Math.abs(hue - empireHue)
          return Math.min(directDistance, 360 - directDistance)
        }),
      ),
    )
    expect(Math.min(...generatedHues)).toBeGreaterThanOrEqual(90)
    expect(Math.max(...generatedHues)).toBeLessThanOrEqual(135)
    expect(minimumEmpireDistance).toBeGreaterThanOrEqual(35)
  })
})

describe('IntelMapCanvas isWormholeActive', () => {
  const base: KnownWormhole = {
    id: 'wh1',
    entry_system: 'a',
    entry_poi: 'a-poi',
    exit_system: 'b',
    exit_poi: 'b-poi',
  }
  const now = Date.parse('2026-10-24T12:00:00Z')

  it('keeps wormholes with no expiry or a future expiry', () => {
    expect(isWormholeActive(base, now)).toBe(true)
    expect(isWormholeActive({ ...base, expires_at: '2026-10-24T12:00:01Z' }, now)).toBe(true)
  })

  it('drops wormholes that expired after the snapshot was fetched', () => {
    expect(isWormholeActive({ ...base, expires_at: '2026-10-24T12:00:00Z' }, now)).toBe(false)
    expect(isWormholeActive({ ...base, expires_at: '2026-10-24T11:00:00Z' }, now)).toBe(false)
  })
})

describe('battleHeatCounts', () => {
  it('splits pirate fights from every other kind', () => {
    expect(battleHeatCounts({ system_id: 'sol', pvp: 2, pirate: 3, police: 1, leviathan: 1 })).toEqual({
      pirate: 3,
      other: 4,
    })
    expect(battleHeatCounts({ system_id: 'sol' })).toEqual({ pirate: 0, other: 0 })
  })
})
