import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { loft } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/** Solarian yard sections have a common chamfer, gold pressure seals and
 * exposed plumbing along the split between the upper and lower shells. */
export function buildSolarianHull({ family }: ShipAppearance, c: SpecialHullContext): void {
  const { add, rod, engine, hero } = c
  const cargo = family === 'industrial' || family === 'support'
  const carrier = family === 'carrier'
  const deck = carrier || family === 'capital'
  const w = c.w * (family === 'capital' ? 1.43 : family === 'warship' ? 1.18 : 1)
  const h = c.h * (deck ? .68 : 1)
  const box = (x: number, y: number, z: number, length: number, width: number, height: number, paint: SpecialHullMaterial) =>
    add(new THREE.BoxGeometry(length, height, width), paint, x, y, z)
  const collar = (x: number, z: number, width: number, height: number) =>
    add(loft([[x - .008, width, height], [x, width, height]], .62), 'accent', 0, 0, z)

  if (family === 'scout' || family === 'fighter') {
    // Lemma's low wedge, split intake shoulders and inset optical nose.
    const fighter = family === 'fighter'
    const reach = fighter ? 1.05 : .88
    const shoulder = fighter ? .115 : .045
    add(loft([
      [-.46, w*.51, h*.60], [-.32, w*.61, h*.73], [-.14, w*.60, h*.73],
      [.18, w*.40, h*.60], [.37, w*.245, h*.47], [.48, w*.14, h*.33],
    ], .66), 'armor')
    add(loft([
      [-.16, w*.608, .002], [.18, w*.407, .002], [.37, w*.252, .002], [.48, w*.146, .002],
    ]), 'accent', 0, h*.17)
    add(loft([[-.45, w*.30, h*.17], [-.25, w*.32, h*.23], [.11, w*.245, h*.11], [.19, w*.12, h*.04]]), 'hull', 0, h*.61)
    add(loft([[-.235, w*.21, h*.18], [-.074, w*.21, h*.30], [.036, w*.15, h*.045]]), 'glass', 0, h*.79)
    add(loft([[-.36, w*.18, h*.08], [-.19, w*.235, h*.23], [-.128, w*.22, h*.24]]), 'armor', 0, h*.80)
    add(loft([[.479, w*.126, h*.29], [.484, w*.126, h*.29]], .66), 'dark')
    if (hero) {
      rod(.487, 0, 0, h*.21, .009, 'metal')
      rod(.492, 0, 0, h*.14, .004, 'dark')
      rod(-.169, h*1.21, 0, .0016, h*.60, 'metal', false)
    }
    // Split the swept wings to expose the nacelle intakes.
    for (const up of [-1, 1]) {
      add(loft([
        [-.415, w*reach*.85, h*.056], [-.32, w*reach, h*.11], [-.15, w*reach, h*.097],
        [shoulder, w*.475, h*.077, -up*h*.03],
      ], .55), 'armor', 0, up*h*.275)
    }
    for (const side of [-1, 1]) {
      engine(-.465, -h*.055, side*w*.44, .030)
      const z = side*w*(reach - .18)
      add(loft([
        [-.44, w*.12, h*.17], [-.33, w*.18, h*.36], [-.148, w*.18, h*.36], [-.127, w*.15, h*.29],
      ]), 'hull', 0, 0, z)
      add(loft([[-.13, w*.127, h*.237], [-.12, w*.127, h*.237]]), 'dark', 0, 0, z)
      if (hero) {
        for (const dz of [-1, 1]) {
          rod(-.11, 0, z + dz*w*.059, h*.132, .027, 'metal')
          rod(-.097, 0, z + dz*w*.059, h*.10, .006, 'dark')
        }
        rod(.476, -h*.10, side*w*.159, .0017, .080, 'metal')
        rod(.442, -h*.10, side*w*.159, .004, .038, 'hull')
        box(-.245, h*.394, z, .09, w*.18, .005, 'dark')
        for (let i = 0; i < 5; i++) box(-.28 + i*.017, h*.397, z, .007, w*.14, .006, 'metal')
      }
    }
    add(loft([[-.15, w*.49, h*.19], [-.075, w*.546, h*.28],
      [shoulder, w*.47, h*.26]], .46), 'hull')
    return
  }

  // The forward pressure hull carries a recessed door inside a gold gasket.
  // The freighter's narrower spine leaves room for independent cargo pods.
  const spine = w * (cargo ? .32 : deck ? .35 : .62)
  add(loft([
    [-.47, spine*.86, h*.78], [-.405, spine, h], [.30, spine, h],
    [.455, spine*.79, h*.88], [.48, spine*.68, h*.79],
  ], .72), 'armor')
  collar(.482, 0, spine*.69, h*.80)
  add(loft([[.481, spine*.65, h*.76], [.485, spine*.65, h*.76]], .62), 'dark')
  add(loft([[.484, spine*.48, h*.67], [.487, spine*.48, h*.67]], .62), 'hull')
  if (hero) {
    box(.488, 0, 0, .004, spine*.57, h*1.04, 'dark')
    box(.49, 0, 0, .004, spine*.49, h*.96, 'hull')
    for (const up of [-1, 1]) for (let i = 0; i < 4; i++) {
      box(.492, up*h*(.28 + i*.05), 0, .003, spine*.32, h*.022, 'metal')
    }
  }

  // Sloping bridge with wraparound glazing and a low sensor ridge.
  add(loft([
    [-.41, spine*.55, h*.10], [-.32, spine*.75, h*.34], [-.105, spine*.75, h*.34],
    [-.045, spine*.61, h*.08], [.10, spine*.49, h*.025],
  ], .63), 'hull', 0, h*.986)
  add(loft([[-.23, spine*.68, h*.054], [-.094, spine*.76, h*.054], [-.074, spine*.58, h*.054]]), 'glass', 0, h*1.19)
  add(loft([[-.34, spine*.51, h*.048], [-.112, spine*.66, h*.065], [-.088, spine*.58, h*.018]]), 'armor', 0, h*1.294)
  if (hero) {
    for (const [x, length] of [[-.173, .63], [-.155, .37], [-.123, .28]]) {
      rod(x, h*1.39, 0, .004, h*.17, 'hull', false)
      rod(x, h*(1.43 + length/2), 0, .0016, h*length, 'metal', false)
    }
    add(loft([[-.24, spine*.30, h*.10], [-.11, spine*.27, h*.06]]), 'armor', 0, -h*1.03)
    rod(-.185, -h*1.3, 0, .002, h*.49, 'metal', false)
  }

  // Axiomata and Pantheon carry a low, broad deck with a tapered prow.
  // The side bays open outboard and leave the raised spine uninterrupted.
  if (deck) {
    add(loft([[-.44, w*.83, h*.47], [-.32, w*.98, h*.48], [.16, w*.98, h*.48],
      [.35, w*.78, h*.42], [.453, w*.35, h*.39]], .57), 'hull')
    for (const up of [-1, 1]) {
      add(loft([
        [-.435, w*.79, h*.18], [-.34, w, h*.37], [.16, w, h*.37],
        [.35, w*.815, h*.33], [.46, w*.33, h*.27],
      ], .57), 'armor', 0, up*h*.37)
    }
  }

  for (const side of [-1, 1]) {
    const drive = side*w*(cargo ? .738 : .685)
    const radius = w*(cargo ? .35 : .39)
    // Quorum's armored engine hoods overhang a dark intake throat.
    add(loft([
      [-.477, radius*.80, h*.62], [-.425, radius, h*.88], [-.19, radius, h*.88], [-.178, radius*.96, h*.83],
    ], .62), 'armor', 0, 0, drive)
    collar(-.383, drive, radius*1.013, h*.895)
    collar(-.181, drive, radius*1.009, h*.889)
    add(loft([[-.182, radius*.87, h*.75], [-.171, radius*.87, h*.75]], .62), 'dark', 0, 0, drive)
    engine(-.486, 0, drive, family === 'drone' ? .033 : .045)
    if (hero) {
      box(-.302, 0, drive + side*radius, .19, .006, h*.35, 'dark')
      for (const up of [-1, 1]) rod(-.302, up*h*.078, drive + side*(radius + .003), .003, .182, 'metal')
      box(-.301, h*.88, drive, .104, radius*.91, .006, 'dark')
      for (let i = 0; i < 6; i++) box(-.341 + i*.016, h*.88 + .004, drive, .007, radius*.80, .005, 'metal')
    }

    if (deck) {
      box(-.024, h*.746, side*w*.36, .53, .007, .004, 'accent')
      if (hero) {
        box(.12, h*.74, side*w*.58, .18, w*.175, .004, 'hull')
        box(.12, h*.74+.003, side*w*.58, .141, w*.11, .004, 'armor')
        for (const x of [-.128, -.031, .19]) box(x, 0, side*w*.984, .014, .01, h*.31, 'metal')
      }
      for (const x of [-.252, .065]) {
        const z = side*w*(carrier ? .94 : .895)
        if (carrier) {
          add(loft([[x-.072, w*.22, h*.77], [x+.072, w*.22, h*.77]], .55), 'hull', 0, 0, z)
          box(x, 0, side*w*1.16, .124, .009, h*1.08, 'dark')
          box(x, -h*.46, side*w*1.18, .105, .016, .004, 'windows')
          if (hero) for (let i = -2; i <= 2; i++) {
            box(x+i*.023, h*.77, z, .016, w*.30, .007, 'metal')
            box(x+i*.023, -h*.46, side*w*1.19, .005, .014, h*.16, 'hull')
          }
        } else {
          const size = w*.18
          add(loft([[x-.071, size*.62, h*.55], [x-.035, size, h*.74], [x+.035, size, h*.74], [x+.071, size*.62, h*.55]]), 'hull', 0, 0, z)
          rod(x, h*.74, z, size, .009, 'accent', false)
          const dome = new THREE.SphereGeometry(size*.91, hero ? 16 : 8, hero ? 6 : 3, 0, Math.PI*2, 0, Math.PI/2)
          dome.scale(1, .63, 1)
          add(dome, 'hull', x, h*.74, z)
        }
      }
      continue
    }
    if (cargo) {
      // Logistics Prime's three separately sealed modules share a pair of exposed rails.
      const z = side*w*.724, b = w*.364, t = h*.76
      add(loft([[-.24, b*.80, t*.73], [.35, b*.80, t*.73]], .54), 'dark', 0, 0, z)
      for (const x of [-.334, -.108, .048, .236, .322]) {
        add(loft([[x-.023, w*.22, h*.64], [x+.023, w*.22, h*.64]], .56), 'hull', 0, 0, side*w*.35)
      }
      for (const up of [-1, 1]) {
        rod(.095, up*h*.62, side*w*.34, .006, .61, 'metal')
        rod(.114, up*h*.055, z + side*b*.96, .004, .538, 'metal')
      }
      for (let i = 0; i < 3; i++) {
        const start = -.146 + i*.184, end = start + .172
        for (const up of [-1, 1]) {
          add(loft([
            [start, b*.95, t*.39], [start + .01, b, t*.44], [end - .013, b, t*.44], [end, b*.94, t*.39],
          ], .50), 'armor', 0, up*t*.56, z)
        }
        collar(end - .012, z, b*1.012, t*1.012)
        if (hero) {
          box(end - .06, 0, z + side*b, .029, .008, t*.65, 'hull')
          box(end - .06, t, z, .042, b*.52, .009, 'hull')
        }
      }
      add(loft([[.39, b*.847, t*.86], [.397, b*.847, t*.86]], .53), 'dark', 0, 0, z)
      if (hero) {
        for (let i = -5; i <= 5; i++) box(.398, i*t*.131, z, .004, b*1.33, .004, 'hull')
        rod(.405, 0, z, b*.44, .018, 'metal')
        rod(.417, 0, z, b*.39, .011, 'dark')
        rod(.423, 0, z, b*.29, .006, 'hull')
      }
      continue
    }

    // Split broadside armor leaves the paired rails visible between the
    // upper and lower halves. The tips bevel back into the central prow.
    const z = side*w*.585
    const bevel = Math.atan2(w*.106, .107)
    add(loft([[-.206, w*.286, h*.34], [.305, w*.286, h*.34], [.414, w*.18, h*.26]]), 'hull', 0, 0, z)
    for (const up of [-1, 1]) {
      add(loft([
        [-.199, w*.20, h*.19], [-.128, w*.31, h*.34], [.303, w*.31, h*.34], [.416, w*.182, h*.247],
      ], .69), 'armor', 0, up*h*.437, z)
      add(loft([[-.128, w*.043, .004], [.303, w*.043, .004], [.413, w*.022, .003, -up*h*.092]]),
        'accent', 0, up*h*.774, z+side*w*.055)
      rod(.085, up*h*.047, side*w*.873, .0035, .442, 'metal')
      add(new THREE.BoxGeometry(Math.hypot(.107, w*.106), .005, .005), 'metal',
        .358, up*h*.047, side*w*.82, new THREE.Euler(0, side*bevel, 0))
    }
    if (hero) {
      // A smaller trunk feeds into the oversized intake at the aft shoulder.
      add(loft([[-.183, w*.183, h*.35], [-.055, w*.185, h*.35], [-.017, w*.118, h*.29]], .64),
        'armor', 0, 0, side*w*.766)
      box(-.102, 0, side*w*.951, .081, .004, h*.28, 'dark')
      for (let i = 0; i < 5; i++) box(-.134+i*.016, 0, side*w*.951+side*.003, .007, .005, h*.22, 'metal')
      for (const x of [.004, .184, .283]) {
        box(x, 0, side*w*.89, .028, .009, h*.29, 'hull')
        box(x, 0, side*w*.89 + side*.005, .012, .004, h*.16, 'metal')
      }
      box(.087, h, side*spine*.54, .095, spine*.22, .006, 'dark')
      for (let i = 0; i < 6; i++) box(.047 + i*.016, h+.004, side*spine*.54, .007, spine*.19, .005, 'metal')
    }
  }
}
