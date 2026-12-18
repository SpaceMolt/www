import * as THREE from 'three'
import { loft } from './ship-plates'
import type { CinemaHardware } from './hardware'
import type { ShipFamily, ShipAppearance } from './appearance'
import type { CinemaWeaponFamily } from './weapons'
import type { SpecialHullContext } from './ship-recipes'

export function cinemaGunSize(appearance: Pick<ShipAppearance, 'tier'|'hullEmpire'|'family'>): number {
  const small=appearance.family==='fighter'||appearance.family==='scout'
  const tier=Math.max(0,Math.min(5,Number.isFinite(appearance.tier)?appearance.tier:1))
  if(appearance.family==='station') return .04+tier*.002
  return Math.min(.145,(small?.050:.064)*(1.4+tier*.19)*(appearance.hullEmpire==='crimson'?1.18:1))
}

export interface WeaponEnvelope {
  pivot: THREE.Vector3
  normal: THREE.Vector3
  radius: number
  inward: number
}

/** Opposed batteries occupy separate outward half-spaces even where their
 * unrestricted spheres overlap. All other orientations use the full spheres. */
export function weaponEnvelopesSeparate(a: WeaponEnvelope, b: WeaponEnvelope, margin = .006): boolean {
  if (a.pivot.distanceTo(b.pivot) >= a.radius + b.radius + margin) return true
  if (a.normal.dot(b.normal) > -1 + 1e-8) return false
  return a.pivot.clone().sub(b.pivot).dot(a.normal) >= a.inward + b.inward + margin
}

