import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

// Cross-sections of a growing branch, in fractions of the ship's half-height
// and half-beam. A second, thinner growth can follow either lip of the branch.
type Branch = [x:number, y:number, z:number, radius:number][]

export function buildVoidbornHull({ family, recipe, design, empire }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h } = c
  const apotheosis = recipe === 'apotheosis'
  const shrouded = hero && design === 'silent_tide'
  const cargo = family === 'industrial'
  const carrier = family === 'carrier'
  const swift = family === 'fighter' || family === 'scout'
  const crescent = hero && design === 'voidborn_singularity'
  const crown = hero && design === 'consensus'
  const fork = hero && (design === 'overmind' || design === 'confluence' || design === 'voidborn_event_horizon')
  const tendrils = hero && design === 'omniscience'
  const pods = hero && (design === 'pleroma' || design === 'dimensional_fold' || design === 'threshold')
  const width = w * (shrouded ? .88 : apotheosis || tendrils ? .42 : cargo || crescent ? .83 : swift ? .37 : .55)
  const height = h * (cargo || shrouded ? 1.15 : swift ? .92 : 1.05)
  const bow = crescent ? .04 : fork ? .35 : .49
  const mid = crescent ? -.22 : -.035
  add(roundLoft([
    [-.48,.012,.013,h*.32],[-.42,width*.6,height*.54,h*.47],[-.31,width*.86,height*.85,h*.31],
    [mid,width,height,h*.18],[mid+(bow-mid)*.34,width*.94,height*.96],
    [mid+(bow-mid)*.63,width*.78,height*.76,-h*.1],
    [mid+(bow-mid)*.84,width*.49,height*.51,-h*.24],[bow,.008,.008,-h*.48],
  ],hero ? 20 : 10),'hull')
  if (crescent) {
    // Singularity's two spirals close around the recessed crystal at the
    // back of the throat. The ridges alternate above and below the rim.
    add(new THREE.IcosahedronGeometry(.062,1),'glass',-.124,.087,0)
    for (const side of [-1,1]) {
      const path = Array.from({length:33}, (_,i) => {
        const a=i*.19, r=.043+i*.0042
        return new THREE.Vector3(-.14+side*Math.cos(a)*r,.106+.027*Math.sin(2*a)-.0021*i,side*r*Math.sin(a))
      })
      const arc = new THREE.CatmullRomCurve3(path)
      add(new THREE.TubeGeometry(arc,40,.016,8,false),'armor')
      for (const point of path) point.y+=.014
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),40,.004,5,false),'glass')
    }
  }
  for (const side of [-1,1]) {
    const rib = (path: Branch, paint: SpecialHullMaterial = 'armor', depth = 1.55) => {
      const rings: Ring[] = []
      for (let i = 0; i < path.length; i++) {
        const [x,y,z,r] = path[i]
        rings.push([x,w*r,h*r*depth,h*y,side*w*z])
        if (!hero || i === path.length-1) continue
        // A higher sampling rate along the visible silhouette keeps the
        // turns fluid. Embedded luminous filaments need fewer radial faces.
        const steps = paint === 'armor' ? 3 : 2
        for (let step=1;step<steps;step++) {
          const t = step/steps
          const at = (axis: number) => {
            const a = (path[i-1] ?? path[i])[axis], b = path[i][axis]
            const c = path[i+1][axis], d = (path[i+2] ?? path[i+1])[axis]
            return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
          }
          rings.push([at(0),w*at(3),h*at(3)*depth,h*at(1),side*w*at(2)])
        }
      }
      const segments = !hero || paint === 'metal' || paint === 'glass' ? 6 : 8
      add(roundLoft(rings,segments),paint)
    }
    // Raised, twisting lips enclose a luminous seam. Fade both into the tips.
    const ridge = (path: Branch, depth = 1.6) => {
      rib(path,shrouded ? 'hull' : 'armor',depth)
      if (!hero || shrouded) return
      rib(path.map(([x,y,z,r]) => [x,y+r*depth*.66,z+r*.6,r*.35]),'metal',depth)
      rib(path.map(([x,y,z,r]) => [x,y+r*depth*.28,z+r*.96,r*.085]),'glass',depth)
    }
    engine(-.445,h*.17,side*w*.49,swift ? .029 : .04)
    if (crescent) {
      // Singularity wraps two hooked mandibles around a large open throat.
      ridge([[-.46,.19,.38,.19],[-.33,.48,.78,.34],[-.13,.58,1.20,.31],
        [.04,.31,1.39,.29],[.23,-.11,1.34,.24],[.39,-.56,1.04,.19],[.49,-.81,.65,.02]],2.15)
      ridge([[-.38,.29,.41,.12],[-.21,.83,.63,.19],[-.06,.72,.99,.14],
        [.09,.13,1.24,.19],[.28,-.38,1.16,.12],[.44,-.62,.89,.015]])
      rib([[-.4,.24,.5,.12],[-.21,-.34,.96,.33],[.01,-.47,1.22,.27],[.34,-.51,1.1,.06]],'glass')
      for (let i=0;i<3;i++) {
        const x = -.35+i*.112
        ridge([[x-.056,.24,.16,.05],[x,.95,.42,.127],[x+.09,.85,.83,.103],
          [x+.12,.26,1.13,.12],[x+.19,-.49,1.37,.06]])
      }
      ridge([[-.39,.29,.4,.13],[-.3,1.04,.18,.15],[-.16,1.39,.34,.16],
        [-.08,1.12,.62,.15],[-.02,.68,.68,.13],[.055,.24,.56,.02]])
      rib([[-.29,.75,.1,.03],[-.14,1.05,.15,.22],[-.04,.97,.27,.19],[.04,.34,.52,.015]],'glass')
      continue
    }

    const reach = apotheosis ? 1.18 : swift ? (hero && design === 'paradox' ? 1.22 : .91) : cargo ? .94 : .99
    const peak = apotheosis ? 1.92 : family === 'capital' ? 1.79 : swift ? 1.68 : 1.31
    ridge([
      [-.49,cargo ? .32 : 1.56,.74,.014],[-.40,1.09,.65,.15],[-.29,.58,.59,.24],
      [-.16,.34,reach*.83,.19],[.02,.53,reach,.133],[.16,.71,reach*.89,.118],
      [.26,.32,.63,.15],[.37,-.28,.34,.095],[.48,-.50,fork ? .26 : .04,.018],
    ])
    rib([
      [-.455,.21,.47,.168],[-.35,-.26,.60,.23],[-.21,-.51,reach*.86,.135],
      [-.08,-.42,reach,.078],[.11,-.16,reach*.87,.103],[.22,.25,.67,.133],[.31,.27,.32,.035],
    ])
    ridge([
      [-.39,.95,.59,.055],[-.30,peak*.84,.46,.116],[-.18,peak,.36,.18],
      [-.06,1.31,.45,.105],[.06,.71,.62,.085],[.17,.64,reach*.86,.06],
    ])
    ridge([
      [-.32,.74,.23,.052],[-.12,1.12,.22,.22],[.04,1.18,.34,.174],
      [.15,.99,.36,.185],[.32,.31,.27,.101],[.43,-.24,fork ? .29 : .12,.02],
    ],1.14)
    if (apotheosis || carrier) {
      ridge([[-.47,1.43,.73,.025],[-.34,1.10,.95,.17],[-.23,.41,1.22,.21],
        [-.11,-.19,1.15,.16],[.06,-.38,.75,.14],[.27,-.35,.39,.063],[.47,-.48,fork ? .26 : .04,.015]])
      rib([[-.42,.57,.56,.083],[-.29,1.29,.44,.17],[-.18,1.58,.4,.12],
        [.01,.93,.25,.18],[.21,.53,.28,.16],[.46,-.34,fork ? .26 : .10,.015]])
    }
    if (cargo || carrier) {
      rib([[-.34,-.06,.52,.07],[-.2,-.24,.75,.28],[.04,-.54,.81,.31],[.18,-.61,.71,.23],[.31,-.31,.34,.015]],'hull')
    }
    if (carrier) {
      rib([[-.47,-.28,.72,.02],[-.32,-.77,.83,.12],[-.04,-1.26,.74,.18],[.19,-.97,.64,.12],[.33,-.39,.29,.03]])
    }
    rib([[-.29,.72,.49,.03],[-.18,.84,.54,.16],[-.06,.55,.63,.13],[.03,.38,.78,.02]],'glass')
    if (!hero) continue
    // The outer lattice passes above and below the pressure vessel.
    rib([[-.32,.77,.58,.06],[-.20,1.21,.76,.075],[-.1,1.07,.76,.049],[.04,.46,reach,.035]])
    ridge([[-.22,-.48,.8,.038],[-.03,-.91,.58,.068],[.1,-.83,.49,.11],[.21,-.36,.66,.069],[.32,-.18,.46,.02]])
    rib([[-.39,.08,.62,.07],[-.29,.49,.81,.043],[-.11,.40,reach*.92,.035],[.06,-.08,reach*.90,.03]])
    ridge([[-.46,.43,.36,.07],[-.31,.74,.1,.14],[-.16,1.26,.09,.11],
      [.03,1.18,.16,.15],[.19,.73,.26,.21],[.29,.51,.17,.14],[.4,-.08,fork ? .25 : .08,.026]],1.1)
    rib([[-.39,.59,.46,.05],[-.28,1.14,.2,.08],[-.14,1.22,.11,.034],
      [.02,1.32,.18,.025],[.14,1.14,.31,.014],[.35,.27,.24,.006]],'glass')
    if ((swift && design !== 'dualism' && design !== 'parallax') || fork) {
      ridge([[-.48,-.78,.88,.012],[-.36,-.56,.84,.24],[-.21,-.21,.88,.28],
        [-.04,.11,.77,.16],[.14,.34,.51,.12],[.34,.01,.36,.019]])
    }
    if (crown || tendrils) {
      // Tall opposing fins on Consensus. Omniscience spreads sensory bulbs
      // at the ends of its more widely separated, webbed branches.
      for (const up of [-1,1]) {
        const tip = tendrils ? -.41 : -.23
        ridge([[-.48,up*1.46,.68,.013],[-.32,up*.94,.77,.26],[-.13,up*.44,.84,.30],
          [.09,up*.99,.62,.23],[.15,up*1.97,.47,.14],[.19,up*3.04,.37,.014]])
        rib([[tip-.081,up*.91,.74,.02],[tip,up*1.03,.82,.18],[tip+.12,up*.49,.74,.018]],'glass')
        if (tendrils) {
          ridge([[-.49,up*1.08,1.58,.09],[-.4,up*1.06,1.55,.21],[-.18,up*.59,1.45,.13],[.04,up*.21,.88,.15]])
          rib([[-.49,up*1.1,1.6,.02],[-.42,up*1.2,1.64,.17],[-.33,up*1.05,1.48,.02]],'glass')
        }
      }
    }
    if (shrouded) {
      rib([[-.48,.46,.14,.04],[-.34,.85,.35,.48],[-.19,.74,.57,.51],
        [.06,.76,.39,.58],[.25,.56,.29,.43],[.43,.06,.14,.17],[.49,-.42,.05,.02]],'hull')
      rib([[-.4,.62,.74,.02],[-.31,.04,1.04,.19],[-.16,-.53,1.19,.25],[.02,-.61,1.03,.07]],'glass')
    }
    if (swift || apotheosis || design === 'voidborn_event_horizon') {
      // Long fluted surfaces scallop the edges of the sleek forward hull.
      const crest = design === 'parallax' || design === 'confluence' ? 2.25 : 1.48
      ridge([[-.48,crest,.34,.02],[-.37,crest-.31,.25,.18],[-.26,.88,.23,.21],
        [-.09,1.18,.32,.17],[.04,.63,.53,.16],[.18,.6,.44,.22],[.3,.13,.36,.16],
        [.43,-.14,fork ? .31 : .13,.081],[.49,-.48,fork ? .25 : .034,.009]])
      rib([[-.38,.43,.37,.03],[-.23,.57,.32,.123],[-.064,.78,.36,.124],
        [.09,.73,.44,.15],[.25,.14,.53,.066],[.38,-.06,.36,.012]],'glass')
    }
    if (cargo || pods || apotheosis) {
      for (const x of [-.26,-.06,.14]) {
        const z = x === .14 ? .69 : .86
        rib([[x-.13,.04,z,.03],[x,.32,z,pods ? .26 : .21],[x+.11,.15,z,.034]],pods ? 'glass' : 'accent',2.4)
        ridge([[x-.17,.16,z,.012],[x-.08,.57,z+.09,.09],[x,.81,z,.085],[x+.09,.48,z-.07,.09],[x+.16,.19,z-.24,.016]])
      }
    }
  }
  add(roundLoft([[-.31,h*.1,h*.06,h],[-.12,h*.58,h*.40,h*1.13],
    [.02,h*.38,h*.28,h*.98],[.18,.006,.008,h*.64]],hero ? 12 : 8),'glass')
  if (empire === 'pirate') addPirateRig(c, design === 'voidborn_singularity')
}

