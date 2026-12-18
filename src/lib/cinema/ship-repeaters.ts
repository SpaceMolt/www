import * as THREE from 'three'
import type { RepeaterHull } from '../battle/shipGlyphs'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/**
 * Frontier Repeaters, after the content-gen concept art
 * (repeater-ships-2026-12-15). Faceted mirror machines: no engines, windows,
 * markings or fitted guns. +X is the bow and the model is about one unit long.
 * Flat normals keep every facet a separate mirror.
 */
export function buildRepeaterBody(body: RepeaterHull, seed: number, c: SpecialHullContext,
  materials: Record<SpecialHullMaterial, THREE.MeshStandardMaterial>): void {
  const { add, hero } = c
  for (const key of ['hull', 'armor', 'metal'] as const) {
    // Fully mirrored metal goes black in empty space; a little roughness lets
    // the facets catch the key light as they do in the art.
    materials[key].color.setHex(key === 'armor' ? 0xc4ccd6 : 0xe8edf2)
    materials[key].metalness = .9
    materials[key].roughness = key === 'armor' ? .2 : .3
  }
  materials.dark.color.setHex(0x07090d)
  // Slab ore is red-black; Spool cargo is the dark green of the art.
  materials.accent.color.setHex(body === 'spool' ? 0x1e4a24 : 0x3a1410)
  materials.accent.roughness = .9
  materials.accent.metalness = .1
  if (body === 'spool') { materials.accent.emissive.setHex(0x2f8a3a); materials.accent.emissiveIntensity = .25 }

  let rng = seed | 0
  const random = () => { rng = (Math.imul(rng, 1664525) + 1013904223) | 0; return (rng >>> 0) / 4294967296 }
  const facet = (geometry: THREE.BufferGeometry) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    if (flat !== geometry) geometry.dispose()
    flat.computeVertexNormals()
    return flat
  }
  // Faceted body of revolution along +X from [x, radius] pairs. The lathe faces
  // outward only when x ascends, so the profile is sorted that way.
  const spindle = (profile: [number, number][], sides: number, material: SpecialHullMaterial, x = 0, y = 0, z = 0, rotation?: THREE.Euler, squash = 1) => {
    if (profile[0][0] > profile[profile.length - 1][0]) profile = [...profile].reverse()
    const geometry = new THREE.LatheGeometry(profile.map(([px, r]) => new THREE.Vector2(r, px)), sides)
    geometry.rotateZ(-Math.PI / 2)
    geometry.scale(1, squash, 1)
    add(facet(geometry), material, x, y, z, rotation)
  }
  const block = (x: number, y: number, z: number, length: number, height: number, width: number, material: SpecialHullMaterial, rotation?: THREE.Euler) =>
    add(new THREE.BoxGeometry(length, height, width), material, x, y, z, rotation)

  if (body === 'sliver') {
    spindle([[.5, 0], [.32, .1], [-.32, .1], [-.5, 0]], 4, 'hull', 0, 0, 0, undefined, .45)
  } else if (body === 'pane') {
    // Four Sliver-thick facets in one square plate, turned toward the camera.
    const plate = new THREE.Euler(.75, Math.PI / 4, 0, 'XYZ')
    const tile = .34, gap = .012
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const offset = new THREE.Vector3(a * (tile + gap) / 2, 0, b * (tile + gap) / 2).applyEuler(plate)
      block(offset.x, offset.y, offset.z, tile, .025, tile, (a + b) % 4 ? 'hull' : 'armor', plate)
    }
    block(0, 0, 0, tile * 2, .012, tile * 2, 'dark', plate)
  } else if (body === 'spire') {
    // Stacked square bands, each turned against the last, on a leaning column.
    const lean = new THREE.Euler(0, 0, 1.2)
    const bands = 8, band = 1 / bands
    for (let i = 0; i < bands; i++) {
      const along = new THREE.Vector3(-.5 + band * (i + .5), 0, 0).applyEuler(lean)
      const twist = new THREE.Euler(i * Math.PI / 8, 0, 0)
      const geometry = new THREE.CylinderGeometry(.075, .075, band * .985, 4, 1)
      geometry.rotateZ(-Math.PI / 2)
      geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(twist))
      add(facet(geometry), i % 2 ? 'armor' : 'hull', along.x, along.y, along.z, lean)
    }
  } else if (body === 'monolith') {
    // A dark core under a skin of slightly tilted mirror tiles.
    const [length, height, width] = [.9, .62, .55]
    block(0, 0, 0, length * .98, height * .98, width * .98, 'dark')
    const tiles = hero ? 6 : 3
    const skin = (axis: 'x' | 'y' | 'z', side: number) => {
      const [u, v] = axis === 'x' ? [width, height] : axis === 'y' ? [length, width] : [length, height]
      for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
        const a = -u / 2 + u * (i + .5) / tiles, b = -v / 2 + v * (j + .5) / tiles
        const tilt = new THREE.Euler((random() - .5) * .12, (random() - .5) * .12, (random() - .5) * .12)
        const material: SpecialHullMaterial = random() < .3 ? 'armor' : 'hull'
        if (axis === 'x') block(side * length / 2, b, a, .01, v / tiles * .96, u / tiles * .96, material, tilt)
        else if (axis === 'y') block(a, side * height / 2, b, u / tiles * .96, .01, v / tiles * .96, material, tilt)
        else block(a, b, side * width / 2, u / tiles * .96, v / tiles * .96, .01, material, tilt)
      }
    }
    for (const axis of ['x', 'y', 'z'] as const) for (const side of [-1, 1]) skin(axis, side)
  } else if (body === 'slab') {
    // Three plates, spread a hull's depth apart, with ore packed between them.
    for (const y of [-.11, 0, .11]) spindle([[.5, 0], [.46, .1], [-.46, .1], [-.5, 0]], 6, 'hull', 0, y, 0, undefined, .32)
    for (const y of [-.055, .055]) {
      block(0, y, 0, .86, .07, .15, 'accent')
      if (hero) for (let i = 0; i < 18; i++) {
        add(facet(new THREE.DodecahedronGeometry(.018 + random() * .012)), 'accent', -.42 + random() * .84, y + (random() - .5) * .05, (random() - .5) * .16)
      }
    }
  } else {
    // Spool: two faceted drums on one axis, threaded together.
    const drum: [number, number][] = [[.5, 0], [.5, .17], [.38, .21], [.18, .07], [.18, 0]]
    spindle(drum, hero ? 12 : 8, 'hull')
    spindle(drum.map(([x, r]) => [-x, r]), hero ? 12 : 8, 'armor')
    spindle([[.2, 0], [.2, .04], [0, .06], [-.2, .04], [-.2, 0]], 8, 'accent')
    const threads = hero ? 16 : 6
    for (let i = 0; i < threads; i++) {
      const a = i / threads * Math.PI * 2, twist = Math.PI / 3
      const from = new THREE.Vector3(.18, Math.sin(a) * .065, Math.cos(a) * .065)
      const to = new THREE.Vector3(-.18, Math.sin(a + twist) * .065, Math.cos(a + twist) * .065)
      const direction = to.clone().sub(from)
      const thread = new THREE.CylinderGeometry(.0025, .0025, direction.length(), 3)
      thread.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()))
      const middle = from.add(to).multiplyScalar(.5)
      add(thread, 'metal', middle.x, middle.y, middle.z)
    }
  }
}
