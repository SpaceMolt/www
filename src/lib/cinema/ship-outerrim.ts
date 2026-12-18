import * as THREE from 'three'
import type { ShipAppearance } from './appearance'
import { loft, roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext } from './ship-recipes'

/** Repaired pressure drums, an exposed drive frame and a low armored cab. */
export function buildRimHull({ family, recipe, design }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h, rod, slab } = c
  const small = family === 'fighter' || family === 'scout' || family === 'drone'
  const cargo = family === 'industrial'
  const carrier = family === 'carrier'
  const tanker = recipe === 'last_drop'
  const hauler = hero && design === 'frankenhauler'
  const crate = hero && (design === 'long_haul' || design === 'spit_and_prayer')
  const dog = hero && design === 'junkyard_dog'
  const dart = hero && design === 'get_off_my_lawn'
  const b = w * (dart ? .54 : small ? .42 : hauler ? .51 : cargo ? .61 : .78)
  const t = small ? b*(dart ? 1.08 : .86) : h*(crate ? .74 : 1.04)
  const pipe = (from: THREE.Vector3, to: THREE.Vector3, radius: number) => {
    const axis = to.clone().sub(from), p = from.clone().lerp(to,.5)
    const bar = new THREE.CylinderGeometry(radius,radius,axis.length(),6)
    bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
    add(bar,'metal',p.x,p.y,p.z)
  }
  const clamp = (x:number, y:number, z:number, r:number, thickness:number) =>
    add(new THREE.TorusGeometry(r,thickness,5,16),'metal',x,y,z,new THREE.Euler(0,Math.PI/2,0))

  // Salvage paint is assigned per part. Narrow gaps expose the dark liner
  // under the individual sheets, including on the underside and end domes.
  const drum = (sections: Ring[], z: number) => {
    const facets = hero ? 24 : 8
    add(roundLoft(sections, facets), 'hull', 0, 0, z)
    for (let i = 1; i < sections.length; i++) {
      const [start,r0,h0] = sections[i-1], [end,r1] = sections[i]
      for (let j = 0; j < 8; j++) {
        const a = j*Math.PI/4 + (hero && i%2 ? Math.PI/8 : 0)
        const lift = hero && (j+2*i)%5 === 0 ? .007 : .004
        const plate = new THREE.CylinderGeometry(r1+lift,r0+lift,end-start-.003,facets/8,hero ? 3 : 1,true,a,.77)
        // Fold each sheet into the liner at both ends of the pressure drum.
        if (hero) {
          const p = plate.attributes.position
          const half = (end-start-.003)/2
          for (let k=0;k<p.count;k++) {
            const row = Math.floor(k/(facets/8+1))
            const y = row < 2 ? half : -half
            const inset = row === 0 || row === 3
            const r = (y>0 ? r1 : r0) + (inset ? -.005 : lift)
            const scale = r/Math.hypot(p.getX(k),p.getZ(k))
            p.setXYZ(k,p.getX(k)*scale,inset ? y : y*.95,p.getZ(k)*scale)
          }
          plate.computeVertexNormals()
        }
        plate.rotateZ(-Math.PI/2).scale(1,h0/r0,1)
        add(plate, (i+j)%4 ? 'armor' : 'hull', (start+end)/2,0,z)
        // Raised overlapping straps sit tangential to the tapered drum. Place
        // their rivets along a generator, keeping a constant radial offset.
        if (hero && (i+j)%3===0) {
          const at = (fraction:number) => {
            const r = THREE.MathUtils.lerp(r0,r1,fraction)+lift
            return new THREE.Vector3(THREE.MathUtils.lerp(start,end,fraction), -r*Math.sin(a)*h0/r0,z+r*Math.cos(a))
          }
          pipe(at(.04),at(.96),.0025)
          for(const f of [.16,.84]){
            const p=at(f)
            add(new THREE.IcosahedronGeometry(.004),'metal',p.x,p.y,p.z)
          }
        }
      }
    }
  }

  if (tanker) {
    // Last Drop's tank fills the entire midship section.
    drum([[-.29,.10,.10],[-.24,.174,.174],[-.13,.21,.21],[.01,.22,.22],
      [.18,.22,.22],[.28,.19,.19],[.35,.12,.12],[.37,.07,.07]],0)
    rod(-.285,0,0,.17,.045,'dark')
    rod(.405,0,0,.082,.15,'hull')
    if(hero){
      // Last Drop's hemispherical tank ends in a skirt of pump feed lines.
      clamp(-.241,0,0,.179,.006)
      clamp(.282,0,0,.193,.005)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        const inlet=new THREE.Vector3(-.238,.177*Math.sin(a),.177*Math.cos(a))
        const outlet=new THREE.Vector3(-.33,.117*Math.sin(a),.117*Math.cos(a))
        pipe(inlet,outlet,.007)
        const cap=new THREE.BoxGeometry(.064,.009,.032)
        cap.translate(0,.076,0).rotateX(a)
        add(cap,i%3?'armor':'metal',.424)
      }
    }
  } else {
    const nose = dart ? .38 : small ? .47 : .40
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
    if(hero){
      // Armored tug cab, separate sill, wraparound windscreen and two
      // longitudinal seam strips. Get Off My Lawn has a taller, blunt cockpit.
      const glass = dart ? .115 : .056
      add(loft([[.286,b*.56,t*.17,t*.64],[.366,b*.64,t*.26,t*.65],
        [.467,b*.47,t*.16,t*.44],[.491,b*.4,t*.12,t*.31]],.7),'hull')
      add(loft([[.336,b*.536,glass*.51,t*.81],[.395,b*.548,glass*.45,t*.692],
        [.47,b*.343,glass*.18,t*.58]],.65),'glass')
      add(loft([[.299,b*.44,.009,t*.85+glass*.48],[.38,b*.597,.011,t*.71+glass*.46],
        [.411,b*.548,.006,t*.675+glass*.42]],.6),'armor')
      for(const side of [-1,1]){
        pipe(new THREE.Vector3(.406,t*.675+glass*.42,side*b*.195),
          new THREE.Vector3(.47,t*.50,side*b*.154),.004)
        slab(.503,-t*.047,side*b*.36,.014,.008,t*.41,'metal')
        slab(.511,-t*.047,side*b*.36,.003,.004,t*.18,'windows')
        add(loft([[.202,b*.174,t*.16,0,side*b*.87],[.304,b*.198,t*.25,0,side*b*.8],
          [.425,b*.087,t*.14,0,side*b*.57]]),'hull')
        for(const x of [.218,.247,.276]){
          const rib=new THREE.BoxGeometry(.009,t*.23,.022)
          rib.rotateZ(-.19)
          add(rib,'metal',x,0,side*b*1.013)
        }
      }
    }
    if(small)for(const side of [-1,1]){
      const reach=side*w*(dog?1.29:dart ? .76 : 1.02)
      // Bent wings join the patched side pods to the pressure tube.
      add(loft([[-.32,b*.27,t*.27,0,side*b*.77],[-.22,b*.72,t*.36,0,reach*.644],
        [.004,b*.633,t*.14,-t*.22,reach*.649],[.20,b*.25,t*.095,-t*.24,side*b*.77]]),'armor')
      add(loft([[-.283,b*.19,t*.21],[-.192,b*.332,t*.33],[.007,b*.271,t*.263],
        [.072,b*.16,t*.16]]),'hull',0,-t*.17,reach*.85)
      if(hero){
        const z=reach*.85
        for(const x of [-.201,-.14,-.037])slab(x,-t*.18,z,.024,b*.652,t*.685,'metal')
        slab(-.079,t*.11,z,.082,b*.44,t*.15,'armor')
        for(let i=0;i<4;i++)slab(-.108+i*.018,t*.19,z,.009,b*.35,.006,'dark')
        if(dog){
          // Junkyard Dog stacks a second pair of housings over the tail.
          const rail=side*b*.81
          add(loft([[-.441,b*.19,t*.25,t*.51],[-.375,b*.38,t*.33,t*.694],
            [-.157,b*.363,t*.31,t*.691],[-.109,b*.25,t*.25,t*.63]]),'armor',0,0,rail)
          slab(-.111,t*.63,rail,.012,b*.43,t*.32,'dark')
          for(let i=0;i<6;i++)slab(-.31+i*.024,t*.997,rail,.014,b*.44,.01,'metal')
          pipe(new THREE.Vector3(-.268,t*.54,rail),new THREE.Vector3(-.152,t*.16,z),.011)
        }
      }
    }
    if (cargo || carrier) for (const side of [-1,1]) {
      const z = side*w*(hauler?1.19:.88)
      if(!hauler)slab(-.04,0,z*.76,.42,w*.76,t*.66,'dark')
      if (design === 'here_to_stay') {
        for(const up of [-1,1]) {
          const y=up*t*.54
          add(roundLoft([[-.46,.068,.068,y],[-.36,.083,.083,y],[-.055,.079,.079,y],[.021,.064,.064,y]],hero?16:8),'armor',0,0,z)
          rod(.022,y,z,.062,.01,'dark')
          if (hero) {
            clamp(.016,y,z,.063,.005)
            for (let j=0;j<7;j++) {
              const angle=j*Math.PI/6
              const plate=new THREE.BoxGeometry(.104,.044,.006)
              plate.translate(0,0,side*.079).rotateX(angle*side)
              add(plate,j%3?'hull':'armor',-.252,y,z)
            }
            for(const x of [-.34,-.18,-.074]) clamp(x,y,z,.083,.004)
          }
          for(const x of [-.35,-.19,-.072]) rod(x,y,z,.093,.022,'metal')
        }
      } else if (hauler){
        // Frankenhauler's three salvaged hulls share a skeletal cradle.
        drum([[-.447,.051,.051],[-.363,.076,.076],[-.211,.069,.069],
          [.13,.063,.063],[.239,.057,.057],[.353,.031,.031]],z)
        for(const x of [-.299,.117]){
          for(const up of [-1,1]){
            const anchor=new THREE.Vector3(x,t*.36*up,side*b*.73)
            pipe(anchor,new THREE.Vector3(x,.039*up,z),.01)
            pipe(anchor,new THREE.Vector3(x+.069,-.039*up,z),.006)
          }
          clamp(x,0,z,x<0?.077:.068,.009)
        }
        rod(-.454,0,z,.048,.056,'metal')
        rod(-.485,0,z,.039,.01,'dark')
      }else if(crate){
        // Flush intermodal lockers and patched diagonal corner caps.
        for(let j=0;j<4;j++){
          const x=-.284+j*.157
          add(loft([[x-.077,.076,t*.85],[x-.068,.081,t*.89],[x+.068,.081,t*.89],[x+.077,.076,t*.85]],.75),'armor',0,0,z*.74)
          slab(x,t*.89,z*.74,.123,.088,.007,'hull')
          slab(x,0,z*.74+side*.081,.118,.007,t*.86,'hull')
          for(const edge of [-1,1]){
            slab(x+edge*.062,0,z*.74+side*.084,.009,.009,t*.96,'metal')
            slab(x+edge*.062,t*.896,z*.74,.009,.10,.008,'metal')
          }
        }
      }else if (cargo) {
        drum([[-.37,b*.38,b*.38],[-.27,b*.56,b*.56],[-.07,b*.56,b*.56],
          [.13,b*.53,b*.53],[.27,b*.44,b*.44],[.32,b*.22,b*.22]],z)
      } else {
        slab(-.09,-.007,z,.58,.05,t*1.24,'dark')
        for (const up of [-1,1]) slab(-.09,up*t*.61,z,.62,.086,t*.25,'armor')
        for (const x of [-.36,-.17,.015,.20]) slab(x,0,z+side*.026,.019,.018,t*1.05,'metal')
        if(hero){
          for(let j=0;j<3;j++){
            const x=-.263+j*.185
            slab(x,-t*.465,z+side*.048,.151,.068,.009,'metal')
            slab(x,t*.425,z+side*.027,.133,.007,.006,'windows')
            for(const end of [-1,1])pipe(new THREE.Vector3(x+end*.078,t*.32,z),
              new THREE.Vector3(x+end*.05,-t*.463,z+side*.073),.005)
          }
        }
      }
    }
    if (hero) for (const side of [-1,1]) {
      for (const dy of [-1,1]) rod(-.075,dy*t*.49,side*b*.84,.006,.45,'metal')
      for (const x of [-.23,-.09,.12]) slab(x,-t*.14,side*b*.96,.09,.019,t*.56,'hull')
    }
  }

  const deck = tanker ? .197 : t
  if(hero && !tanker && !small){
    // Stepped industrial bridge and a braced signal mast.
    add(loft([[-.357,b*.277,t*.209,t*.786],[-.295,b*.644,t*.25,t*.868],
      [-.177,b*.521,t*.23,t*.926],[-.05,b*.312,t*.18,t*.903]]),'hull')
    slab(-.278,t*1.14,0,.089,b*.834,.028,'armor')
    for(let i=0;i<4;i++)slab(-.316+i*.021,t*1.14+.014,0,.011,b*.595,.005,'metal')
    for(const side of [-1,1]){
      const mount=new THREE.Vector3(-.274,t*1.14,side*b*.305)
      const tip=mount.clone().add(new THREE.Vector3(-.015,side === 1 ? .103 : .074,0))
      pipe(mount,tip,.003)
      pipe(tip,new THREE.Vector3(-.195,t+.043,side*b*.25),.0015)
      slab(tip.x,tip.y,tip.z,.006,.006,.007,'windows')
      if(family==='capital'||family==='warship'){
        // Hells Bells and Bad Idea nest the flanking motors in deep skirts.
        const wide=design === 'bad_idea' ? 1.1 : .89
        add(loft([[-.453,b*.27,t*.36,0,side*b*.71],[-.364,b*.411,t*.651,0,side*b*.752],
          [-.186,b*.354,t*.551,0,side*b*wide],[-.094,b*.21,t*.323,0,side*b*.88]]),'armor')
        for(let i=0;i<4;i++)slab(-.322+i*.044,-t*.12,side*b*(1.09+(wide-.75)*i*.206),.033,.031,t*.398,'hull')
        add(loft([[.013,b*.15,t*.3],[.079,b*.231,t*.36],[.231,b*.167,t*.21]]),'hull',0,0,side*b*.885)
        for(const up of [-1,1])pipe(new THREE.Vector3(-.245,up*t*.24,side*b*1.016),
          new THREE.Vector3(.091,up*t*.217,side*b*1.051),.007)
      }
    }
  }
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
    if (hero){
      for (const x of [-.426,-.355,-.313]) rod(x,y,z,radius*1.80,.012,'metal')
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4
        const line=new THREE.BoxGeometry(.081,radius*.124,radius*.26)
        line.translate(0,radius*1.606,0).rotateX(angle)
        add(line,i%3?'metal':'dark',-.427,y,z)
      }
    }
    engine(-.472,y,z,radius)
  }
  if (tanker) {
    // A high center drive and two outboard bells surround the pump housing.
    rod(-.37,.118,0,.092,.22,'dark')
    rod(-.38,.118,0,.099,.06,'metal')
    engine(-.47,.118,0,radius)
  } else if (!twin) engine(-.47,radius*.95,0,radius)
}
