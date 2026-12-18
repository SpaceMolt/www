import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { loft, roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext } from './ship-recipes'

/** Repaired pressure drums, an exposed drive frame and a low armored cab. */
export function buildRimHull({ family, recipe }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h, rod, slab } = c
  const small = family === 'fighter' || family === 'scout' || family === 'drone'
  const cargo = family === 'industrial'
  const carrier = family === 'carrier'
  const tanker = recipe === 'last_drop'
  const b = w * (small ? .42 : cargo ? .61 : .78)
  const t = small ? b*.87 : h*1.04

  // Salvage paint is assigned per part. Narrow gaps expose the dark liner
  // under the individual sheets, including on the underside and end domes.
  const drum = (sections: Ring[], z: number) => {
    const facets = hero ? 16 : 8
    add(roundLoft(sections, facets), 'hull', 0, 0, z)
    for (let i = 1; i < sections.length; i++) {
      const [start,r0,h0] = sections[i-1], [end,r1] = sections[i]
      for (let j = 0; j < 8; j++) {
        const a = j*Math.PI/4 + (hero && i%2 ? Math.PI/8 : 0)
        const plate = new THREE.CylinderGeometry(r1+.004,r0+.004,end-start-.003,facets/8,1,true,a,.77)
        plate.rotateZ(-Math.PI/2).scale(1,h0/r0,1)
        add(plate, (i+j)%4 ? 'armor' : 'hull', (start+end)/2,0,z)
      }
    }
  }

  if (tanker) {
    // Last Drop's tank fills the entire midship section.
    drum([[-.29,.10,.10],[-.24,.174,.174],[-.13,.21,.21],[.01,.22,.22],
      [.18,.22,.22],[.28,.19,.19],[.35,.12,.12],[.37,.07,.07]],0)
    rod(-.285,0,0,.17,.045,'dark')
    rod(.405,0,0,.082,.15,'hull')
  } else {
    const nose = small ? .47 : .40
    const sections: Ring[] = [[-.39,b*.86,t*.86],[-.31,b,t],[-.13,b,t],
      [.01,b*.9,t*.9],[.17,b*.93,t*.93],[.32,b*.82,t*.82],[nose,b*.57,t*.57]]
    drum(sections,0)
    // Collars cross the seams where the pressure sections change diameter.
    for (const [x,r,d] of [sections[1],sections[3],sections[5]]) {
      const band = new THREE.CylinderGeometry(r+.009,r+.009,.019,hero?16:8,1,true)
      band.rotateZ(Math.PI/2).scale(1,d/r,1)
      add(band,'dark',x)
    }
    add(loft([[nose-.05,b*.62,t*.66],[nose+.012,b*.61,t*.60],[.504,b*.44,t*.43]],.7),'armor')
    slab(.505,0,0,.009,b*.67,t*.46,'dark')
    if (cargo || carrier) for (const side of [-1,1]) {
      const z = side*w*.88
      slab(-.04,0,z*.76,.42,w*.76,t*.66,'dark')
      if (cargo) {
        drum([[-.37,b*.38,b*.38],[-.27,b*.56,b*.56],[-.07,b*.56,b*.56],
          [.13,b*.53,b*.53],[.27,b*.44,b*.44],[.32,b*.22,b*.22]],z)
      } else {
        slab(-.09,-.007,z,.58,.05,t*1.24,'dark')
        for (const up of [-1,1]) slab(-.09,up*t*.61,z,.62,.086,t*.25,'armor')
        for (const x of [-.36,-.17,.015,.20]) slab(x,0,z+side*.026,.019,.018,t*1.05,'metal')
      }
    }
    if (hero) for (const side of [-1,1]) {
      for (const dy of [-1,1]) rod(-.075,dy*t*.49,side*b*.84,.006,.45,'metal')
      for (const x of [-.23,-.09,.12]) slab(x,-t*.14,side*b*.96,.09,.019,t*.56,'hull')
    }
  }

  const deck = tanker ? .197 : t
  add(loft([[-.28,b*.50,.013],[-.20,b*.56,.041],[-.095,b*.46,.033],[-.05,b*.27,.011]],.58),'hull',0,deck)
  slab(-.153,deck+.034,0,.105,b*.78,.026,'glass')
  slab(-.16,deck+.052,0,.13,b*.97,.013,'armor')
  if (hero && !small) {
    rod(-.21,deck+.091,b*.21,.0025,.08,'metal',false)
    rod(-.19,deck+.078,b*.32,.002,.06,'metal',false)
  }

  if (tanker) {
    slab(-.16,.185,0,.095,.093,.036,'hull')
    rod(.467,0,0,.085,.019,'metal')
    rod(.479,0,0,.064,.014,'dark')
  }
  const radius = tanker ? .060 : small ? .031 : .046
  const twin = small || (cargo && !tanker) || carrier
  const spread = tanker ? .13 : cargo ? w*.65 : b*.56
  for (const side of [-1,1]) {
    const z = side*spread, y = twin ? 0 : -radius*.79
    const length = tanker ? .21 : .26
    rod(-.47+length/2,y,z,radius*1.69,length,'dark')
    rod(-.375,y,z,radius*1.78,.094,'armor')
    if (hero) for (const x of [-.426,-.355,-.313]) rod(x,y,z,radius*1.80,.012,'metal')
    engine(-.472,y,z,radius)
  }
  if (tanker) {
    // A high center drive and two outboard bells surround the pump housing.
    rod(-.37,.118,0,.092,.22,'dark')
    rod(-.38,.118,0,.099,.06,'metal')
    engine(-.47,.118,0,radius)
  } else if (!twin) engine(-.47,radius*.95,0,radius)
}
