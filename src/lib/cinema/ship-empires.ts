import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { buildCrimsonHull } from './ship-crimson'
import { buildRimHull } from './ship-outerrim'
import { buildSolarianHull } from './ship-solarian'
import { buildVoidbornHull } from './ship-voidborn'
import { loft, roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

export function buildEmpireHull(appearance: ShipAppearance, c: SpecialHullContext): boolean {
  switch (appearance.hullEmpire ?? appearance.empire) {
    case 'solarian': buildSolarianHull(appearance, c); break
    case 'crimson': buildCrimsonHull(appearance, c); break
    case 'voidborn': buildVoidbornHull(appearance, c); break
    case 'outerrim': buildRimHull(appearance, c); break
    case 'nebula': buildNebulaHull(appearance, c); break
    default: return false
  }
  return true
}

// The Nebula trade fleet uses a gold rim around each green enamel panel.
// The pressure hull, passenger decks and side tanks share the same waterline.
function buildNebulaHull({ family, design }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h } = c
  const small = family === 'fighter' || family === 'scout' || family === 'drone'
  const support = family === 'support'
  const carrier = family === 'carrier'
  const fighter = family === 'fighter'
  const liner = hero && ['ascendancy','premiere','consortium','ambrosia','treasury'].includes(design ?? '')
  const freight = family === 'industrial' && !liner
  const cargo = hero && ['foundation','net_worth','enterprise','caravan','bulk_terms','portfolio','grand_transit','waystation'].includes(design ?? '')
  const tariff = hero && design === 'tariff'
  const miner = hero && (design === 'eldorado' || design === 'bonanza_king')
  const shuttle = hero && (design === 'nebula_tender' || design === 'venture')
  const prospect = hero && design === 'prospect'
  const underwriter = hero && design === 'underwriter'
  const barge = hero && (design === 'bonanza_king' || design === 'paramount' || design === 'conglomerate' || design === 'prospectus')
  const shell = (rings: Ring[], paint: SpecialHullMaterial, z = 0, segments = hero ? 20 : 10) =>
    add(roundLoft(rings, segments), paint, 0, 0, z)
  const beam = w * (prospect ? .84 : small ? .42 : support ? .57 : freight ? .49 : .78)
  const rise = h * (prospect ? 1.2 : small ? .72 : cargo ? .66 : freight ? .74 : .86)
  const bow = fighter ? 1.12 : shuttle ? .83 : cargo ? 1.22 : freight ? .76 : liner ? .9 : .54
  const end = tariff ? .075 : .5
  const body: Ring[] = [
    [-.48, beam*.44, rise*.48], [-.42, beam*.82, rise*.82], [-.31, beam, rise],
    [-.15, beam*.99, rise*.97], [end-.18, beam*bow, rise*.76, -.05*h],
    [end-.08, beam*bow*.89, rise*.59, -.11*h], [end-.025, beam*bow*.67, rise*.41, -.14*h],
    [end-.006, beam*bow*.44, rise*.31, -.14*h],[end, beam*bow*.31, rise*.21, -.14*h],
  ]
  shell(body, prospect || underwriter ? 'accent' : 'armor')
  shell(body.map(([x,b,t,y=0]) => [x,b+.002,t*.36,y-t*.14]),'hull',0,hero ? 16 : 8)
  shell(body.map(([x,b,t,y=0]) => [x,b+.004,t*.17,y-t*.13]),'accent',0,hero ? 16 : 8)
  // A central inlay, twin pinstripes and a wraparound strip of dark glazing.
  const inlay = (rings: Ring[], width: number, z: number) => {
    for (const [paint,size,lift] of [['metal',width+.09,.001],['accent',width,.003]] as const) {
      shell(rings.map(([x,b,t,y=0]) => [x,b*size,t*.16,y+t*.88+lift]),paint,z,hero ? 16 : 8)
    }
    if (!hero) return
    for (const side of [-1,1]) {
      shell(rings.map(([x,b,t,y=0]) => [x,b*.023,.0018,y+t*.973+.003,side*b*width*.8]),'armor',z,6)
    }
  }
  inlay(body,freight ? .62 : .42,0)
  if (hero && !small) {
    shell(body.map(([x,b,t,y=0]) => [x,b*.968+.002,t*.092,y+t*.33]),'glass',0,20)
  }
  // Freight cabs sit forward of their containers. Passenger ships have
  // several progressively shorter promenade decks with panoramic glazing.
  const bridge = liner ? .32 : prospect ? .275 : small ? .095 : cargo ? .112 : .141
  const deck = cargo ? .285 : prospect ? -.016 : shuttle ? .24 : liner ? -.063 : small ? -.09 : -.22
  const levels = liner ? 3 : 1
  for (let i=0;i<levels;i++) {
    const base = (cargo ? .52 : shuttle ? .66 : liner ? .63 : .82)+i*.33
    const length = bridge*(1-i*.21)
    const center = deck-i*.063
    const breadth = beam*(liner ? .88-i*.18 : .61)
    for (const [y, scale, paint] of [[0,1,'metal'],[.19,.93,'glass'],[.32,.96,'armor']] as const) {
      const b = breadth*scale, l = length*scale, t = rise*(paint === 'glass' ? .145 : .136)
      const cy = rise*(base+y)
      shell([[center-l,b*.34,t*.5,cy],[center-l*.78,b*.88,t*.92,cy],[center-l*.35,b,t,cy],
        [center+l*.45,b,t,cy],[center+l*.85,b*.76,t*.91,cy],[center+l,b*.23,t*.34,cy]],paint,0,hero?16:8)
    }
    if (hero) {
      const cy = rise*(base+.44)
      shell([[center-length*.86,breadth*.16,.002,cy],[center-length*.57,breadth*.51,.007,cy],
        [center+length*.47,breadth*.49,.007,cy],[center+length*.76,breadth*.14,.002,cy]],'accent')
      for (const side of [-1,1]) for (const f of [-.42,.02,.46]) {
        add(new THREE.BoxGeometry(.006,rise*.28,.009),'metal',center+length*f,rise*(base+.18),side*breadth*.92)
      }
    }
  }

  for (const side of [-1,1]) {
    const reach = side*w*(tariff ? .52 : shuttle ? .65 : freight ? .82 : small ? .78 : .72)
    const b = w*(tariff ? .37 : miner ? .22 : cargo ? .22 : support ? .36 : freight ? .35 : small ? .20 : .265)
    const t = h*(tariff ? .32 : cargo || miner ? .32 : support ? .49 : freight ? .66 : small ? .48 : .46)
    const cy = cargo ? -.61*h : underwriter || shuttle ? -.55*h : miner ? -.22*h : support ? -.31*h : freight ? -.12*h : small ? 0 : -.26*h
    const tip = tariff ? .50 : cargo ? .265 : miner ? .396 : freight ? .34 : underwriter ? .42 : fighter ? .24 : small ? .12 : .21
    const pod: Ring[] = [
      [-.43,b*.5,t*.58,cy],[-.35,b*.89,t*.89,cy],[-.24,b,t,cy],
      [tip-.14,b,t,cy],[tip-.05,b*.85,t*.88,cy],[tip-.014,b*.51,t*.62,cy],[tip,b*.12,t*.16,cy],
    ]
    if (!liner) {
      shell(pod, cargo || barge || underwriter ? 'accent' : 'armor', reach)
      shell(pod.map(([x,r,d]) => [x,r+.002,d*.22,cy]), cargo ? 'metal' : 'accent', reach, 8)
      if (hero) inlay(pod,tariff ? .61 : .32,reach)
      if (miner || (hero && design === 'bonanza')) {
        shell([[tip-.05,.039,.039,cy],[tip+.01,.03,.03,cy]],'metal',reach)
        shell([[tip+.011,.022,.022,cy],[tip+.014,.019,.019,cy]],'dark',reach)
      }
    }
    // A narrow waist leaves daylight between the fighter's outriggers.
    shell([[-.45,w*.25,h*.19],[-.34,w*.61,h*.42],[-.16,w*.57,h*.38],[small ? -.04 : .17,w*.23,h*.08]],'hull',reach*.57)
    const drive = w*(freight || liner ? .55 : .70)*side
    shell([[-.46,.044,.043],[-.32,b*.93,t*1.01],[-.20,b*.81,t*.78],[-.09,b*.18,t*.22]],'metal',drive,hero?14:8)
    engine(-.47,0,drive,small ? .028 : .039)

    if (miner || shuttle || prospect || (hero && design === 'bonanza')) {
      // Broad shoulders cover the transfer couplings. Eldorado stacks
      // smaller pressure cells in two offset rows behind the cab.
      const z = side*w*.55
      shell([[-.44,.044,.042],[-.36,w*.47,h*.61],[-.14,w*.44,h*.62],
        [.03,w*.4,h*.54],[.21,w*.23,h*.22],[.29,w*.051,h*.074]],'accent',z)
      if (design === 'eldorado') {
        for (const row of [-1,1]) for (let i=0;i<2;i++) {
          const x = -.44+i*.275, y = h*row*.48, r = w*.194
          shell([[x,.012,.011,y],[x+.05,r,r,y],[x+.21,r,r,y],[x+.253,.012,.012,y]],'armor',side*w*.91,14)
          for (const dx of [.066,.18]) {
            shell([[x+dx,r+.003,r+.003,y],[x+dx+.012,r+.003,r+.003,y]],'metal',side*w*.91,14)
          }
        }
      }
    }
    if (hero && design === 'venture') {
      shell([[-.38,.009,.011,h*.62],[-.31,w*.27,h*.33,h*.84],[-.17,w*.25,h*.28,h*.84],
        [-.1,.011,.011,h*.68]],'armor',side*w*.12)
      shell([[-.36,.009,.011,h*.74],[-.31,w*.28,h*.15,h*.9],[-.17,w*.26,h*.14,h*.9],
        [-.12,.011,.01,h*.74]],'glass',side*w*.12)
    }
    if (support && !tariff) {
      const r = b*.48
      shell([[-.39,r*.34,t*.39,h*.31],[-.29,r,t*.66,h*.35],
        [.07,r,t*.66,h*.35],[.14,r*.21,t*.16,h*.35]],'metal',reach*.78,hero?16:8)
    }
    if (carrier) {
      add(new THREE.BoxGeometry(.26,.064,.026),'dark',-.06,cy,reach+side*b*.94)
      add(new THREE.BoxGeometry(.23,.004,.027),'windows',-.06,cy-.025,reach+side*b*.95)
    }
    if (!hero) continue
    if (!liner && !tariff) {
      for (const x of [-.23, (tip-.38)/2, tip-.15]) {
        const ring = new THREE.TorusGeometry(b+.001,.003,4,16)
        ring.rotateY(Math.PI/2).scale(1,t/b,1)
        add(ring,'metal',x,cy,reach)
      }
    }
    for (const x of [-.39,-.36,-.33]) {
      shell([[x,b*.97,t*1.02],[x+.009,b*.97,t*1.02]],'hull',drive,12)
    }
    if (tariff) {
      shell([[-.37,w*.14,h*.14],[-.27,w*.61,h*.39],[-.1,w*.56,h*.29],
        [.02,w*.27,h*.26],[.10,w*.04,h*.08]],'armor',side*w*.68)
      shell([[-.33,w*.1,h*.05],[-.25,w*.62,h*.075],[-.1,w*.56,h*.075],
        [.04,w*.12,h*.05]],'glass',side*w*.68)
      shell(pod.map(([x,r,d]) => [x,r+.003,d*.09,cy]), 'glass', reach, 12)
    }
    if (cargo || barge) {
      // Recessed access plates and raised straps divide the cargo holds.
      const rows = design === 'net_worth' || design === 'foundation' ? 2 : 1
      const count = barge ? 3 : 6
      const z = side*w*(barge ? .82 : .46)
      const r = w*(barge ? .32 : .48), d = h*(barge ? .51 : .43)
      const l = barge ? .082 : .049
      for (let row=0;row<rows;row++) for (let i=0;i<count;i++) {
        const x = -.40+i*(l*2+.006)
        const y = h*(barge ? .14 : row*.91+.21)
        const crate = (width:number, height:number, length:number, paint:SpecialHullMaterial) =>
          add(loft([[-length,width*.91,height*.84],[-length+.008,width,height],
            [length-.008,width,height],[length,width*.91,height*.84]],.61),paint,x,y,z)
        crate(r,d,l,'accent')
        crate(r+.003,d+.003,.017,'metal')
        add(new THREE.CylinderGeometry(d*.72,d*.79,.014,12).rotateX(Math.PI/2),'hull',x,y,z+side*r)
        add(new THREE.TorusGeometry(d*.58,.0035,4,12),'armor',x,y,z+side*(r+.008))
        add(new THREE.BoxGeometry(.016,d*.32,.005),'metal',x,y,z+side*(r+.009))
      }
    }
  }
}