/** Bounded representative external equipment; counts describe a fit, not literal sockets. */
export function buildFittedHardware(profile: CinemaHardware | undefined, family: ShipFamily, c: SpecialHullContext & { deckAt?: (x:number,z:number)=>number; appearance?: ShipAppearance; hullSurface?: (point:THREE.Vector3,outward:THREE.Vector3)=>THREE.Vector3|undefined; beginWeapon?: (family:CinemaWeaponFamily,pivot:THREE.Vector3,muzzle:THREE.Vector3,constructionRoll?:number,normal?:THREE.Vector3)=>void; elevateWeapon?: ()=>void; endWeapon?: ()=>void }) {
  const { add,slab,rounded,rod,h,w,hero }=c
  const known=profile && profile.source!=='unknown'
  const station=family==='station'
  const voidborn=(c.appearance?.hullEmpire??c.appearance?.empire)==='voidborn'
  const legacyCount=family==='fighter'?2:family==='warship'?3:family==='capital'?4:0
  const weapons=known?profile.weapons:(station?{kinetic:4,laser:4,missile:2}:{kinetic:legacyCount}) as Partial<Record<CinemaWeaponFamily,number>>
  // Distant hulls omit all fine equipment: their silhouettes remain a bounded set.
  if(!hero) return
  const entries=Object.entries(weapons).filter(([,count])=>count && count>0) as [CinemaWeaponFamily,number][]
  const size=c.appearance?cinemaGunSize(c.appearance):station?.045:.10
  // Keep the original socket spacing. Compact housings leave the bow and
  // bridge visible. Railguns still need their full acceleration length.
  const caliber = (kind: CinemaWeaponFamily) => station || kind === 'railgun' ? size : size * .76
  // Long barrels need real swept space, not merely a gap between their bases.
  // These conservative component bounds are checked against rendered triangles.
  const radiusOf=(kind:CinemaWeaponFamily)=>size*({railgun:2.13,autocannon:1.78,kinetic:1.75,flak:1.46,plasma:1.48,laser:1.27,beam:1.27,exotic:1.40,disruptor:1.40,torpedo:1.30,missile:1.04,mine:1.02,smartbomb:1.02}[kind])
  // Includes negative-X stocks at 90deg elevation, barrel thickness at 5deg
  // depression, and the traverse-only base's .24s inward depth.
  const inwardOf=(kind:CinemaWeaponFamily)=>size*({railgun:.48,autocannon:.26,kinetic:.26,flak:.26,plasma:.50,laser:.49,beam:.49,exotic:.50,disruptor:.50,torpedo:1.20,missile:.94,mine:.80,smartbomb:.80}[kind])
  const heightOf=(kind:CinemaWeaponFamily)=>kind==='plasma'?.48:kind==='exotic'||kind==='disruptor'?.45:kind==='beam'||kind==='laser'?.42:kind==='mine'||kind==='smartbomb'?.62:.40
  const width=Math.min(.27,Math.max(w+.035,.22)),height=Math.min(.24,Math.max(h+.10,.20))
  const candidates:{point:THREE.Vector3;normal:THREE.Vector3;attachment:THREE.Vector3;sampled?:boolean;surface?:THREE.Vector3}[]=[]
  const candidate=(x:number,y:number,z:number)=>candidates.push({point:new THREE.Vector3(x,y,z),normal:new THREE.Vector3(0,y,z).normalize(),attachment:new THREE.Vector3(0,y,z).normalize()})
  if (c.appearance?.gateOnline !== undefined) {
    // The vertical gate has firing decks on both faces of its annulus.
    for (const radius of [.37, .41, .34]) for (let i = 0; i < 12; i++) for (const side of [1, -1]) {
      const angle = i * Math.PI / 6
      const point = new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, side * .4)
      const normal = new THREE.Vector3(0, 0, side)
      candidates.push({ point, normal, attachment: normal })
    }
  } else if(station && !c.appearance?.mobileHull) {
    // Ring decks provide broad firing hemispheres without borrowing the
    // ship's diagonal sponson normals. Only an actual surface can host a gun.
    for(const radius of [.33,.32,.34]) for(let i=0;i<24;i++) for(const side of [1,-1]) {
      const angle=i*Math.PI/12
      candidates.push({point:new THREE.Vector3(Math.cos(angle)*radius,side*.4,Math.sin(angle)*radius),normal:new THREE.Vector3(0,side,0),attachment:new THREE.Vector3(0,side,0)})
    }
  } else {
  if(c.appearance?.recipe==='shard') {
    candidate(.20,.285,0)
    candidate(-.20,.285,0)
  }
  // Prefer broadly usable dorsal positions for each represented mechanism.
  // Additional batteries use the actual outward normal of their hull surface.
  const reach=size>.12?.318:Math.max(w*.8,.17)
  const dorsalHeight=size>.12?Math.max(h+.16,.31):Math.max(height,.22)
  candidate(.32,dorsalHeight,0)
  candidate(-.32,dorsalHeight,reach)
  candidate(-.32,dorsalHeight,-reach)
  candidate(-.32,-.32,0)
  candidate(.32,-.32,0)
  // Alternating upper/lower sponsons spread large batteries around the hull.
  // The tetrahedral ordering fits four huge independent mounts before extras.
  for(const [x,y,z] of [[.32,height,width],[.32,-height,-width],[-.32,height,-width],[-.32,-height,width]]) candidate(x,y,z)
  for(const x of [.29,-.29,0,.13,-.13]) for(const [y,z] of [[height,0],[0,width],[-height,0],[0,-width],[height,width],[-height,-width],[height,-width],[-height,width]]) candidate(x,y,z)
  }
  const placed:{kind:CinemaWeaponFamily;pivot:THREE.Vector3;normal:THREE.Vector3;surface:THREE.Vector3;attachment:THREE.Vector3;radius:number;inward:number}[]=[]
  const place=(kind:CinemaWeaponFamily,dorsalOnly=false)=>{
    const radius=radiusOf(kind)
    for(const candidate of candidates) {
      const {normal,attachment}=candidate,pivot=candidate.point.clone()
      // Fixed-base side gimbals can roll their barrel width inward. Reserve a
      // full sphere instead of applying the deck bearing's elevation-only cap.
      const inward=Math.abs(normal.y)<1e-8&&Math.abs(normal.z)>1-1e-8?radius:inwardOf(kind)
      if(dorsalOnly&&normal.y<.999) continue
      if(!candidate.sampled) {
        candidate.surface=c.hullSurface?.(pivot,attachment)??(normal.y>.999?new THREE.Vector3(pivot.x,c.deckAt?.(pivot.x,pivot.z)??h,pivot.z):undefined)
        candidate.sampled=true
      }
      const surface=candidate.surface
      if(!surface||!Number.isFinite(surface.lengthSq())) continue
      const clearance=caliber(kind)*.26+.012
      pivot.copy(surface).addScaledVector(normal,clearance)
      if(pivot.length()+radius>.775) continue
      if(placed.some(other=>!weaponEnvelopesSeparate({pivot,normal,radius,inward},other))) continue
      placed.push({kind,pivot,normal,surface,attachment,radius,inward})
      return true
    }
    return false
  }
  // Represent loadout mechanisms first, then fill only genuinely free space with
  // duplicates. Largest mechanisms reserve their positions before small emitters.
  const ordered=entries.slice().sort((a,b)=>radiusOf(b[0])-radiusOf(a[0])||a[0].localeCompare(b[0]))
  const mountLimit=station?12:8
  for(const [kind] of ordered) if(placed.length<mountLimit) { if(!place(kind,true)) place(kind) }
  for(let round=1;round<mountLimit&&placed.length<mountLimit;round++) for(const [kind,count] of ordered) if(round<count&&placed.length<mountLimit) place(kind)
  for(const {kind,pivot,normal,surface} of placed) {
    const s = caliber(kind)
    const barrelHeight=heightOf(kind),x=pivot.x,z=pivot.z,y=pivot.y-s*barrelHeight
    if(c.appearance?.empire==='pirate') {
      // Fixed conversion feet sit outside the rotating bearing. Every part
      // remains inside its existing .70s radius and .022-high seat envelope.
      const orientation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal)
      const fixed=(geometry:THREE.BufferGeometry,material:'dark'|'metal',offset:THREE.Vector3)=>{
        geometry.applyQuaternion(orientation)
        offset.applyQuaternion(orientation).add(surface)
        add(geometry,material,offset.x,offset.y,offset.z)
      }
      fixed(new THREE.BoxGeometry(s*.98,.006,s*.98),'dark',new THREE.Vector3(0,.005,0))
      for(const side of [-1,1]) {
        const gusset=new THREE.BufferGeometry()
        gusset.setAttribute('position',new THREE.Float32BufferAttribute([
          -s*.25,0,-s*.04,s*.25,0,-s*.04,-s*.25,.014,-s*.04,
          -s*.25,0,s*.04,s*.25,0,s*.04,-s*.25,.014,s*.04,
        ],3))
        gusset.setIndex([0,2,1,3,4,5,0,1,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,4])
        gusset.computeVertexNormals()
        fixed(gusset,'metal',new THREE.Vector3(0,.004,side*s*.54))
        for(const fore of [-1,1]) fixed(new THREE.CylinderGeometry(s*.045,s*.045,.004,6),'metal',new THREE.Vector3(fore*s*.43,.016,side*s*.43))
      }
    }
    // Shallow armored bearing sits directly on the mounting face.
    const seat=new THREE.CylinderGeometry(s*.58,s*.70,.022,8)
    seat.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal))
    const seatCenter=surface.clone().addScaledVector(normal,.008)
    add(seat,c.appearance?.empire==='pirate'?'dark':'armor',seatCenter.x,seatCenter.y,seatCenter.z)
    const muzzleLength=kind==='railgun'?2.10:kind==='torpedo'?.92:kind==='missile'?.65:kind==='beam'||kind==='laser'?1.20:kind==='plasma'?1.43:kind==='exotic'||kind==='disruptor'?1.25:kind==='mine'||kind==='smartbomb'?0:kind==='flak'?1.38:1.71
    c.beginWeapon?.(kind,pivot,new THREE.Vector3(x+s*muzzleLength,pivot.y,z),Math.atan2(normal.z,normal.y),normal)
    rod(x,pivot.y-s*.19,z,s*.48,s*.10,'dark',false)
    add(new THREE.TorusGeometry(s*.445,s*.025,5,16),'metal',x,pivot.y-s*.145,z,new THREE.Euler(Math.PI/2,0,0))
    rounded(x,pivot.y-s*.07,z,s*1.10,s*.94,s*.22,'hull')
    // Trunnion cheeks expose the supported elevation joint above the bearing.
    for(const side of [-1,1]) {
      add(new THREE.CylinderGeometry(s*.125,s*.125,s*.03,12),'dark',x+s*.045,pivot.y+s*.015,z+side*s*.455,new THREE.Euler(Math.PI/2,0,0))
      add(new THREE.CylinderGeometry(s*.064,s*.064,s*.006,8),voidborn?'dark':'metal',x+s*.045,pivot.y+s*.015,z+side*s*.467,new THREE.Euler(Math.PI/2,0,0))
      if(c.appearance?.empire==='pirate') {
        // Welded conversion braces fit inside the existing bearing footprint.
        add(new THREE.BoxGeometry(s*.61,s*.035,s*.035),'metal',x,pivot.y-s*.045,z+side*s*.435,new THREE.Euler(0,0,side*.10))
        slab(x-s*.20,pivot.y-s*.075,z+side*s*.405,s*.14,s*.11,s*.10,'dark')
      }
    }
    c.elevateWeapon?.()
    if(kind==='missile'||kind==='torpedo') {
      const torpedo=kind==='torpedo'
      // An armored lip frames the four recessed launch tubes.
      const front = torpedo ? .87 : .60, back = torpedo ? -.75 : -.49
      add(loft([[back*s,.40*s,.21*s],[(back+.14)*s,.54*s,.32*s],
        [(front-.11)*s,.54*s,.32*s],[front*s,.48*s,.30*s]], .55),'armor',x,pivot.y,z)
      slab(x+s*front,pivot.y,z,.012*s,.91*s,.54*s,'dark')
      for (const at of [back+.24, front-.23]) slab(x+at*s,pivot.y,z,.06*s,1.09*s,.646*s,'hull')
      for(const offset of [-1,1]) for(const level of [-1,1]) {
        const tubeZ=z+offset*s*.22, tubeY=pivot.y+level*s*.13
        add(new THREE.RingGeometry(.081*s,.115*s,10),'metal',x+s*(front+.014),tubeY,tubeZ,new THREE.Euler(0,Math.PI/2,0))
      }
    } else if(kind==='beam'||kind==='laser') {
      add(loft([[-.28*s,.17*s,.1*s],[-.09*s,.23*s,.185*s],[.79*s,.23*s,.185*s],
        [1.14*s,.17*s,.153*s]]),'hull',x,pivot.y,z)
      slab(x+s*.45,y+s*.235,z,s*1.32,s*.39,s*.035,'dark')
      // Recess the optical emitter behind a machined rim. A solid glowing end
      // cap reads like a toy barrel rather than an opening in a weapon housing.
      add(new THREE.CircleGeometry(s*.146,16),'dark',x+s*1.168,y+s*.42,z,new THREE.Euler(0,Math.PI/2,0))
      add(new THREE.CircleGeometry(s*.067,12),'glass',x+s*1.172,y+s*.42,z,new THREE.Euler(0,Math.PI/2,0))
      add(new THREE.TorusGeometry(s*.13,s*.027,6,16),'metal',x+s*1.19,y+s*.42,z,new THREE.Euler(0,Math.PI/2,0))
      for(const side of [-1,1]) slab(x+s*.40,y+s*.65,z+side*s*.31,s*.67,s*.09,s*.12,voidborn?'hull':'metal')
      for(const station of [.12,.78]) {
        for(const side of [-1,1]) slab(x+s*station,pivot.y,z+side*s*.23,s*.065,s*.022,s*.35,voidborn?'dark':'metal')
        slab(x+s*station,pivot.y+s*.187,z,s*.065,s*.44,s*.014,voidborn?'dark':'metal')
      }
      slab(x+s*.40,pivot.y+s*.188,z,s*.30,s*.12,s*.008,'dark')
    } else if(kind==='railgun') {
      for(const side of [-1,1]) {
        slab(x+s*.85,y+s*.43,z+side*s*.17,s*2.5,s*.13,s*.17,'metal')
        slab(x+s*.70,y+s*.54,z+side*s*.17,s*1.65,s*.045,.003,'accent')
      }
      for(const station of [.12,.52]) slab(x+s*station,pivot.y-s*.045,z,s*.13,s*.51,s*.09,'dark')
    } else if(kind==='plasma') {
      rod(x+s*.60,y+s*.48,z,s*.25,s*1.65,'dark')
      for(let j=0;j<4;j++) rod(x+s*(.10+j*.30),y+s*.48,z,s*.32,s*.08,'metal')
      rod(x+s*1.41,y+s*.48,z,s*.19,.004,'glass')
    } else if(kind==='exotic'||kind==='disruptor') {
      add(new THREE.TorusGeometry(s*.36,s*.065,6,16),'metal',x+s*.59,y+s*.45,z,new THREE.Euler(0,Math.PI/2,0))
      add(new THREE.OctahedronGeometry(s*.19),'glass',x+s*.59,y+s*.45,z)
      for(const side of [-1,1]) slab(x+s*.55,y+s*.42,z+side*s*.41,s*1.4,s*.13,s*.18,'armor')
    } else if(kind==='mine'||kind==='smartbomb') {
      rod(x,y+s*.45,z,s*.47,s*.26,'armor',false)
      add(new THREE.TorusGeometry(s*.38,s*.05,5,16),'accent',x,y+s*.62,z,new THREE.Euler(Math.PI/2,0,0))
      add(new THREE.SphereGeometry(s*.16,8,6),'glass',x,y+s*.62,z)
    } else {
      const barrels=kind==='autocannon'?4:kind==='flak'?3:2
      // Flattened octagonal receiver, then supported sleeves and open muzzles.
      // Its narrow vertical envelope preserves the low battery's inward cap.
      const receiver=new THREE.CylinderGeometry(s*.33,s*.38,s*.54,8)
      receiver.rotateZ(-Math.PI/2);receiver.scale(1,.45,1)
      add(receiver,'hull',x+s*.20,pivot.y,z)
      slab(x+s*.54,pivot.y,z,s*.105,s*((barrels-1)*.18+.17),s*.19,'dark')
      for(let j=0;j<barrels;j++) {
        const offset=(j-(barrels-1)/2)*s*.18
        rod(x+s*.78,y+s*.40,z+offset,s*.065,s*(kind==='flak'?1.0:1.72),'metal')
        rod(x+s*.45,pivot.y,z+offset,s*.083,s*.20,'dark')
        rod(x+s*.95,pivot.y,z+offset,s*.075,s*.20,'metal')
        const end=kind==='flak'?1.38:1.71
        add(new THREE.CylinderGeometry(s*.083,s*.087,s*.10,12,1,true),'metal',x+s*(end-.06),pivot.y,z+offset,new THREE.Euler(0,0,Math.PI/2))
        add(new THREE.CircleGeometry(s*.070,12),'dark',x+s*(end-.075),pivot.y,z+offset,new THREE.Euler(0,Math.PI/2,0))
        add(new THREE.RingGeometry(s*.062,s*.089,12),'dark',x+s*(end-.009),pivot.y,z+offset,new THREE.Euler(0,Math.PI/2,0))
      }
    }
    c.endWeapon?.()
  }
  if(!known) return
  for(let i=0;i<Math.min(profile.cargo,4);i++) {
    const side=i%2?-1:1,x=-.20+Math.floor(i/2)*.33
    rounded(x,-h*.12,side*w*.99,.26,w*.48,h*.94,'armor')
    for(const band of [-1,1]) rounded(x+band*.075,-h*.12,side*w*.99,.012,w*.50,h*.97,'metal')
  }
  for(let i=0;i<Math.min(profile.mining+profile.salvage,4);i++) {
    const side=i%2?-1:1,x=.12-Math.floor(i/2)*.30,z=side*w*.86
    slab(x,-h*.14,side*w*.70,.10,w*.45,.025,'dark')
    slab(x,-h*.14,z,.14,.045,.038,'hull')
    rod(x+.10,-h*.14,z,.012,.22,'metal')
    if(i<profile.mining) rod(x+.23,-h*.14,z,.017,.018,'glass')
    else for(const claw of [-1,1]) slab(x+.22,-h*.14,z+claw*.017,.08,.009,.025,'metal')
  }
  for(let i=0;i<Math.min(profile.sensor,3);i++) {
    const x=-.32+i*.08,z=(i%2?1:-1)*w*.46
    const deck=c.deckAt?.(x,z)??h
    if(!Number.isFinite(deck)) continue
    const sensorScale=family==='support'?1.4:1
    // The array is a readable functional assembly: a framed aperture on a
    // raked support, beside the receiving dish, rather than a lone thin mast.
    if(i===0) {
      const arrayX=x+.085,arrayZ=z
      const arrayDeck=c.deckAt?.(arrayX,arrayZ)??deck
      if(Number.isFinite(arrayDeck)) {
        rounded(arrayX,arrayDeck+.012,arrayZ,.075,.065,.024,'hull')
        slab(arrayX,arrayDeck+.033,arrayZ,.025,.039,.027,'metal')
        const tilt=new THREE.Euler(0,0,-.30)
        add(new THREE.BoxGeometry(.017,.055,.082),'hull',arrayX,arrayDeck+.059,arrayZ,tilt)
        const origin=new THREE.Vector3(arrayX,arrayDeck+.059,arrayZ)
        const aperture=new THREE.Vector3(.0095,0,0).applyEuler(tilt).add(origin)
        add(new THREE.BoxGeometry(.003,.042,.068),'dark',aperture.x,aperture.y,aperture.z,tilt)
        for(const row of [-1,0,1]) for(const column of [-1,1]) {
          const tile=new THREE.Vector3(.0118,row*.012,column*.017).applyEuler(tilt).add(origin)
          add(new THREE.BoxGeometry(.001,.007,.021),'metal',tile.x,tile.y,tile.z,tilt)
        }
      }
    }
    rounded(x,deck+.011,z,.046,.044,.020,'dark')
    rounded(x,deck+.031,z,.021,.024,.030,'metal')
    // Two compact phased-array tiles share a pedestal with a genuinely concave
    // reflector. The thick lathed shell has an open mouth and an inward face.
    for(const side of [-1,1]) {
      slab(x+side*.015,deck+.028,z-.012,.016,.012,.033,'hull')
      slab(x+side*.015,deck+.029,z-.0185,.010,.002,.023,'dark')
      for(const row of [-1,1]) slab(x+side*.015,deck+.029+row*.006,z-.0197,.006,.001,.002,'metal')
    }
    const dish=new THREE.LatheGeometry([
      new THREE.Vector2(.025,.010),new THREE.Vector2(.019,.0058),new THREE.Vector2(.011,.002),new THREE.Vector2(0,0),
      new THREE.Vector2(0,-.003),new THREE.Vector2(.011,-.001),new THREE.Vector2(.019,.0028),new THREE.Vector2(.025,.007),new THREE.Vector2(.025,.010),
    ],16)
    dish.scale(sensorScale,sensorScale,sensorScale)
    add(dish,'metal',x,deck+.052,z)
    add(new THREE.TorusGeometry(.0235*sensorScale,.0015,4,16),'dark',x,deck+.052+.009*sensorScale,z,new THREE.Euler(Math.PI/2,0,0))
    rod(x,deck+.057,z,.0025,.011,'dark',false)
  }
  for(let i=0;i<Math.min(profile.defense,6);i++) {
    const side=i%2?-1:1,x=-.26+Math.floor(i/2)*.22
    const deck=c.deckAt?.(x,side*w*.74)??h
    if(!Number.isFinite(deck)) continue
    slab(x,deck+.008,side*w*.74,.15,.043,.024,'armor')
    slab(x,deck+.022,side*w*.74,.06,.026,.005,'glass')
  }
  for(let i=0;i<Math.min(profile.utility,6);i++) {
    const x=-.35+Math.floor(i/2)*.14,z=(i%2?1:-1)*w*.60
    const deck=c.deckAt?.(x,z)??h
    if(!Number.isFinite(deck)) continue
    rounded(x,deck+.009,z,.08,.035,.026,i%3?'hull':'metal')
    slab(x,deck+.023,z,.057,.017,.004,'dark')
  }
}