// A pirate yard can clamp steel onto a living hull, but can't regrow it.
// Lay out the scrap in the plane of the outboard bracket on each flank.
function addPirateRig({ add, w, hero }: SpecialHullContext, emitters: boolean) {
  const iron = 0x676462, rust = 0x934931, copper = 0xaf562d, red = 0x9d3027, soot = 0x29292c, bone = 0xe1d4af
  for (const side of [-1, 1]) {
    const z = w * (emitters && hero ? 1.54 : .95)
    const mount = (geometry: THREE.BufferGeometry, tint: number, x: number, y: number, depth: number) => {
      geometry.userData.scrapTint = tint
      geometry.translate(x,y,depth).rotateX(-.59)
      if (side < 0) geometry.rotateY(Math.PI)
      add(geometry, 'accent', -.02, emitters ? .056 : .033, side*z)
    }
    // Two embedded feet and a steel backing plate. Keep the central gap open.
    const length = emitters ? .26 : .16
    for (const end of [-1,1]) mount(new THREE.BoxGeometry(.033,.085,.16), soot, end*length*.38,0,-.054)
    mount(new THREE.BoxGeometry(length,.107,.033), iron,0,0,.025)
    if (emitters) {
      mount(new THREE.BoxGeometry(.186,.089,.012),red,.032,-.009,.049)
      if (!hero) continue
      // Salvaged emitters have different diameters and share a copper bus.
      for (let i=0;i<3;i++) {
        const x = -.099 + i*.079, r = i===1 ? .026 : .021
        mount(new THREE.CylinderGeometry(r,r,.074,10).rotateZ(Math.PI/2),soot,x,.07,.038)
        for (let row=-2;row<=2;row++) {
          mount(new THREE.CylinderGeometry(r+.003,r+.003,.008,10).rotateZ(Math.PI/2),i===2 ? iron : copper,x+row*.013,.07,.038)
        }
      }
      const dish = new THREE.LatheGeometry([[.054,.019],[.03,.004],[0,0],[0,-.006],[.03,0],[.054,.014],[.054,.019]]
        .map(([r,y])=>new THREE.Vector2(r,y)),16)
      mount(new THREE.CylinderGeometry(.011,.019,.078,8),soot,-.093,.066,.059)
      mount(dish.rotateX(.88).rotateY(side*.4),iron,-.093,.102,.059)
      mount(new THREE.CylinderGeometry(.004,.005,.055,6).rotateX(.88).rotateY(side*.4),rust,-.085,.117,.076)
      for (const x of [-.05,.114]) for (const y of [-.043,.025]) {
        mount(new THREE.CylinderGeometry(.004,.004,.006,6).rotateX(Math.PI/2),bone,x,y,.056)
      }
      for (let i=0;i<3;i++) mount(new THREE.BoxGeometry(.056,.007,.012),soot,.071,i*.018-.03,.057)
      // Stencilled salvage mark.
      mount(new THREE.CircleGeometry(.022,10),bone,-.011,-.004,.056)
      mount(new THREE.BoxGeometry(.024,.014,.002),bone,-.011,-.025,.056)
      for (const dx of [-.009,.009]) mount(new THREE.CircleGeometry(.006,6),soot,dx-.011,-.008,.057)
    } else {
      // No Take-Backs keeps Palinode's clamp galleries around a barred hatch.
      mount(new THREE.CylinderGeometry(.089,.094,.044,hero?20:8).rotateX(Math.PI/2),rust,0,0,.05)
      mount(new THREE.CylinderGeometry(.069,.071,.012,hero?16:8).rotateX(Math.PI/2),soot,0,0,.073)
      if (!hero) continue
      mount(new THREE.TorusGeometry(.064,.006,5,20),iron,0,0,.081)
      for(let i=-2;i<=2;i++) mount(new THREE.BoxGeometry(.009,.124-.011*i*i,.008),iron,i*.021,0,.083)
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3
        mount(new THREE.BoxGeometry(.044,.024,.022).rotateZ(a),i%2?iron:red,.082*Math.cos(a),.082*Math.sin(a),.078)
        mount(new THREE.CylinderGeometry(.006,.006,.007,6).rotateX(Math.PI/2),bone,.081*Math.cos(a),.081*Math.sin(a),.092)
      }
    }
    for (const end of [-1,1]) {
      // Coordinates in the bracket plane for the forward and aft rib sockets.
      const forward = side*end > 0
      const socket = emitters
        ? new THREE.Vector3(end*.265, forward ? -.030 : .061, forward ? -.078 : -.108)
        : new THREE.Vector3(end*.265, forward ? .044 : .071, forward ? -.058 : -.05)
      const hose = new THREE.CatmullRomCurve3([
        new THREE.Vector3(end*.079,.038,.041), new THREE.Vector3(end*.137,.046,.084),
        new THREE.Vector3(end*.162,.085,.038), new THREE.Vector3(end*.218,.066,-.032), socket,
      ])
      mount(new THREE.TubeGeometry(hose,18,.0075,6,false),copper,0,0,0)
      for(const t of [.18,.5,.78]) {
        const p=hose.getPointAt(t)
        const clamp=new THREE.CylinderGeometry(.011,.011,.013,8)
        clamp.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),hose.getTangentAt(t)))
        mount(clamp,soot,p.x,p.y,p.z)
      }
    }
  }
}
