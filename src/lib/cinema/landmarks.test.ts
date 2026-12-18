import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { buildLandmark } from './landmarks'
import { resolveStationAppearance } from './station-appearance'
import { createShip } from './ships'
import type { CinemaShip } from './types'

const gate = { type: 'station', name: 'Gate', id: 'gate', base_id: 'dock', gate_to_system: 'sol', gate_online: true }
const station = { kind: 'station', playerId: 'dock' } as CinemaShip

test('a station appears once, using only public details for the matching base', () => {
  expect(buildLandmark({ poi: gate, arena: false, ships: [station] })).toBeUndefined()
  expect(buildLandmark({ poi: gate, arena: true, ships: [] })).toBeUndefined()
  expect(resolveStationAppearance('dock', gate).gateOnline).toBeTrue()
  expect(resolveStationAppearance('dock', { ...gate, gate_online: false }).gateOnline).toBeFalse()
  expect(resolveStationAppearance('older-base', gate).gateOnline).toBeUndefined()
  const publicStation = { type: 'station', id: 'unnamed', name: 'Port', station_empire: 'nebula' }
  expect(resolveStationAppearance('dock', publicStation).empire).toBe('nebula')
  expect(resolveStationAppearance('dock', { ...publicStation, stronghold: true }).empire).toBe('pirate')
  expect(resolveStationAppearance('dock', { ...publicStation, id: 'sol_central', station_empire: undefined }).empire).toBe('solarian')
})

test('all 17 named relics have distinct volumetric models in a single material batch', () => {
  const ids = ['the_threshold', 'the_spindle', 'the_peel', 'the_weld', 'empty_berth', 'the_funnel',
    'combed_ring', 'terminus_zero', 'processing_nodes', 'founders_wreck', 'old_survey_station', 'blood_arena',
    'the_array', 'the_kerf', 'sorting_ground', 'smelt_line', 'shielded_data_cache']
  const signatures = new Set<string>()
  for (const id of ids) {
    const mesh = buildLandmark({ poi: { id, type: 'relic', name: id }, arena: false, ships: [] })!
    try {
      mesh.geometry.computeBoundingBox()
      const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3())
      const count = mesh.geometry.getAttribute('position').count
      expect(Math.min(...size.toArray())).toBeGreaterThan(.01)
      expect(count / 3).toBeLessThan(25000)
      const paint = mesh.geometry.getAttribute('paint')
      expect(paint.count).toBe(count)
      const mirrored = ['the_threshold', 'the_spindle', 'the_peel', 'empty_berth', 'the_funnel',
        'the_kerf', 'the_weld', 'terminus_zero'].includes(id)
      expect(mesh.material.defines.MIRRORED).toBe(mirrored)
      expect(paint.array.some((value,i) => i%4 === 3 && value === -1)).toBe(mirrored)
      expect(mesh.geometry.getAttribute('normal').array.every(Number.isFinite)).toBeTrue()
      expect(mesh.geometry.groups).toHaveLength(0)
      signatures.add([count, ...size.toArray()].join(','))
    } finally {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  expect(signatures.size).toBe(ids.length)
})

test('both gate states leave the bore open and seat defensive guns on the ring', () => {
  for (const gate_online of [true, false]) {
    const poi = { ...gate, gate_online }
    const mesh = buildLandmark({ poi, arena: false, ships: [] })!
    const group = createShip(resolveStationAppearance('dock', poi), 32)
    try {
      expect(mesh.material.defines.POWERED).toBe(gate_online)
      const positions = mesh.geometry.getAttribute('position')
      for (let i=0; i<positions.count; i++) {
        if (Math.hypot(positions.getX(i), positions.getY(i)) < .19) throw new Error('Blocked gate aperture')
      }
      const mounts = group.userData.weaponRig.mounts
      expect(mounts.length).toBe(10)
      for (const mount of mounts) expect(Math.abs(mount.normal.z)).toBe(1)
    } finally {
      mesh.geometry.dispose()
      mesh.material.dispose()
      group.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return
        child.geometry.dispose()
        child.material.dispose()
        child.customDepthMaterial?.dispose()
        child.customDistanceMaterial?.dispose()
      })
    }
  }
})
