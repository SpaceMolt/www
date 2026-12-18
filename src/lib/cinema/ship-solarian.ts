import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { loft, roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/** Solarian yard sections have a common chamfer, gold pressure seals and
 * exposed plumbing along the split between the upper and lower shells. */
export function buildSolarianHull({ family, design }: ShipAppearance, c: SpecialHullContext): void {
  const { add, rod, engine, hero } = c
  // A distant fleet shares one geometry per family. Individual yard designs
  // only affect the close-up model and its pirate conversions.
  const id = hero ? design : undefined
  const split = id === 'paradox_engine' || id === 'lithosphere' || id === 'pantheon'
  const carrier = family === 'carrier'
  const deck = split || carrier || (family === 'capital' && id !== 'concordance') || id === 'praecursor' || id === 'empirica'
  const cargo = !deck && (family === 'industrial' || family === 'support')
  const long = id === 'archive' || id === 'tellurian' || id === 'collected_works'
  const narrow = id === 'logistics_prime' || id === 'remedy' || id === 'observatorium'
  const tapered = id === 'axiomata' || id === 'opus_magna' || id === 'praecursor' || id === 'postulate'
  const largeScout = id === 'principia' || id === 'perigee'
  const beam = family === 'capital' ? 1.43 : family === 'warship' ? 1.04 : narrow ? .84 : 1
  const w = c.w * (id === 'axiomata' ? 1.31 : id === 'concordance' ? .93 : largeScout ? 1.27 : beam)
  const depth = deck ? .68 : long ? 1.15 : cargo ? .83 : id === 'lemma' ? 1.24 : 1
  const h = c.h * (id === 'reliquary' ? 1.51 : id === 'paradox_engine' ? .53 : largeScout ? 1.6 : depth)

  // Smooth pressure shells on close approaches, eight flat faces at distance.
  const shell = (rings: readonly Ring[], chamfer = .62) =>
    hero ? roundLoft(rings, 24, .53*chamfer) : loft(rings, chamfer)
  const box = (x: number, y: number, z: number, length: number, width: number, height: number, paint: SpecialHullMaterial) =>
    add(new THREE.BoxGeometry(length, height, width), paint, x, y, z)
  const collar = (x: number, z: number, width: number, height: number) =>
    add(shell([[x - .008, width, height], [x, width, height]], .62), 'accent', 0, 0, z)

  const hatch = (x: number, y: number, z: number, length: number, width: number) => {
    c.slab(x, y, z, length, width, .005, 'dark')
    c.slab(x, y+.003, z, length*.92, width*.86, .006, 'armor')
    box(x+length*.24, y+.007, z, length*.19, width*.42, .002, 'metal')
    for (const hinge of [-1, 1]) box(x-length*.38, y+.007, z+hinge*width*.26, .012, .005, .004, 'hull')
  }
  const dish = (x: number, y: number, z: number, size: number) => {
    rod(x, y, z, size*.7, size*.45, 'hull', false)
    rod(x, y+size*.42, z, size*.18, size*.77, 'metal', false)
    const sensor = new THREE.LatheGeometry([[0,0],[.6,.14],[1,.5],[1,.6],[.6,.25],[0,.12]]
      .map(([r,d]) => new THREE.Vector2(r*size, d*size)), 20)
    add(sensor, 'armor', x, y+size*.73, z, new THREE.Euler(0,0,-.95))
    add(new THREE.CylinderGeometry(.0013,.002,size*.98,6), 'metal', x+size*.38, y+size, z, new THREE.Euler(0,0,-.95))
  }

  if (!deck && !largeScout && (family === 'scout' || family === 'fighter')) {
    // Lemma's low wedge, split intake shoulders and inset optical nose.
    const fighter = family === 'fighter'
    const wide = id === 'theorem' || id === 'corollary'
    const reach = wide ? 1.29 : fighter ? 1.05 : id === 'lemma' ? 1.13 : .88
    const shoulder = wide ? .183 : fighter ? .115 : .045
    add(shell([
      [-.46, w*.51, h*.60], [-.32, w*.61, h*.73], [-.14, w*.60, h*.73],
      [.18, w*.40, h*.60], [.37, w*.245, h*.47], [.48, w*.14, h*.33],
    ], .66), 'armor')
    add(shell([
      [-.16, w*.608, .002], [.18, w*.407, .002], [.37, w*.252, .002], [.48, w*.146, .002],
    ]), 'accent', 0, h*.17)
    add(shell([[-.45, w*.30, h*.17], [-.25, w*.32, h*.23], [.11, w*.245, h*.11], [.19, w*.12, h*.04]]), 'hull', 0, h*.61)
    add(shell([[-.235, w*.21, h*.18], [-.074, w*.21, h*.30], [.036, w*.15, h*.045]]), 'glass', 0, h*.79)
    add(shell([[-.36, w*.18, h*.08], [-.19, w*.235, h*.23], [-.128, w*.22, h*.24]]), 'armor', 0, h*.80)
    add(shell([[.479, w*.126, h*.29], [.484, w*.126, h*.29]], .66), 'dark')
    if (hero) {
      rod(.487, 0, 0, h*.21, .009, 'metal')
      rod(.492, 0, 0, h*.14, .004, 'dark')
      rod(-.169, h*1.21, 0, .0016, h*.60, 'metal', false)
      hatch(-.288, h*.935, 0, .083, w*.27)
      // Thin inset canopy frame under the raised roof.
      add(shell([[-.124,w*.228,.003],[.026,w*.16,.003]]), 'metal', 0, h*.773)
      if (id === 'axiom') {
        for (const side of [-1,1]) {
          add(shell([[-.435,.013,.022],[-.273,.019,.03],[-.145,.009,.007]]),
            'hull', 0,h*.37,side*w*.643, new THREE.Euler(0, side*.085,0))
        }
      }
      collar(.48, 0, w*.151, h*.349)
      add(shell([[-.13,w*.227,h*.049],[-.06,w*.195,h*.038],[.012,w*.11,h*.013,-h*.157]]), 'hull', 0, h*1.053)
      for (const side of [-1,1]) {
        add(shell([[.104,.003,.0015],[.207,.003,.002,-h*.111],[.365,.002,.001,-h*.226]]), 'accent', 0, h*.705, side*w*.105)
      }
      if (id === 'lemma') {
        c.rounded(-.192,h*1.104,0,.073,w*.26,.024,'hull')
        for (const z of [-.013,0,.013]) rod(-.154,h*1.104,z,.005,.009,'metal')
      }
    }
    // Split the swept wings to expose the nacelle intakes.
    for (const up of [-1, 1]) {
      add(shell([
        [-.415, w*reach*.66, h*.056], [-.32, w*reach, h*.11], [wide ? -.048 : -.15, w*reach, h*.097],
        [shoulder, w*.459, h*.077, -up*h*.03],
      ], .55), 'armor', 0, up*h*.275)
    }
    for (const side of [-1, 1]) {
      engine(-.465, -h*.055, side*w*.44, .030)
      const z = side*w*(reach - .18)
      add(shell([
        [-.44, w*.12, h*.17], [-.33, w*.18, h*.36], [-.148, w*.18, h*.36], [-.127, w*.15, h*.29],
      ]), 'hull', 0, 0, z)
      add(shell([[-.13, w*.127, h*.237], [-.12, w*.127, h*.237]]), 'dark', 0, 0, z)
      if (hero) {
        for (const dz of [-1, 1]) {
          rod(-.11, 0, z + dz*w*.059, h*.132, .027, 'metal')
          rod(-.097, 0, z + dz*w*.059, h*.10, .006, 'dark')
        }
        if (id === 'lemma' || id === 'theorem') dish(-.30, h*.39, z, .029)
        if (wide) {
          add(shell([[-.31, w*.20, h*.25],[-.089, w*.22, h*.30],[-.051,w*.21,h*.26]]), 'armor', 0, 0, z)
          add(loft([[-.055, w*.17, h*.20],[-.046,w*.17,h*.20]]), 'dark', 0, 0, z)
          for (let i = -2; i <= 2; i++) box(-.044, i*h*.063, z, .005, w*.26, .002, 'metal')
          hatch(-.145, .371*h, z, .103, .047)
        }
        // Twin steel conduits follow the narrowing flank into the optical nose.
        const path = new THREE.CatmullRomCurve3([
          new THREE.Vector3(.087, h*.082, side*w*.456),
          new THREE.Vector3(.123, -h*.112, side*w*.446),
          new THREE.Vector3(.33, -h*.11, side*w*.285),
          new THREE.Vector3(.437, -h*.105, side*w*.168),
        ])
        for (const y of [0, -.006]) add(new THREE.TubeGeometry(path, 12, .0026, 6), 'metal', 0, y)
        for (const [x, b] of [[.126,.436],[.293,.319],[.382,.236]]) {
          c.slab(x,-h*.10,side*w*b,.016,.013,.022,'hull')
        }
        c.slab(.055,0,side*w*.468,.034,.02,h*.57,'hull')
        rod(.476, -h*.10, side*w*.159, .0017, .080, 'metal')
        rod(.442, -h*.10, side*w*.159, .004, .038, 'hull')
        box(-.245, h*.394, z, .09, w*.18, .005, 'dark')
        for (let i = 0; i < 5; i++) box(-.28 + i*.017, h*.397, z, .007, w*.14, .006, 'metal')
      }
    }
    add(shell([[-.15, w*.49, h*.19], [-.075, w*.546, h*.28],
      [shoulder, w*.46, h*.26]], .46), 'hull')
    return
  }

  // The forward pressure hull carries a recessed door inside a gold gasket.
  // The freighter's narrower spine leaves room for independent cargo pods.
  const spine = w * (narrow ? .79 : long ? .48 : cargo ? .32 : deck ? .35 : .62)
  if (!split) {
    add(shell([
      [-.47, spine*.86, h*.78], [-.405, spine, h], [.30, spine, h],
      [.455, spine*.79, h*.88], [.48, spine*.68, h*.79],
    ], .72), 'armor')
    collar(.482, 0, spine*.69, h*.80)
    add(shell([[.481, spine*.65, h*.76], [.485, spine*.65, h*.76]], .62), 'dark')
    add(shell([[.484, spine*.48, h*.67], [.487, spine*.48, h*.67]], .62), 'hull')
    if (hero) {
      box(.488, 0, 0, .004, spine*.57, h*1.04, 'dark')
      box(.49, 0, 0, .004, spine*.49, h*.96, 'hull')
      for (const up of [-1, 1]) for (let i = 0; i < 4; i++) {
        box(.492, up*h*(.28 + i*.05), 0, .003, spine*.32, h*.022, 'metal')
      }
    }
  } else {
    // The two pressure rails run all the way to the bow. A low cross-deck
    // under the bridge closes the stern but leaves a visible slot forward.
    add(shell([[-.461,w*.75,h*.66],[-.27,w*.82,h*.95],[-.085,w*.75,h*.91],[.022,w*.68,h*.50]]), 'hull')
    const reactor = id === 'paradox_engine'
    for (const side of [-1,1]) {
      const z = side*w*.544, nose = reactor ? .199 : .339
      add(shell([
        [-.365,w*.53,h*.66],[-.04,w*(reactor ? .36 : .605),h*.87],[.17,w*(reactor ? .342 : .463),h*.87],
        [.417,w*nose,h*.65,0,-side*w*.091],[.481,w*nose*.83,h*.57,0,-side*w*.112],
      ], .47), 'armor', 0, 0, z)
      collar(.482, side*w*.432, w*nose*.85, h*.576)
      add(shell([[.478,w*nose*.73,h*.50],[.487,w*nose*.73,h*.50]]), 'hull', 0,0,side*w*.432)
      add(loft([[-.084,.005,.002],[.17,.005,.002],[.417,.003,.002,-h*.22]]), 'accent', 0,h*.868,z)
      hatch(.064,h*.874,z,.126,w*.29)
      for (let i = 0; i < 7; i++) box(.489, h*(i-3)*.106, side*w*.432, .005, w*nose, h*.045, 'dark')
    }
    if (reactor) {
      // The Paradox Engine's turbine sits between the forward prongs.
      for (const radius of [w*.70, w*.77]) {
        add(new THREE.TorusGeometry(radius,.005,6,56).rotateX(Math.PI/2), 'accent', .004, h*.87, 0)
      }
      rod(.071,0,0,w*.40,.376,'dark')
      rod(.089,h*.87,0,w*.29,.23,'dark')
      for (let i = -3; i <= 3; i++) rod(.084+i*.031,h*.87,0,w*.31,.011,'metal')
      for (let i = -3; i <= 3; i++) rod(.08+i*.043,0,0,w*.47,.019,i%2 ? 'metal' : 'hull')
      rod(.242,0,0,w*.29,.054,'metal')
      rod(.269,0,0,w*.21,.008,'dark')
    }
  }

  // Sloping bridge with wraparound glazing and a low sensor ridge.
  add(shell([
    [-.41, spine*.55, h*.10], [-.32, spine*.75, h*.34], [-.105, spine*.75, h*.34],
    [-.045, spine*.61, h*.08], [.10, spine*.49, h*.025],
  ], .63), 'hull', 0, h*.986)
  add(shell([[-.23, spine*.68, h*.054], [-.094, spine*.76, h*.054], [-.074, spine*.58, h*.054]]), 'glass', 0, h*1.19)
  add(shell([[-.34, spine*.51, h*.048], [-.112, spine*.66, h*.065], [-.088, spine*.58, h*.018]]), 'armor', 0, h*1.294)
  if (hero) {
    for (const [x, length] of [[-.173, .63], [-.155, .37], [-.123, .28]]) {
      rod(x, h*1.39, 0, .004, h*.17, 'hull', false)
      rod(x, h*(1.43 + length/2), 0, .0016, h*length, 'metal', false)
    }
    add(shell([[-.24, spine*.30, h*.10], [-.11, spine*.27, h*.06]]), 'armor', 0, -h*1.03)
    rod(-.185, -h*1.3, 0, .002, h*.49, 'metal', false)

    // Terraced command block and collar seams on the spine.
    hatch(-.263,h*1.359,0,.104,spine*.72)
    if (id === 'pantheon' || id === 'opus_magna' || id === 'observatorium') {
      add(shell([[-.298,spine*.49,h*.22],[-.206,spine*.49,h*.22],[-.157,spine*.44,h*.10]]), 'armor', 0,h*1.52)
      c.slab(-.233,h*1.758,0,.082,spine*.78,.008,'dark')
      dish(-.212,h*1.78,0,.033)
    }
    if (!split) {
      if (id === 'observatorium') {
        for (const [x, r] of [[.476,.089],[.495,.084],[.506,.071]] as const) rod(x,0,0,r,.021,x===.495?'metal':'dark')
        add(new THREE.ConeGeometry(.054,.071,24).rotateZ(-Math.PI/2), 'metal', .534,0,0)
      }
      hatch(.063,h,0,.105,spine*.66)
      for (const x of [-.029,.151,.285]) {
        add(loft([[x-.002,spine*1.007,h*1.008],[x+.002,spine*1.007,h*1.008]], .54), x===.151 ? 'accent' : 'hull')
      }
    }
  }
  if (deck && !split) {
    // Axiomata's outboard blisters flank a low, triangular flight deck.
    // The carrier hulls keep a straighter edge for their bank of hangars.
    const fore = tapered ? .045 : .16
    const bow = tapered ? .556 : .815
    add(shell([[-.44, w*.83, h*.47], [-.32, w*.98, h*.48], [fore, w*.98, h*.48],
      [.35, w*(bow-.035), h*.42], [.453, w*.35, h*.39]], .57), 'hull')
    for (const up of [-1, 1]) {
      add(shell([
        [-.435, w*.79, h*.18], [-.34, w, h*.37], [fore, w, h*.37],
        [.35, w*bow, h*.33], [.46, w*.33, h*.27],
      ], .57), 'armor', 0, up*h*.37)
    }
  }

  for (const side of [-1, 1]) {
    const drive = side*w*(cargo ? .738 : .685)
    const radius = w*(cargo ? .35 : .39)
    // Quorum's armored engine hoods overhang a dark intake throat.
    add(shell([
      [-.477, radius*.80, h*.62], [-.425, radius, h*.88], [-.19, radius, h*.88], [-.178, radius*.96, h*.83],
    ], .62), 'armor', 0, 0, drive)
    collar(-.383, drive, radius*1.013, h*.895)
    collar(-.181, drive, radius*1.009, h*.889)
    add(shell([[-.182, radius*.87, h*.75], [-.171, radius*.87, h*.75]], .62), 'dark', 0, 0, drive)
    engine(-.486, 0, drive, family === 'drone' ? .033 : .045)
    if (hero) {
      const flange = drive + side*radius
      for (const x of [-.37,-.233]) {
        c.slab(x, 0, flange, .025, .014, h*.63, 'armor')
        box(x,0,flange+side*.008,.018,.005,h*.22,'metal')
      }
      for (let i=0; i<8; i++) box(-.17,h*(i-3.5)*.14,drive,.004,radius*1.42,.005,'hull')
      hatch(-.23, h*.88, drive, .055, radius*1.05)
      box(-.302, 0, drive + side*radius, .19, .006, h*.35, 'dark')
      for (const up of [-1, 1]) rod(-.302, up*h*.078, drive + side*(radius + .003), .003, .182, 'metal')
      box(-.301, h*.88, drive, .104, radius*.91, .006, 'dark')
      for (let i = 0; i < 6; i++) box(-.341 + i*.016, h*.88 + .004, drive, .007, radius*.80, .005, 'metal')
    }

    if (deck) {
      if (!split) box(-.024, h*.746, side*w*.36, .53, .007, .004, 'accent')
      if (hero && !split) {
        box(.12, h*.74, side*w*.58, .18, w*.175, .004, 'hull')
        box(.12, h*.74+.003, side*w*.58, .141, w*.11, .004, 'armor')
        for (const x of [-.128, -.031, tapered ? .013 : .15]) box(x, 0, side*w*.984, .014, .01, h*.31, 'metal')
        if (id === 'axiomata') {
          // The paired dark channels run from the bridge to the nose.
          for (const up of [-1,1]) {
            add(loft([[-.13,.016,.006],[.26,.012,.006],[.402,.005,.004,-up*h*.08,-side*.025]]),
              'hull', 0,up*h*.759,side*w*.432)
            add(loft([[-.13,.003,.002],[.26,.002,.002],[.402,.001,.001,-up*h*.08,-side*.025]]),
              'accent', 0,up*(h*.759+.006),side*w*.432)
          }
          add(shell([[-.14,.035,.011],[-.098,.042,.021],[-.025,.034,.022],[.002,.029,.007]]),
            'hull', 0,h*.74,side*w*.758)
          for (let i=0; i<5; i++) box(-.087+i*.013,h*.74+.021,side*w*.758,.007,.041,.004,'metal')
        }
        if (id === 'symposium') {
          for (let i=0; i<4; i++) hatch(-.093+i*.078,h*.753,side*w*.69,.056,w*.21)
        }
        for (const y of [-1,1]) {
          add(loft([[-.147,.004,.002],[tapered ? .045 : .16,.004,.002],[.341,.004,.002,-y*h*.036,-side*w*(tapered ? .31 : .08)]]),
            'accent',0,y*h*.738,side*w*.717)
        }
        for (const x of [-.128,-.079,-.03]) {
          c.slab(x,h*.743,side*w*.582,.026,w*.34,.006,'hull')
          box(x,h*.75,side*w*.582,.008,w*.215,.009,'metal')
        }
      }
      if (split && !carrier) continue
      if (id === 'convoy') {
        // Two pairs of external clamps flank each dark docking recess.
        for (const x of [-.204,.06]) {
          add(shell([[x-.107,.055,.056],[x+.107,.055,.056]]), 'hull', 0,0,side*w*.925)
          box(x,0,side*(w*.925+.055),.15,.004,.071,'dark')
          for (const dx of [-.076,.076]) {
            c.rounded(x+dx,0,side*w*1.148,.034,.069,.101,'metal')
            box(x+dx,0,side*w*1.148+side*.034,.023,.008,.062,'hull')
            box(x+dx,-.024,side*w*1.148+side*.04,.009,.005,.005,'windows')
          }
        }
        continue
      }
      const bays = carrier || id === 'symposium' || id === 'opus_magna'
      const sockets = id === 'reliquary' ? [-.28, -.055, .17] : id === 'pantheon' ? [-.291,-.143,.005] : [-.252, .065]
      for (const x of sockets) {
        const z = side*w*(bays ? .94 : .895)
        if (id === 'praecursor') {
          add(shell([[x-.088,.023,.021],[x-.068,.039,.028],[x+.063,.039,.028],[x+.091,.028,.022]]), 'armor',0,h*.36,z)
          rod(x+.091,h*.36,z,.017,.009,'dark')
        } else if (bays) {
          add(shell([[x-.072, w*.22, h*.77], [x+.072, w*.22, h*.77]], .55), 'hull', 0, 0, z)
          box(x, 0, side*w*1.16, .124, .009, h*1.08, 'dark')
          box(x, -h*.46, side*w*1.18, .105, .016, .004, carrier ? 'windows' : 'accent')
          if (hero) {
            for (const edge of [-1,1]) {
              c.slab(x+edge*.064,0,side*w*1.183,.014,.034,h*1.25,'armor')
              box(x,h*.531*edge,side*w*1.182,.12,.021,.012,'hull')
            }
            if (id === 'reliquary') box(x,0,side*w*1.18,.121,.026,.013,'armor')
          }
          if (hero) for (let i = -2; i <= 2; i++) {
            box(x+i*.023, h*.77, z, .016, w*.30, .007, 'metal')
            box(x+i*.023, -h*.46, side*w*1.19, .005, .014, h*.16, 'hull')
          }
        } else {
          const size = w*.18
          add(shell([[x-.071, size*.62, h*.55], [x-.035, size, h*.74], [x+.035, size, h*.74], [x+.071, size*.62, h*.55]]), 'hull', 0, 0, z)
          rod(x, h*.74, z, size, .009, 'accent', false)
          const dome = new THREE.SphereGeometry(size*.91, hero ? 16 : 8, hero ? 6 : 3, 0, Math.PI*2, 0, Math.PI/2)
          dome.scale(1, .63, 1)
          add(dome, 'hull', x, h*.74, z)
          if (hero) {
            add(new THREE.TorusGeometry(size,.003,6,24).rotateX(Math.PI/2), 'metal', x,h*.77,z)
            for (const up of [-1,1]) box(x,h*.16*up,z+side*size,.064,.009,.005,'accent')
          }
        }
      }
      continue
    }
    if (narrow) {
      // The current Logistics Prime illustration shows a single armored
      // hold, with the raised engine yoke behind an exposed coupling.
      const z = side*w*.67
      add(shell([[-.098,w*.21,h*.70],[.312,w*.21,h*.7],[.441,w*.08,h*.49,0,-side*w*.126]]), 'armor', 0,0,z)
      c.slab(.097,0,side*w*.886,.409,.009,h*.29,'dark')
      for (const up of [-1,1]) rod(.107,up*h*.066,side*w*.913,.004,.393,'metal')
      for (const x of [-.068,.15,.244]) c.slab(x,0,side*w*.91,.039,.017,h*.41,'armor')
      if (id === 'observatorium') {
        dish(-.16,h*.78,side*w*.54,.048)
        for (let i=0; i<5; i++) box(-.041+i*.06,h*.31,side*w*.868,.029,.012,.019,'metal')
      }
      continue
    }
    if (id === 'collected_works') {
      // Continuous corrugated container rows with an exposed longitudinal gantry.
      const z = side*w*.712
      box(.089, 0, z, .623, w*.50, h*1.31, 'hull')
      for (let i = 0; i < 11; i++) {
        const x = -.192 + i*.055
        add(loft([[x-.025,w*.319,h*.942],[x+.025,w*.319,h*.942]],.46),'armor',0,0,z)
        add(loft([[x-.024,w*.328,h*.959],[x-.018,w*.328,h*.959]],.46),'accent',0,0,z)
      }
      for (const x of [-.1,.09,.28]) box(x,h*.99,side*w*.40,.016,w*.53,.018,'metal')
      rod(.093,h*1.07,side*w*.59,.006,.60,'metal')
      continue
    }
    if (cargo) {
      // Separately sealed modules share a pair of exposed rails.
      const z = side*w*.724, b = w*(long ? .281 : .364), t = h*(long ? .576 : .76)
      const pods = id === 'panacea' || id === 'analysis' ? 1 : long ? 2 : 3
      const spacing = pods === 1 ? .253 : long ? .20 : .184
      const front = -.146 + pods*spacing - .012
      add(loft([[-.24, b*.80, t*.73], [front-.014, b*.80, t*.73]], .54), 'dark', 0, 0, z)
      for (const x of [-.334, -.108, .048, .236, .322]) {
        if (x > front) continue
        add(loft([[x-.023, w*.22, h*.64], [x+.023, w*.22, h*.64]], .56), 'hull', 0, 0, side*w*.35)
      }
      for (const up of [-1, 1]) {
        rod((front-.21)/2, up*h*.62, side*w*.34, .006, front+.21, 'metal')
        rod((front-.146)/2, up*h*.055, z + side*b*.96, .004, front+.146, 'metal')
      }
      for (let i = 0; i < pods; i++) {
        const start = -.146 + i*spacing, end = start + spacing - .012
        for (const up of [-1, 1]) {
          add(shell([
            [start, b*.95, t*.39], [start + .01, b, t*.44], [end - .013, b, t*.44], [end, b*.94, t*.39],
          ], .50), 'armor', 0, up*t*.56, z)
        }
        collar(end - .012, z, b*1.012, t*1.012)
        if (hero) {
          box(end - .06, 0, z + side*b, .029, .008, t*.65, 'hull')
          hatch(end-.073,t,z,.075,b*.84)
          for (const up of [-1,1]) box(end-.095,up*t*.47,z+side*b,.098,.004,.005,'metal')
        }
      }
      add(shell([[front-.004, b*.847, t*.86], [front+.003, b*.847, t*.86]], .53), 'dark', 0, 0, z)
      if (hero) {
        for (let i = -5; i <= 5; i++) box(front+.004, i*t*.131, z, .004, b*1.33, .004, 'hull')
        rod(front+.011, 0, z, b*.44, .018, 'metal')
        rod(front+.023, 0, z, b*.39, .011, 'dark')
        rod(front+.029, 0, z, b*.29, .006, 'hull')
      }
      continue
    }

    if (id === 'perigee') {
      for (let i=0; i<4; i++) {
        const x = -.071+i*.073
        add(new THREE.CylinderGeometry(.031,.031,.062,16).rotateX(Math.PI/2),'hull',x,0,side*w*.872)
        add(new THREE.TorusGeometry(.024,.004,5,16),'metal',x,0,side*(w*.872+.032))
      }
    }
    // Split broadside armor leaves the paired rails visible between the
    // upper and lower halves. The tips bevel back into the central prow.
    const z = side*w*.585
    const bevel = Math.atan2(w*.106, .107)
    add(shell([[-.206, w*.286, h*.34], [.305, w*.286, h*.34], [.414, w*.18, h*.26]]), 'hull', 0, 0, z)
    for (const up of [-1, 1]) {
      add(shell([
        [-.199, w*.20, h*.19], [-.128, w*.31, h*.34], [.303, w*.31, h*.34], [.416, w*.182, h*.247],
      ], .69), 'armor', 0, up*h*.437, z)
      add(shell([[-.128, w*.043, .004], [.303, w*.043, .004], [.413, w*.022, .003, -up*h*.092]]),
        'accent', 0, up*h*.774, z+side*w*.055)
      rod(.085, up*h*.047, side*w*.873, .0035, .442, 'metal')
      add(new THREE.BoxGeometry(Math.hypot(.107, w*.106), .005, .005), 'metal',
        .358, up*h*.047, side*w*.82, new THREE.Euler(0, side*bevel, 0))
    }
    if (hero) {
      // Gasketed maintenance plates straddle the broadside rail.
      for (const up of [-1,1]) {
        for (const x of [.071,.175,.279]) {
          c.slab(x,up*h*.412,side*w*.89,.069,.009,h*.316,'hull')
          c.slab(x,up*h*.412,side*w*.904,.064,.008,h*.266,'armor')
          box(x-.021,up*h*.421,side*w*.926,.013,.004,.006,'metal')
        }
        add(shell([[.391,w*.18,h*.282],[.406,w*.17,h*.264]]),'accent',0,up*h*.435,side*w*.617)
      }
      // A smaller trunk feeds into the oversized intake at the aft shoulder.
      add(shell([[-.183, w*.183, h*.35], [-.055, w*.185, h*.35], [-.017, w*.118, h*.29]], .64),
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
