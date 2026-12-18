import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { buildCrimsonHull } from './ship-crimson'
import { buildRimHull } from './ship-outerrim'
import { buildSolarianHull } from './ship-solarian'
import { buildVoidbornHull } from './ship-voidborn'
import { roundLoft, type Ring } from './ship-plates'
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

// The green enamel spine follows the crown of the pressure hull from the
// observation deck to the nose. The dark waterline continues around each pod.
function buildNebulaHull({ family }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h } = c
  const small = family === 'fighter' || family === 'scout' || family === 'drone'
  const support = family === 'support'
  const freight = family === 'industrial' || support
  const carrier = family === 'carrier'
  const shell = (rings: Ring[], paint: SpecialHullMaterial, z = 0, segments = hero ? 20 : 10) =>
    add(roundLoft(rings, segments), paint, 0, 0, z)
  const beam = w * (small ? .43 : support ? .57 : freight ? .46 : .78)
  const rise = h * (small ? .72 : freight ? .64 : .86)
  const bow = family === 'fighter' ? .94 : support ? .98 : freight ? .72 : .50
  const body: Ring[] = [
    [-.48, beam*.38, rise*.42], [-.39, beam*.77, rise*.79], [-.23, beam, rise],
    [.05, beam*.94, rise*.89], [.32, beam*bow, rise*.68, -.05*h],
    [.45, beam*bow*.81, rise*.49, -.11*h], [.492, beam*bow*.53, rise*.31, -.14*h],
    [.50, beam*bow*.33, rise*.14, -.14*h],
  ]
  shell(body, 'armor')
  shell(body.map(([x,b,t,y]) => [x,b+.002,t*.19,y]), 'accent', 0, 8)
  // A shallow vaulted inlay with a raised polished border.
  const inlay = (width: number, lift: number, material: SpecialHullMaterial) =>
    shell(body.map(([x,b,t,y = 0]) => [x,b*width,t*.12,y+t*.91+lift]), material, 0, 8)
  inlay(.46, .001, 'metal')
  inlay(.36, .003, 'accent')

  const bridge = small ? .085 : .125
  const deck = small ? -.09 : -.22
  for (const [y, scale, paint] of [[.97,1,'hull'],[1.12,.91,'glass'],[1.26,.96,'armor']] as const) {
    const b = beam*.59*scale, l = bridge*scale, t = rise*(paint === 'glass' ? .13 : .15)
    const cy = rise*y
    shell([[deck-l,b*.38,t*.42,cy],[deck-l*.58,b,t,cy],[deck+l*.55,b,t,cy],[deck+l,b*.40,t*.38,cy]],paint,0,hero?14:8)
  }
  for (const side of [-1,1]) {
    // A narrow waist leaves daylight through the fighter's outriggers.
    const reach = side*w*(freight ? .86 : small ? .80 : .72)
    const b = w*(support ? .36 : freight ? .40 : small ? .20 : .265)
    const t = h*(support ? .49 : freight ? .72 : small ? .48 : .46)
    const cy = support ? -.31*h : freight ? -.12*h : small ? 0 : -.26*h
    const tip = support ? .214 : freight ? .365 : family === 'fighter' ? .24 : small ? .12 : .21
    const pod: Ring[] = [
      [-.43,b*.5,t*.58,cy],[-.35,b*.89,t*.89,cy],[-.24,b,t,cy],
      [tip-.14,b,t,cy],[tip-.05,b*.85,t*.88,cy],[tip-.014,b*.51,t*.62,cy],[tip,b*.12,t*.16,cy],
    ]
    shell(pod, 'armor', reach)
    shell(pod.map(([x,r,d]) => [x,r+.002,d*.14,cy]), 'accent', reach, 8)
    shell([[-.45,w*.25,h*.19],[-.34,w*.61,h*.42],[-.16,w*.57,h*.38],[small ? -.04 : .17,w*.23,h*.08]],'hull',reach*.57)
    // Drive cowls join the outriggers to the engine throats.
    const drive = w*(freight ? .55 : .70)*side
    shell([[-.46,b*.65,t*.84],[-.32,b*.86,t*1.01],[-.20,b*.71,t*.78],[-.09,b*.18,t*.22]],'metal',drive,hero?14:8)
    engine(-.47,0,drive,small ? .028 : .039)
    if (hero) {
      for (const x of [-.23, (tip-.38)/2, tip-.15]) {
        const ring = new THREE.TorusGeometry(b+.001,.0025,4,20)
        ring.rotateY(Math.PI/2).scale(1,t/b,1)
        add(ring,'hull',x,cy,reach)
      }
      // Flush radial bands on the engine casing.
      for (const x of [-.39,-.36,-.33]) {
        shell([[x,b*.86,t*1.02],[x+.009,b*.86,t*1.02]],'hull',drive,12)
      }
    }
    if (support) {
      // Insider carries two smaller transfer tanks over its broad side floats.
      shell([[-.35,b*.28,t*.39,h*.31],[-.27,b*.48,t*.66,h*.35],
        [.07,b*.48,t*.66,h*.35],[.14,b*.09,t*.16,h*.35]],'metal',reach*.67,hero?16:8)
    }
    if (carrier) {
      add(new THREE.BoxGeometry(.26,.064,.026),'dark',-.06,cy,reach+side*b*.94)
      add(new THREE.BoxGeometry(.23,.004,.027),'windows',-.06,cy-.025,reach+side*b*.95)
    }
  }
}
