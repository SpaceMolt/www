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
    // Keep individual plates sharp. The cinema adds a reflection probe to
    // the polished batches, leaving ore and thread cores untouched.
    materials[key].color.setHex(key === 'armor' ? 0xdde6ef : 0xf4f8ff)
    materials[key].metalness = 1
    materials[key].roughness = key === 'armor' ? .09 : .055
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
    // Four flush plates with clipped outer corners, a dark seam and
    // a narrow bevel that catches light separately from the mirror face.
    const plate = new THREE.Euler(.75, Math.PI / 4, 0, 'XYZ')
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const outline = new THREE.Shape()
      outline.moveTo(.003,.003)
      outline.lineTo(.35,.003)
      outline.lineTo(.35,.278)
      outline.lineTo(.278,.35)
      outline.lineTo(.003,.35)
      outline.closePath()
      const tile = new THREE.ExtrudeGeometry(outline, {
        depth: .012, steps: 1, bevelEnabled: hero, bevelSize: .0016, bevelThickness: .002, bevelSegments: 1,
      })
      tile.translate(0,0,-.006).rotateX(Math.PI/2)
      if (a < 0) tile.rotateZ(Math.PI)
      if (b > 0) tile.rotateX(Math.PI)
      tile.rotateZ(a*.006).rotateX(-b*.006)
      add(tile, a === b ? 'armor' : 'hull', 0,0,0, plate)
    }
    block(0,0,0,.52,.006,.52,'dark',plate)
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
    // One continuous core. Long mirror lozenges rise to a diagonal ridge,
    // so bands of reflection travel across a face as the Monolith turns.
    const [length, height, width] = [.9, .62, .55]
    block(0, 0, 0, length * .994, height * .994, width * .994, 'dark')
    const skin = (u: number,v: number,depth: number,rotation: THREE.Euler) => {
      const columns = hero ? 6 : 3, rows = hero ? 9 : 4
      const vertices: number[] = []
      const dx = u/columns, dy = v/rows, base = depth*.495
      for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
        const x = i*dx-u/2, y = j*dy-v/2
        const x1 = x+dx*.995, y1 = y+dy*.985
        const z = depth*.5, ridge = z+.002+random()*.003
        const a = [x,y,z], b = [x1,y,ridge], c = [x1,y1,z], d = [x,y1,ridge]
        vertices.push(...a,...b,...d, ...b,...c,...d)
        if (!hero) continue
        for (const [p,q] of [[a,b],[b,c],[c,d],[d,a]]) {
          const lo = [p[0],p[1],base], hi = [q[0],q[1],base]
          vertices.push(...p,...lo,...q, ...q,...lo,...hi)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
      add(facet(g), 'hull', 0,0,0,rotation)
    }
    for (const side of [-1,1]) {
      skin(width,height,length,new THREE.Euler(0,side*Math.PI/2,0))
      skin(length,width,height,new THREE.Euler(side*Math.PI/2,0,0))
      skin(length,height,width,new THREE.Euler(0,side>0?0:Math.PI,0))
    }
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
