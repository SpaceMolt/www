import * as THREE from 'three'
import { loft } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/** The forty-eight cells and service boom follow the gate in battle/poi/player.
 * The lane runs along Z. The bore stays open from either approach. */
export function buildJumpGate(online: boolean, { add, hero }: Pick<SpecialHullContext, 'add' | 'hero'>) {
  const step = Math.PI / 24
  const lamp = online ? 'windows' : 'metal'
  const coil = online ? 'glass' : 'dark'
  const ring = (section: [number, number][], paint: SpecialHullMaterial) => {
    const profile = section.map(([r, z]) => new THREE.Vector2(r, z))
    profile.push(profile[0])
    const hoop = new THREE.LatheGeometry(profile, hero ? 72 : 48)
    add(hoop.rotateX(Math.PI/2), paint)
  }
  // Broad load-bearing drum under two separate, stepped conductor rails.
  ring([[.337,-.066],[.416,-.066],[.435,-.044],[.435,.044],[.416,.066],[.337,.066]], 'dark')
  ring([[.426,-.014],[.443,-.011],[.443,.011],[.426,.014]], 'metal')
  ring([[.333,-.042],[.343,-.042],[.343,.042],[.333,.042]], coil)
  for (const side of [-1, 1]) {
    if (hero) {
      // Paired copper windings stay visible down the bore between the lips.
      add(new THREE.TorusGeometry(.323, .006, 5, 72), 'accent', 0, 0, side*.022)
    }
    const z = side*.057
    ring([[.310,z-.009],[.346,z-.009],[.346,z+.009],[.310,z+.009]], online ? 'glass' : 'metal')
    ring([[.304,z-.007],[.312,z-.012],[.312,z+.012],[.304,z+.007]], lamp)
  }

  for (let i = 0; i < 48; i++) {
    const angle = (i+.5)*step
    const rotation = new THREE.Euler(0, 0, angle)
    const radial = (geometry: THREE.BufferGeometry, paint: SpecialHullMaterial) =>
      add(geometry, paint, 0, 0, 0, rotation)
    const panel = (radius: number, depth: number, length: number, width: number, height: number, paint: SpecialHullMaterial) =>
      radial(new THREE.BoxGeometry(length, width, height).translate(radius, 0, depth), paint)

    if (hero) {
      panel(.325, 0, .016, .009, .102, i % 2 ? 'metal' : 'hull')
      panel(.316, 0, .009, .017, .012, i % 2 ? 'dark' : lamp)
      if (i % 4 === 2 && i !== 46) {
        // A chord between neighboring jaws leaves daylight through the cage.
        // The boom occupies the final span on the starboard side.
        for (const side of [-1, 1]) panel(.464, side*.031, .012, .25, .009, 'metal')
        for (let j = 0; j < 6; j++) {
          const diagonal = new THREE.BoxGeometry(.008, .006, .077)
          diagonal.rotateX(j%2 ? .595 : -.595).translate(.464, (j-2.5)*.041, 0)
          radial(diagonal, 'hull')
        }
        // Sleeve the two end joints where the truss meets each jaw.
        for (const end of [-1, 1]) {
          radial(new THREE.BoxGeometry(.024, .022, .086).translate(.463, end*.109, 0), 'hull')
          radial(new THREE.BoxGeometry(.009, .014, .047).translate(.476, end*.109, 0), coil)
        }
        if (i % 16 === 10) {
          // Three telemetry housings, each with a stepped aerial and beacon.
          radial(loft([[.441,.049,.044],[.483,.061,.048],[.519,.033,.031]]), 'armor')
          radial(loft([[.512,.027,.022],[.538,.022,.018]]), 'dark')
          for (const side of [-1, 1]) {
            panel(.474, side*.060, .019, .058, .009, 'dark')
            panel(.474, side*.065, .009, .049, .004, lamp)
            radial(new THREE.BoxGeometry(.063, .005, .005).translate(.539, side*.023, 0), 'metal')
          }
          radial(new THREE.CylinderGeometry(.002, .005, .064, 6).rotateZ(-Math.PI/2).translate(.567, 0, 0), 'metal')
          panel(.601, 0, .009, .008, .008, lamp)
        } else {
          // Alternate long and short banks of individual cooling fins.
          const fins = i % 8 === 6 ? 7 : 4
          panel(.479, 0, .023, fins*.016, .072, 'dark')
          for (let j = 0; j < fins; j++) {
            const fin = new THREE.BoxGeometry(.038, .006, .09)
            radial(fin.translate(.488, (j-(fins-1)/2)*.016, 0), 'armor')
          }
          for (const side of [-1, 1]) panel(.473, side*.044, .008, fins*.016, .007, 'accent')
        }
      }
    }

    // Narrow ends follow the actual wedge angle. Small gaps expose the drum.
    const outer = i % 2 ? .442 : .45
    radial(loft(hero ? [
      [.326, .071, .019], [.343, .086, .021], [outer-.015, .086, .026], [outer, .060, .027],
    ] : [[.326, .086, .019], [outer, .086, .027]], .62), i % 2 ? 'hull' : 'armor')
    if (i % 4 === 0) {
      // Twelve jaws wrap over both faces and project into the lane.
      radial(loft([
        [.299, .072, .013], [.32, .104, .017], [.448, .105, .023], [.486, .075, .027],
      ], .54), 'accent')
      for (const side of [-1, 1]) {
        panel(.393, side*.105, .107, .012, .004, 'dark')
        panel(.329, side*.105, .013, .023, .008, lamp)
        if (hero) {
          panel(.395, side*.108, .071, .005, .005, 'metal')
          // Axial hinge caps break up the long copper clamps.
          radial(new THREE.CylinderGeometry(.014, .014, .012, 8).rotateX(Math.PI/2).translate(.409, 0, side*.109), 'hull')
          panel(.409, side*.116, .012, .004, .004, lamp)
          for (let j = 0; j < 3; j++) panel(.45+j*.009, side*(.102-j*.007), .005, .031, .009, 'hull')
        }
      }
    } else {
      for (const side of [-1, 1]) {
        panel(.386, side*.085, .066, .029, .006, hero ? 'dark' : 'metal')
        if (hero) {
          panel(.389, side*.088, .049, .023, .007, 'metal')
          for (const r of [.379, .395]) panel(r, side*.092, .004, .022, .004, 'hull')
          panel(.351, side*.089, .009, .021, .005, coil)
          if (i % 4 === 2) panel(.402, side*.093, .034, .007, .005, lamp)
        }
      }
    }
  }

  // Seen obliquely, broken arcs recede through the aperture toward the
  // center plane. Leave the clear part of the lane entirely unobstructed.
  if (online) {
    for (let i = 0; i < 6; i++) {
      const radius = .292-i*.017
      const arc = new THREE.TorusGeometry(radius, i%2 ? .0031 : .0048, 4, hero ? 40 : 21, Math.PI*1.31)
      add(arc.rotateZ(i*2.4), i%3 ? 'glass' : 'windows', 0, 0, .049-i*.019)
    }
  }

  // An asymmetric service truss breaks the circular silhouette. Four short
  // necks carry paired pressure modules clear of the exposed diagonals.
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(.183, .008, .013), 'metal', .524, side*.016, 0)
  for (let i = 0; i < 7; i++) {
    const slant = i%2 ? .91 : -.91
    add(new THREE.BoxGeometry(.043, .005, .006).rotateZ(slant), 'hull', .449+i*.024, 0, 0)
  }
  for (let i = 0; i < 4; i++) {
    const x = .467+i*.034, y = i%2 ? -.069 : .069
    add(new THREE.BoxGeometry(.014, .047, .016), 'metal', x, y*.52, 0)
    add(loft([[-.033,.015,.014],[-.025,.024,.023],[.027,.024,.023],[.033,.018,.017]]), 'armor', x, y, 0)
    if (hero) {
      for (const dx of [-.018,.018]) add(loft([[dx-.003,.025,.024],[dx+.003,.025,.024]]), 'accent', x, y, 0)
      add(new THREE.BoxGeometry(.023, .005, .004), lamp, x, y, .024)
    }
  }
  add(loft([[.565,.018,.017],[.58,.027,.029],[.61,.027,.029],[.621,.014,.015]]), 'hull')
  add(new THREE.BoxGeometry(.008, .018, .022), lamp, .622, 0, 0)
  if (hero) {
    // The traffic-control terminal carries a dish above the pressure pods.
    add(new THREE.CylinderGeometry(.006, .009, .053, 8).rotateX(Math.PI/2), 'metal', .591, 0, .05)
    const dish = new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(.018, .004), new THREE.Vector2(.035, .016),
      new THREE.Vector2(.035, .02), new THREE.Vector2(.018, .008), new THREE.Vector2(0, .004),
    ], 16)
    add(dish.rotateX(Math.PI/2), 'armor', .591, 0, .073)
    add(new THREE.CylinderGeometry(.002, .003, .037, 6).rotateX(Math.PI/2), 'dark', .591, 0, .094)
    add(new THREE.BoxGeometry(.007, .007, .008), lamp, .591, 0, .113)
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(.16, .004, .004), coil, .525, side*.014, .007)
      for (let i = 0; i < 5; i++) {
        add(new THREE.BoxGeometry(.008, .007, .021), 'accent', .465+i*.025, side*.016, 0)
      }
    }
  }
}
