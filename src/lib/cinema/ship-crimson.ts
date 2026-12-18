import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { armorPlateGeometry, loft } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/** Crimson ships carry their mass aft. The forward ram, cargo truss or split
 * prow is structural. All weapons still come from the recorded fit. */
export function buildCrimsonHull({ family }: ShipAppearance, c: SpecialHullContext): void {
  const { add, engine, hero, rod, w, h } = c
  const light = family === 'fighter' || family === 'drone'
  const carrier = family === 'carrier'
  const cargo = family === 'industrial' || family === 'support'
  const box = (x: number, y: number, z: number, length: number, width: number, height: number, material: SpecialHullMaterial) =>
    add(new THREE.BoxGeometry(length, height, width), material, x, y, z)

  // The Pennon has a long, low forebody, tucked intakes and a raised canopy.
  if (family === 'scout') {
    add(loft([[-.47, w*.69, h*.62], [-.30, w, h*.84], [-.12, w*.85, h*.75],
      [.01, w*.47, h*.68], [.34, w*.32, h*.43, -h*.12], [.50, w*.12, h*.13, -h*.24]]), 'armor')
    add(loft([[-.44, w*.35, h*.30, h*.70], [-.26, w*.32, h*.36, h*.86],
      [-.06, w*.22, h*.13, h*.80], [.32, w*.075, h*.09, h*.30]]), 'hull')
    add(loft([[-.22, w*.28, h*.18, h*1.01], [-.12, w*.25, h*.17, h*.95],
      [-.04, w*.17, h*.08, h*.81]]), 'dark')
    add(loft([[-.12, w*.22, h*.085, h*1.04], [-.075, w*.16, h*.043, h*.97]]), 'glass')
    add(loft([[-.32, w*.31, h*.08, h*1.17], [-.16, w*.25, h*.05, h*1.15]]), 'armor')
    add(loft([[-.08, w*.12, h*.09, h*.86], [.23, w*.076, h*.065, h*.47], [.425, w*.051, h*.04, h*.18]]), 'armor')
    for (const side of [-1, 1]) {
      const z = side*w*.64
      add(loft([[-.43, w*.24, h*.50], [-.26, w*.39, h*.58], [-.07, w*.32, h*.38], [.02, w*.17, h*.24]]), 'hull', 0, 0, z)
      box(.02, 0, z, .005, w*.27, h*.33, 'dark')
      if (hero) {
        for (let i = -1; i <= 1; i++) box(.024, i*h*.093, z, .004, w*.25, .002, 'metal')
        add(armorPlateGeometry(.12, w*.23, .005), 'hull', -.28, h*.817, side*w*.53)
        for (let i = 0; i < 3; i++) box(-.311+i*.026, h*.86, side*w*.53, .012, w*.19, .004, 'metal')
      }
      engine(-.475, 0, side*w*.46, .028)
    }
    return
  }

  // Deep armored shoulders around the drive and the stepped command deck.
  const spine = light ? w*.32 : w*.55
  const roof = h*(light ? .89 : 1)
  add(loft([[-.48, w*.48, h*.58], [-.41, w*.61, roof], [-.23, w*.61, roof],
    [-.13, spine, h*.79], [.04, spine, h*.68]]), 'hull')
  add(loft([[-.42, w*.46, h*.20, roof], [-.35, w*.53, h*.26, roof],
    [-.21, w*.53, h*.26, roof], [-.13, w*.41, h*.18, roof*.91]]), 'armor')
  add(loft([[-.30, w*.30, h*.15, roof*1.20], [-.19, w*.33, h*.14, roof*1.18],
    [-.115, w*.22, h*.095, roof*1.11]]), 'dark')
  box(-.114, roof*1.11, 0, .006, w*.39, h*.095, 'glass')
  if (hero) {
    add(armorPlateGeometry(.15, w*.64, .009), 'hull', -.26, roof*1.20+h*.16)
    // Central exhaust grille between the two engine bells.
    box(-.479, 0, 0, .012, w*.60, h*.73, 'dark')
    for (let i = -2; i <= 2; i++) box(-.486, i*h*.124, 0, .006, w*.52, h*.058, 'metal')
    if (!light) {
      rod(-.30, h*1.55, w*.21, .002, h*.40, 'metal', false)
      box(-.30, h*1.70, w*.21, .017, w*.20, .009, 'metal')
    }
  }
  for (const side of [-1, 1]) {
    const z = side*w*(light ? .67 : .82)
    const front = carrier ? -.256 : light ? .042 : -.127
    const extent = w*(light ? .33 : .36)
    const height = h*(light ? .74 : .82)
    add(loft([[-.465, extent*.72, height*.71], [-.38, extent, height],
      [front-.044, extent, height], [front, extent*.87, height*.86]]), 'hull', 0, 0, z)
    add(loft([[-.395, extent, height], [-.36, extent*1.04, height*1.05],
      [front-.083, extent*1.04, height*1.05], [front-.065, extent, height]]), 'armor', 0, 0, z)
    engine(-.485, 0, z, light ? .036 : .044)
    if (carrier) continue // The first hangar bulkhead closes the intake.
    // Double intake, with a metal divider and heat visible between the vanes.
    box(front, 0, z, .008, extent*1.19, height*1.29, 'dark')
    box(front+.005, 0, z, .007, extent*1.29, height*.084, 'metal')
    if (hero) {
      // Ribbed access panels break up the outer faces of each nacelle.
      const panelEnd = front-.083
      const serviceX = (-.36+panelEnd)*.5
      const length = (panelEnd+.36)*.76
      const flank = z+side*extent*1.04
      box(serviceX, 0, flank, length, .006, height*.55, 'dark')
      for (let i = -1; i <= 1; i++) box(serviceX+i*length*.31, 0, flank+side*.004, length*.26, .007, height*.41, 'hull')
      for (const up of [-1, 1]) {
        box(front+.005, up*height*.34, z, .003, extent, height*.45, 'glass')
        for (let i = 1; i <= 4; i++) box(front+.008, up*height*i*.13, z, .006, extent*1.13, height*.078, 'hull')
      }
      box(serviceX, height*1.05, z, length*.8, extent*.81, .005, 'dark')
      for (let i = -1; i <= 1; i++) box(serviceX+i*length*.23, height*1.05+.004, z, length*.10, extent*.76, .005, 'metal')
    }
  }

  if (family === 'capital') {
    // Annihilator's deep central trench runs between two tiered jaw plates.
    add(loft([[-.19, w*.76, h*.59], [.04, w*.79, h*.62], [.15, w*.69, h*.49],
      [.23, w*.37, h*.33]]), 'armor')
    add(loft([[-.18, w*.30, h*.24, h*.68], [.02, w*.28, h*.19, h*.66],
      [.16, w*.17, h*.16, h*.51]]), 'hull')
    for (const side of [-1, 1]) {
      const z = side*w*.55
      add(loft([[-.12, w*.32, h*.49], [.21, w*.31, h*.49], [.47, w*.19, h*.39]]), 'dark', 0, 0, z)
      add(loft([[-.055, w*.12, h*.32], [.105, w*.12, h*.32],
        [.14, w*.09, h*.24]]), 'armor', 0, 0, z*1.49)
      for (const up of [-1, 1]) {
        add(loft([[-.115, w*.31, h*.12, up*h*.48], [.16, w*.36, h*.20, up*h*.49],
          [.34, w*.31, h*.18, up*h*.45], [.49, w*.20, h*.13, up*h*.37]]),
          up > 0 ? 'hull' : 'armor', 0, 0, z)
      }
      add(armorPlateGeometry(.24, w*.34, .008), 'armor', .072, h*.69, z)
      add(loft([[.13, w*.095, h*.035, h*.68], [.33, w*.083, h*.032, h*.626],
        [.47, w*.05, h*.025, h*.51]]), 'armor', 0, 0, z*.775)
      if (hero) {
        for (const x of [.013, .038, .063]) box(x, h*.69+.005, z, .011, w*.29, .005, 'metal')
        for (let i = 0; i < 4; i++) {
          const x = .166+i*.045
          const flank = z+side*w*(.31-Math.max(0, x-.21)*.46)
          box(x, 0, flank, .04, .01, h*.41, i%2 ? 'hull' : 'metal')
        }
        box(.471, 0, z, .004, w*.21, h*.40, 'hull')
        box(.474, 0, z, .003, w*.15, h*.22, 'dark')
      }
    }
    return
  }

  if (carrier) {
    // Four paired side bays like Iron Tide. Separate lintels, sills and piers
    // leave real open recesses, with the dark spine as their back wall.
    add(loft([[-.29, w*.59, h*.74], [.32, w*.59, h*.74], [.473, w*.37, h*.57]]), 'dark')
    add(armorPlateGeometry(.79, w*.81, h*.26), 'hull', .02, h*.76)
    for (const side of [-1, 1]) {
      const z = side*w*.77
      for (let i = 0; i < 4; i++) {
        const x = -.16+i*.17
        add(armorPlateGeometry(.165, w*.54, h*.43), 'hull', x, h*.53, z)
        box(x, -h*.57, z, .164, w*.54, h*.25, 'hull')
        box(x, h*.78, z, .104, w*.35, h*.09, 'armor')
        if (hero) {
          box(x, -h*.10, side*w*.60, .108, .012, h*.56, 'metal')
          box(x, h*.34, side*w*1.042, .061, .007, h*.034, 'windows')
          box(x, -.10*h, side*w*.622, .089, .006, h*.39, 'glass')
          box(x, -h*.442, side*w*.99, .099, w*.014, h*.024, 'glass')
          for (const edge of [-1, 1]) box(x+edge*.056, -h*.44, z, .006, w*.50, .005, 'metal')
        }
      }
      for (let i = 0; i < 5; i++) box(-.245+i*.17, 0, z, .024, w*.55, h*1.22, 'hull')
    }
    return
  }

  // A narrow waist exposes the diagonal truss between the armored collars.
  const beam = light ? w*.32 : cargo ? w*.65 : w*.54
  const depth = cargo ? h*.69 : h*.80
  const waist = cargo ? .19 : .12
  add(loft([[-.18, beam, depth*.84], [.26, beam, depth*.84], [.47, beam*.72, depth*.66]]), 'dark')
  for (const x of [-.118, waist]) {
    add(loft([[x-.051, beam, depth], [x-.026, beam*1.14, depth*1.07],
      [x+.028, beam*1.14, depth*1.07], [x+.044, beam, depth]]), 'armor')
  }
  for (const side of [-1, 1]) {
    const z = side*beam*1.015
    box(waist/2-.06, 0, z, waist+.12, .008, depth*.14, 'glass')
    for (const up of [-1, 1]) box(waist/2-.06, up*depth*.46, z, waist+.15, .012, .010, 'hull')
    // A flanking armored cheek on cruisers protects the forward collar.
    if (family === 'warship') {
      add(loft([[.047, w*.14, h*.36], [.093, w*.24, h*.50], [.176, w*.24, h*.50],
        [.202, w*.17, h*.36]]), 'hull', 0, 0, side*w*.65)
      add(armorPlateGeometry(.135, w*.47, h*.16), 'armor', .124, h*.51, side*w*.65)
      if (hero) {
        box(.137, 0, side*w*.89, .071, .009, h*.40, 'dark')
        for (let i = 0; i < 4; i++) box(.111+i*.017, 0, side*(w*.89+.005), .009, .004, h*.29, 'metal')
      }
    }
    if (hero) {
      const count = cargo ? 5 : 3
      const pitch = (waist+.064)/count
      for (let i = 0; i < count; i++) {
        const brace = new THREE.BoxGeometry(Math.hypot(pitch, depth*.94), .008, .007)
        brace.rotateZ((i%2 ? -1 : 1)*Math.atan2(depth*.94, pitch))
        add(brace, 'metal', -.092+(i+.5)*pitch, 0, z+side*.005)
      }
    }
  }
  // Overhanging upper and lower lips frame the inset bow.
  for (const up of [-1, 1]) {
    add(loft([[waist+.024, beam*1.08, depth*.32, up*depth*.64], [.275, beam*1.04, depth*.31, up*depth*.63],
      [.465, beam*.80, depth*.23, up*depth*.53], [.50, beam*.76, depth*.19, up*depth*.51]]),
      up > 0 ? 'armor' : 'hull')
  }
  add(loft([[waist+.021, beam*.24, depth*.062, depth*.982], [.271, beam*.24, depth*.058, depth*.932],
    [.453, beam*.15, depth*.04, depth*.76]]), 'hull')
  box(.469, 0, 0, .009, beam*.95, depth*.91, 'metal')
  box(.475, 0, 0, .006, beam*.79, depth*.76, 'hull')
  if (hero) {
    for (const side of [-1, 1]) {
      box(.479, 0, side*beam*.30, .004, .004, depth*.46, 'windows')
      add(loft([[waist+.027, beam*.167, depth*.29], [.27, beam*.153, depth*.27],
        [.325, beam*.075, depth*.21]]), 'hull', 0, 0, side*beam*.91)
      for (const up of [-1, 1]) {
        const pipe = new THREE.BoxGeometry(.112, .006, .007)
        pipe.rotateY(side*Math.atan2(beam*.13, .112))
        add(pipe, 'metal', .37, up*depth*.14, side*beam*.857)
      }
      const stripe = new THREE.BoxGeometry(.045, .004, beam*.38)
      stripe.rotateZ(-Math.atan2(.18*depth, .19))
      add(stripe, 'hull', .353, depth*.871, side*beam*.40)
    }
  }
}
