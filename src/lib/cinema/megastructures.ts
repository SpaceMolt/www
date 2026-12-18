import * as THREE from 'three'
import { seeded, TAU } from '../battle/poi/paint'

type Point = [number, number, number]

// Use the tactical illustrations' dimensions before tilting each structure
// into the scene. Facets with the same finish share one buffer on the way
// into the landmark batch, including the thousands of individual mirrors.
export function buildMegastructure(id: string, add: (geometry: THREE.BufferGeometry, color: number, light?: number, reflective?: boolean) => void): void {
  const random = seeded(id)
  const { sin, cos } = Math
  const steel = 0x596579, night = 0x121927, brass = 0xc6ab76, frost = 0xbadfff, mint = 0x66ffcf
  // Separate silver finishes from stone, ore, instruments and the stars.
  const silver = [0xe1ebf5, 0xbecfe5, 0xffdbbc, 0xd3b7ae, 0x879ab3]
  const mirror = (tone: number) => silver[tone > .7 ? 0 : tone > .23 ? 1 : tone < -.67 ? 2 : tone < -.26 ? 3 : 4]
  const groups = new Map<number, number[]>()
  const face = (color: number, a: Point, b: Point, c: Point, d?: Point) => {
    let vertices = groups.get(color)
    if (!vertices) groups.set(color, vertices = [])
    vertices.push(...a, ...b, ...c)
    if (d) vertices.push(...a, ...c, ...d)
  }
  let pitch = 0, yaw = 0, roll = 0, span = 560
  const put = (geometry: THREE.BufferGeometry, color: number, light = 0) => {
    geometry.rotateX(pitch).rotateY(yaw).rotateZ(roll).scale(1/span, 1/span, 1/span)
    add(geometry, color, light, silver.includes(color))
  }
  const box = (p: Point, w: number, h: number, d: number, color: number, angle = 0, light = 0) =>
    put(new THREE.BoxGeometry(w,h,d).rotateZ(angle).translate(...p), color, light)
  const polar = (a: number, r: number, z = 0): Point => [r*cos(a), r*sin(a), z]
  const ring = (r: number, w: number, z: number, color: number, light = 0, count = 64) =>
    put(new THREE.RingGeometry(r, r+w, count).translate(0,0,z), color, light)
  const chip = (p: Point, r: number, color: number) => {
    const [x,y,z] = p
    const a: Point = [x-r,y,z], b: Point = [x+r,y+r*.32,z-r*.28], c: Point = [x+r*.19,y+r,z], d: Point = [x,y-r*.65,z+r*.72]
    face(color,a,b,c)
    face(color,a,d,b)
    face(night,a,c,d)
    face(steel,b,d,c)
  }
  const block = (a: number, b: number, r: number, w: number, z: number, h: number, top: number, side: number) => {
    const u = polar(a,r,z), v = polar(b,r,z), p = polar(a,r+w,z), q = polar(b,r+w,z)
    const U = polar(a,r,z-h), V = polar(b,r,z-h), P = polar(a,r+w,z-h), Q = polar(b,r+w,z-h)
    face(top,u,p,q,v)
    face(side,p,P,Q,q)
    face(night,u,v,V,U)
    face(night,U,V,Q,P)
    face(steel,u,U,P,p)
    face(steel,v,q,Q,V)
  }

  // A broken, mottled photosphere with prominences above its limb. These
  // are the actual stars flanking the structures in the tactical drawings.
  const plasma = [0xd73816,0xf45117,0xff6716,0xff8223,0xff9c34,0xffb656,0xffcc77]
  const star = ([x,y,z]: Point, radius: number, giant = false) => {
    const sphere = new THREE.IcosahedronGeometry(radius, giant ? 15 : 3)
    sphere.translate(x,y,z)
    const pos = sphere.getAttribute('position')
    const p = (i: number): Point => [pos.getX(i),pos.getY(i),pos.getZ(i)]
    for (let i=0;i<pos.count;i+=3) {
      const u = (pos.getX(i)-x)/radius, v = (pos.getY(i)-y)/radius
      const heat = 4.3 - 2.9*(u*u+v*v) + sin(8*u+cos(7*v)) + (random()-.5)*2.2
      const color = plasma[Math.max(0,Math.min(6,Math.floor(heat)))]
      face(giant ? color : random()<.5 ? frost : 0xf6ffff,p(i),p(i+1),p(i+2))
    }
    sphere.dispose()
    for (let j=0;j<105;j++) {
      const a = random()*TAU, peak = 1+random()**4*.38
      const rim = (angle: number, r: number): Point => [x+cos(angle)*r*radius,y+sin(angle)*r*radius,z]
      face(giant ? plasma[2] : frost,rim(a,.96),rim(a+.06,.96),rim(a+.15,peak))
    }
  }

  if (id === 'the_spindle') {
    // Six stone courses around a tapered, fluted spike. The upper course
    // stops partway through a cut, exposing the spectral instrument sockets.
    pitch = -1.30
    roll = -.28
    span = 740
    star([-199,212,81],17)
    // A starburst at Whitecap's glare, with two long diffraction spikes.
    for (let i=0;i<16;i++) {
      const a = i*TAU/16, extent = i%4 ? 21+random()*14 : i%8 ? 42 : 66
      face(frost,[-200,212,80],[-198,212,83],[-199+cos(a)*extent,212,81+sin(a)*extent])
    }
    put(new THREE.CylinderGeometry(.8,41,634,21).rotateX(Math.PI/2), steel)
    const shaft = (a: number,z: number) => polar(a,1.4+(317-z)*.065,z)
    for (let i=0; i<32; i++) {
      const a = TAU*i/32
      face(i%3 ? 0x343444 : 0xbab5ad,shaft(a,-317),shaft(a+.11,-317),shaft(a+.06,317))
      for (let j=0;j<17;j++) {
        const z = random()*558-317, u = z+random()*66
        face(i%3 ? night : 0xe7d6b1,shaft(a,z),shaft(a+.047,z),shaft(a+.031,u),shaft(a,u))
      }
    }
    for (const [j,r] of [187,149,113,87,67,52].entries()) {
      const z = [-170,-36,63,139,195,241][j]
      for (let i=0; i<34; i++) {
        if (j===5 && i>20 && i<32) continue
        const a = TAU*i/34, b = TAU*(i+.955)/34
        const radius = r*(1+.019*random())
        const stone = [0xd3c9b3,0xbfbcb4,0xaba491,0xa3a3a8][Math.floor(random()*4)]
        block(a,b,r*.49,radius-r*.49,z,r*.19,stone,0x5c5355)
        // Recessed cuts under each cap and chipped rims graduated in depth.
        const side = (t: number,h: number) => polar(a+(b-a)*t,radius+1.6,z-h*r)
        face(0x877c71,side(0,.025),side(1,.025),side(1,.146),side(0,.146))
        face(0xe8ddc5,side(0,0),side(1,0),side(1,.014),side(0,.014))
        face(steel,side(0,.158),side(1,.158),side(1,.172),side(0,.172))
        for (let k=0;k<10-j;k++) {
          const t = random()*.79+.05, h = .036+random()*.1, d = .01+.12*random()**3
          face(night,side(t,h),side(t+d,h),side(t+d*.34,h+.019))
          face(brass,side(t,h),side(t+d,h),side(t,h-.006))
        }
        for (const k of [.57,.59,.88,.90,.98]) {
          const inner = r*k
          face(k===.57 || k===.88 ? night : 0xf6deb4,polar(a,inner,z+.7),polar(a,inner+1.6,z+.7),polar(b,inner+1.6,z+.7),polar(b,inner,z+.7))
        }
        for (let k=0;k<8;k++) {
          const m = a+.02+random()*.13, edge = r*(.64+random()*.24)
          face(k%2 ? 0x625752 : 0xf6deb4,polar(m,edge,z+.7),polar(m+.014,edge,z+.7),polar(m,edge+random()*r*.1,z+.7))
        }
        if (j===5) {
          face(frost,polar(a,34,z+1),polar(a,38,z+1),polar(b,38,z+1),polar(b,34,z+1))
          face(frost,side(0,.068),side(1,.068),side(1,.11),side(0,.11))
        }
      }
      // A darker material scatters away from the crumbling lower rings.
      for (let i=0; i<108; i++) {
        const a = random()*TAU
        chip(polar(a,r*(1.05+.71*random()**2),z+random()*37-24),.4+7*random()**5,i%3 ? steel : 0xd6cbae)
      }
    }
    const spectrum = [0x62ddff,0xb3a1ff,0xe789ed,0xfe8082,0xffdd88,mint]
    for (let i=0;i<6;i++) {
      const p = polar(4.08+i*.31,37+i*4,251-i*5)
      face(spectrum[i],polar(3.86,34,242),polar(3.86,39,242),p)
      put(new THREE.CylinderGeometry(5,5,10,9).rotateX(Math.PI/2).translate(...p),i%3 ? silver[0] : night)
      put(new THREE.CylinderGeometry(6,6,2,9).rotateX(Math.PI/2).translate(p[0],p[1],p[2]+6),spectrum[i],.7)
    }
  } else if (id === 'the_array') {
    yaw = -.39
    roll = .22
    for (let i=0;i<36;i++) {
      const a = TAU*i/36
      block(a,a+.162,159,18,-10,22,0x416063,night)
      box(polar(a+.08,169,-8),2,26,2,i%3 ? mint : brass,a+.08,.65)
      for (let j=0;j<3;j++) box(polar(a+.05*j,179,-12),12,2,4,j ? steel : brass,a+.05*j)
    }
    for (const r of [106,120,134,148]) ring(r,1.35,-11,0x639e94,.5)
    // Three cut brass keystones interlock with the chevron courses.
    for (let i=0;i<3;i++) {
      const a = TAU*i/3
      const at = (x: number, y: number, z: number): Point => [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z]
      const crown = at(4,232,18), foot = at(0,63,27), ridge = at(5,165,70)
      for (const s of [-1,1]) {
        const shoulder = at(s*45,166,16), heel = at(s*28,108,10)
        face(s<0 ? brass : 0x31565c,crown,ridge,shoulder)
        face(s<0 ? 0x79af9a : 0x122932,shoulder,ridge,foot,heel)
        face(night,heel,shoulder,crown,foot)
        face(mint,crown,ridge,at(5+s*2,165,70))
        face(mint,foot,ridge,at(5+s*2,165,70))
        // Incised glyphs follow the bevel from the crown down to the aperture.
        const glyph = (t: number, u: number): Point => [
          ridge[0]*(1-t-u)+foot[0]*t+shoulder[0]*u,
          ridge[1]*(1-t-u)+foot[1]*t+shoulder[1]*u,
          ridge[2]*(1-t-u)+foot[2]*t+shoulder[2]*u+1,
        ]
        for (let j=0;j<7;j++) {
          const t = j*.085, u = .76-t
          face(night,glyph(t,.14),glyph(t,u),glyph(t+.058,u-.06),glyph(t+.058,.14))
          face(j%3 ? brass : mint,glyph(t+.03,.21),glyph(t+.03,u-.025),glyph(t+.047,u-.046),glyph(t+.047,.21))
        }
      }
      box(at(0,-106,9),259,78,34,0x21414a,a)
      for (const [y,c] of [[-141,steel],[-87,brass],[-69,mint]]) box(at(0,y,28),250,3,4,c,a,.52)
      for (let j=-5;j<=5;j++) {
        const x = j*22
        for (const s of [-1,1]) {
          box(at(x,-111+s*11,28),17,23,6,night,a+s*.33)
          box(at(x-5,-111+s*11,32),2,23,2,j%3 ? brass : mint,a+s*.33,.54)
        }
        box(at(x,-78,28),12,6,4,night,a)
      }
    }
    ring(43,2,18,mint,.9)
    for (let i=0;i<6;i++) {
      const a = i*TAU/6
      face([0xcffff1,mint,0x196260,0x418377,0x53b09e,0xa5ffe1][i],polar(a,33,16),polar(a+TAU/6,33,16),[7,7,56])
      box(polar(a,46,16),34,1.4,2,mint,a,.78)
    }
    // Nested gimbals keep the bright suspended crystal clear of its frame.
    for (let i=0;i<3;i++) {
      const a = TAU*i/3
      put(new THREE.TorusGeometry(49+i*3,1.16,5,42).rotateY(.75).rotateZ(a).translate(0,0,19),0x71eacd,.6)
    }
    put(new THREE.IcosahedronGeometry(7,1).translate(7,7,57),0xcefffa,1)
    for (let i=0;i<7;i++) {
      const a = TAU*i/7+.31
      box(polar(a,200),46,1,1,0xbaa0f0,a,.4)
      for (const s of [-1,1]) {
        const tip = polar(a+.11*s,239), ridge = polar(a+.05*s,228,12)
        face(0x824adb,polar(a,213),tip,polar(a+.025*s,232),polar(a,236))
        face(0xd494ff,polar(a,213),tip,ridge)
        face(0x482e79,tip,polar(a,235),ridge)
        face(frost,polar(a,213),ridge,polar(a+.04*s,227,12))
      }
      put(new THREE.IcosahedronGeometry(3.5).translate(...polar(a,218,9)),0xe2bcff,1)
    }
  } else if (id === 'empty_berth') {
    yaw = .84
    roll = -.21
    for (let i=0;i<30;i++) block(i*TAU/30,(i+.97)*TAU/30,61,40,-130,23,mirror(cos(i*.47)),steel)
    for (let j=0;j<6;j++) {
      const p = (u: number, v: number, offset = 0): Point => {
        const angle = j*TAU/6 + u*.58
        const r = 76+145*sin(u*2.48)-52*u+offset
        const width = v*(24+23*sin(u*3.45)-14*u)
        return [r*cos(angle)-width*sin(angle),r*sin(angle)+width*cos(angle),u*270-130]
      }
      for (let i=0;i<14;i++) {
        const t = i/14, u = (i+.986)/14
        for (const s of [-1,1]) {
          face(mirror(cos(j+t*5)*s),p(t,0,16),p(u,0,16),p(u,s),p(t,s))
          face(steel,p(t,s),p(u,s),p(u,s,-16),p(t,s,-16))
          face(mirror(cos(j+t*3)*s*.81),p(t,s,-16),p(u,s,-16),p(u,0,-16),p(t,0,-16))
          face(frost,p(t,0,16),p(u,0,16),p(u,s*.05,16),p(t,s*.05,16))
          // Long scuffs on the inner surfaces run out toward the open end.
          for (const v of [.26,.52,.73,.86]) {
            face(v===.52 ? frost : steel,p(t,s*v,-16.6),p(u,s*v,-16.6),p(u,s*(v+.015),-16.6),p(t,s*(v+.035),-16.6))
            face(night,p(t,s*v,17-v*16),p(u,s*v,17-v*16),p(u,s*(v+.034),16.5-v*16),p(t,s*(v+.034),16.5-v*16))
          }
          if (i%3===1) face(brass,p(t,s,-14),p(t,s,0),p(t+.008,s,0),p(t+.008,s,-14))
          if (i===13) face(steel,p(u,0,16),p(u,s,0),p(u,s,-16),p(u,0,-16))
        }
      }
    }
  } else if (id === 'the_peel') {
    pitch = .19
    roll = .36
    // Entire slices are missing inside the spherical cage.
    const radius = (y: number) => Math.sqrt(Math.max(0,178**2-y*y))
    for (const j of [8,6,5,3,2,1]) {
      const y = 177-j*40
      put(new THREE.CylinderGeometry(radius(y),radius(y-33),33,36).translate(0,y-16.5,0),0xa85d3f,.15)
      for (const k of [.23,.51,.78,.95]) put(new THREE.RingGeometry(radius(y)*k,radius(y)*k+2,32)
        .rotateX(-Math.PI/2).translate(0,y+.5,0),k>.9 ? 0xffcb84 : 0xc8875f,.36)
    }
    // Partly drawn iron hangs like wires between the cut layers and the cage.
    for (let i=0;i<93;i++) {
      const a = random()*TAU, y = [137,97,57,-23,-63,-143][i%6]
      const near = radius(y), far = 218*Math.sqrt(1-(y/232)**2)
      const wire = (t: number, dy: number): Point => {
        const u = a+.049*sin(t*Math.PI), r = near+(far-near)*t
        return [r*cos(u),y+dy-6*sin(t*Math.PI),r*sin(u)]
      }
      for (let k=0;k<4;k++) {
        const t = k/4, u = t+.25
        face(i%4 ? brass : 0xffbb68,wire(t,0),wire(u,0),wire(u,.91),wire(t,.91))
      }
    }
    const cage = (a: number,y: number): Point => {
      const r = 218*Math.sqrt(1-(y/232)**2)
      return [r*cos(a),y,r*sin(a)]
    }
    for (let i=0;i<36;i++) {
      const a = TAU*i/36, b = a+.171
      for (let j=-4;j<=4;j++) {
        const y = j*52
        face(mirror(sin(4*a+j)),cage(a,y-3),cage(b,y-3),cage(b,y+3),cage(a,y+3))
        if (j<4) face(mirror(cos(4*a+j*.7)),cage(a,y),cage(a+.022,y),cage(a+.022,y+52),cage(a,y+52))
      }
    }
  } else if (id === 'the_kerf') {
    // A clean cut through Half Dust, with loading mouths across the hot face.
    yaw = -1.12
    roll = -.22
    put(new THREE.SphereGeometry(215,52,26,Math.PI,Math.PI),0x874f44)
    for (let i=0;i<27;i++) {
      const r = i*8
      const iron = [0x6a3535,0x823732,0xad442d,0xe55e26,0xffb43c]
      ring(r+.01,8,0,iron[Math.min(4,Math.floor(4.8*random()**2+1.6*(1-i/27)))],.56)
    }
    for (const r of [47,114,174,213]) ring(r,1.8,1,0xffad62,.92)
    for (let row=-5;row<=5;row++) {
      const y = row*33
      for (let col=-4;col<=4;col++) {
        const x = col*41
        if (x*x+y*y>185**2) continue
        face(0x48151c,[x-16,y-7,2],[x+16,y-7,2],[x+16,y+7,2],[x-16,y+7,2])
        face(night,[x-14,y-5,3],[x+14,y-5,3],[x+14,y+5,3],[x-14,y+5,3])
        face(0xffbb68,[x-12,y-6,4],[x+12,y-6,4],[x+12,y-4,4],[x-12,y-4,4])
      }
    }
    // The mirror hull spreads its plates to collect red grit.
    for (let i=0;i<14;i++) {
      const x = i*5.3, z = 45+i*6.7
      box([x,34,z],76,3,47,i%3 ? 0x703931 : silver[0],.22)
      if (i%3) box([x,34,z+3],68,3,46,0x652a21,.22)
    }
    for (let i=0;i<750;i++) {
      const a = random()*TAU, r = random()*213
      face(i%5 ? 0x773121 : 0xffbb68,polar(a,r,.6),polar(a+.01+random()*.14,r,.6),polar(a+.07,r+2,.6))
    }
  } else if (id === 'combed_ring') {
    pitch = -1.19
    roll = .30
    star([0,0,0],21)
    for (let j=0;j<28;j++) {
      const r = 128+j*4.3
      ring(r,3.3,0,[0x67473e,brass,0x8b6051,0xcf9060][j%4],.23,96)
    }
    for (let i=0;i<860;i++) chip(polar(random()*TAU,124+random()*130,random()*17-8),.6+random()**5*4,brass)
  } else if (id === 'sorting_ground') {
    roll = -.39
    pitch = -.22
    for (let j=0;j<3;j++) {
      const size = [1.8,5,13][j]
      for (let i=0;i<1100/(j+1);i++) {
        const y = (j-1)*90+(random()-.5)*58
        chip([random()*500-250,y,random()*115-57],size*(.79+random()*.42),[0xbb9874,0x896052,0x666b7b][j])
      }
    }
  } else if (id === 'smelt_line') {
    // Five rows of equal beads foreshorten into a cooling trail.
    const bead = new THREE.IcosahedronGeometry(1)
    const points = bead.getAttribute('position')
    for (let i=0;i<37;i++) {
      const t = .895**i
      for (let j=-2;j<=2;j++) {
        const r = 25*t, x = -210+408*t-1.26*j*r, y = 132-108*t-105*t*t-1.8*j*r
        const p = (k: number): Point => [x+r*points.getX(k), y+r*points.getY(k), r*points.getZ(k)+240*t-120]
        const color = [0x332b33,0x592c28,0x8e3224,0xb6351b,0xe44b26][Math.floor(t*4)]
        for (let k=0;k<points.count;k+=3) face(points.getY(k)>.7 && points.getZ(k)>.1 ? brass : color,p(k),p(k+1),p(k+2))
      }
    }
    bead.dispose()
  } else if (id === 'the_weld') {
    const p = (t: number, w: number, z=0): Point => {
      const a = 3.28*t-1.43
      return [(-205+342*cos(a)+136*t)+w*cos(a), 162*sin(a)-18+w*sin(a),320*t-160+z]
    }
    roll = -.19
    for (let i=0;i<160;i++) {
      const t = i/160, u = t+.00625, f = 1+t*t*8
      for (const s of [-1,1]) {
        const width = s*(1.5+random()*2.3)*f
        face(mirror(-random()),p(t,0),p(t,width),p(u,width),p(u,0))
        face(0xffbb68,p(t,0,1),p(t,s*f*.42,1),p(u,s*f*.42,1),p(u,0,1))
        face(mirror(random()*2-1),p(t,width),p(u,width),p(t,width*1.4,random()*f*2))
        for (let j=0;j<3;j++) chip(p(t,width*(1+random()**3*2),random()*36-18),.5+random()*f*.51,brass)
      }
    }
  } else if (id === 'terminus_zero') {
    yaw = .87
    roll = -.44
    // Splinters trace the shattered fold. The aperture stays open to the sky.
    for (let i=0;i<9;i++) {
      const a = TAU*i/9+.3*random()
      let tip = polar(a,70,random()*13)
      for (let j=0;j<7;j++) {
        const r = 90+23*j, t = a+random()*.22, q = polar(t,r,random()*91-36)
        const side = polar(t+.06+random()*.39,r+random()*25,random()*72-38)
        face(mirror(random()*1.32-.31),tip,q,side)
        face(frost,tip,q,polar(t+.024,r,q[2]))
        tip = q
      }
    }
    // Interrupted light tracks preserve the distortion inside the fold.
    for (let i=0;i<380;i++) {
      const a = random()*TAU, r = 215*Math.sqrt(random()), z = 53*random()-33
      const sweep = .14+.61*random()
      const p = (t: number,w: number): Point => {
        const angle = a+sweep*t
        return [(r+w)*cos(angle)+13*sin(angle*3),(r+w)*sin(angle),z+14*sin(angle*4)]
      }
      for (let k=0;k<6;k++) {
        const t = k/6, u = (k+1)/6
        face(i%9 ? 0x5578ab : frost,p(t,0),p(u,0),p(u,1.3*sin(Math.PI*u)+.11),p(t,1.3*sin(Math.PI*t)+.11))
      }
    }
    for (let i=0;i<780;i++) {
      const a = random()*TAU, r = 39+random()*207, z = random()*72-36
      face(i%5 ? 0x699ae7 : frost,polar(a,r,z),polar(a+.008+random()**3*.15,r+1,z),polar(a+.018,r-1-random()**6*18,z+1))
    }
  } else if (id === 'blood_arena') {
    pitch = -1.18
    roll = -.14
    for (const [r,z,h,c] of [[103,-72,36,night],[160,-43,29,0x962e33],[201,1,44,steel],[209,16,15,0xab2b34]]) {
      put(new THREE.CylinderGeometry(r,r,h,48).rotateX(Math.PI/2).translate(0,0,z-h/2),c)
    }
    put(new THREE.CircleGeometry(183,64).translate(0,0,17),night)
    for (let j=0;j<10;j++) ring(96+j*9,3,18+j*2,j%3 ? 0xa94238 : 0xff9166,.6)
    // Spectator galleries rise in broken, lamp-lined terraces. Taller
    // buttresses carry the floodlight panels above the crimson fascia.
    for (let k=0;k<8;k++) {
      const r = 101+10*k, z = 19+2*k
      for (let j=0;j<64;j++) {
        const a = j*TAU/64
        block(a,a+.089,r,6,z,4,j%8 ? 0x4e3141 : steel,night)
        for (let i=0;i<3;i++) {
          const u = a+i*.031
          face(random()<.32 ? 0xffbb68 : 0xba503d,polar(u,r,z+.9),polar(u+.013,r,z+.9),
            polar(u+.013,r+2.5,z+.9),polar(u,r+2.5,z+.9))
        }
      }
    }
    for (let j=0;j<24;j++) {
      const a = TAU*j/24, h = j%3 ? 44 : 92
      block(a,a+.234,183,26,43,28,0x932031,night)
      box(polar(a,198,24+h/2),18,26,h,0x602632,a)
      box(polar(a,197,28+h),22,29,10,night,a)
      box(polar(a,197,35+h),18,25,4,0xff6941,a,.88)
      box(polar(a,198,49),23,33,11,steel,a)
      if (!(j%3)) {
        block(a-.126,a+.126,178,28,h+47,15,steel,night)
        for (let i=-3;i<=3;i++) {
          const t = a+.031*i
          box(polar(t,191,h+55),21,3,3,0xffd8aa,t,1)
          box(polar(t,177,h+40),3,3,9,0xffffff,t,1)
        }
      }
      box(polar(a,199,-29),10,42,8,0xff8a54,a,.73)
    }
  } else if (id === 'processing_nodes') {
    roll = -.32
    for (const side of [-1,1]) {
      for (let i=-4;i<=4;i++) {
        const x = 28*i, y = side*(202-Math.abs(i)*18)
        const tip: Point = [x,y+side*18,5]
        for (const edge of [-1,1]) {
          const corner: Point = [x+edge*13,y,0]
          face(edge>0 ? 0x322563 : 0x7157bd,[x,0,26],[x+edge*13,0,0],corner,[x,y,24])
          face(edge>0 ? 0x895bd6 : frost,corner,tip,[x,y,24])
        }
        for (let j=0;j<28;j++) {
          const v = y*random()
          face(j%4 ? 0x9870e2 : mint,[x-8,v,21],[x-5,v,21],[x-5,v+3,21],[x-8,v+3,21])
        }
      }
      for (let i=-1;i<=1;i++) {
        const x = 134*side
        put(new THREE.OctahedronGeometry(1).scale(20,177,21).rotateZ(i*.38).translate(x,0,4),i ? 0x785ac1 : 0xb17ae6,.33)
      }
    }
    put(new THREE.OctahedronGeometry(1).scale(206,59,38).translate(0,0,27),0x5c369e)
    for (const s of [-1,1]) {
      for (const y of [21,41,54]) {
        const p: Point = [0,y*s,69], q: Point = [123,y*s*.86,44]
        for (const side of [-1,1]) {
          q[0] = 123*side
          face(0xa385ff,p,q,[q[0],q[1]+3,44],[0,p[1]+3,69])
          face(frost,q,[192*side,s*(y*1.7),24],[q[0],q[1]+3,44])
        }
      }
    }
    put(new THREE.IcosahedronGeometry(22,1).translate(0,0,66),mint,.87)
  } else if (id === 'founders_wreck') {
    pitch = -.44
    roll = .36
    for (const side of [-1,1]) {
      const at = (x: number, y: number, z: number): Point => [side*x,y+side*(20-.09*x),z]
      const green = 0x36675d
      box(at(137,0,0),207,104,70,green,-.09)
      box(at(137,0,37),212,111,8,0xe7dbab,-.09)
      for (let i=0;i<3;i++) {
        const x = 66+68*i
        box(at(x,0,55),62,84,28,i%2 ? night : green,-.09)
        box(at(x+22,0,71),8,84,5,brass,-.09)
      }
      for (const y of [-77,77]) {
        put(new THREE.CylinderGeometry(24,24,166,12).rotateZ(1.48).translate(...at(123,y,1)),brass)
        for (let i=0;i<5;i++) put(new THREE.CylinderGeometry(26,26,8,12).rotateZ(1.48).translate(...at(54+34*i,y,1)),green)
      }
      for (let j=0;j<49;j++) box(at(30,random()*96-48,random()*65-32),random()*48+13,3,4,j%2 ? steel : brass,random()-.5)
    }
    for (let i=0;i<176;i++) chip([random()*128-64,random()*304-152,random()*56-28],1+random()**4*9,brass)
  } else if (id === 'old_survey_station') {
    pitch = -.84
    roll = -.61
    for (let i=4;i<18;i++) {
      const a = i*TAU/24, b = a+.247
      block(a,b,128,33,19,49,i%2 ? steel : brass,0x555261)
      box(polar(a+.12,145,22),16,21,7,night,a+.12)
      if (i%4===0) {
        box(polar(a,78),128,15,16,steel,a)
        box(polar(a,183),58,17,21,brass,a)
        for (const s of [-1,1]) box(polar(a+s*.093,204),27,9,25,steel,a)
      }
    }
    put(new THREE.CylinderGeometry(37,48,99,14).rotateX(Math.PI/2),steel)
    put(new THREE.ConeGeometry(38,21,16,1,true).rotateX(-Math.PI/2).translate(0,0,64),brass)
    box([0,0,96],4,4,104,steel)
    put(new THREE.IcosahedronGeometry(8,1).translate(0,0,149),0xffae4e,1)
    for (const edge of [4,18]) {
      for (let i=0;i<110;i++) chip(polar(edge*TAU/24+random()-.5,116+random()*104,random()*32-16),1+random()**3*9,steel)
    }
  } else if (id === 'shielded_data_cache') {
    roll = .25
    put(new THREE.DodecahedronGeometry(1,1).scale(213,117,173).translate(0,-90,-70),0x635651)
    for (let i=0;i<7;i++) {
      put(new THREE.IcosahedronGeometry(1,1).scale(128-9*i,80-7*i,37).translate(0,38,i*12),i%2 ? 0x539c99 : night)
    }
    for (let i=0;i<17;i++) box([0,38,113-i],2,73,3,steel,i*.185)
    put(new THREE.RingGeometry(19,24,32).translate(0,38,119),mint,.95)
    put(new THREE.CircleGeometry(19,24).translate(0,38,120),night)
    for (let i=0;i<180;i++) chip([random()*460-230,random()*98-51,random()*104+21],2+random()**3*24,steel)
  } else if (id === 'the_threshold' || id === 'the_funnel') {
    const funnel = id === 'the_funnel'
    yaw = funnel ? 1.05 : -.28
    pitch = funnel ? 0 : .13
    roll = funnel ? .26 : -.19
    span = funnel ? 650 : 702
    const tiers = funnel ? 7 : 12, sectors = funnel ? 37 : 48
    const point = (a: number, t: number, extra = 0) => polar(a,(funnel ? 208-190*t : 236-151*t)+extra,155-310*t)
    // Slightly different tilts break the reflected sky into narrow courses.
    for (let i=0;i<sectors;i++) {
      const a = TAU*i/sectors, b = a+TAU*.989/sectors
      for (let j=0;j<tiers;j++) {
        const t = j/tiers, u = (j+.977)/tiers
        const lit = cos(a*3+j*.63)+.64*sin(a*7-j*.35)+random()*.48
        const warm = lit<-.32
        const high = lit>.86 || warm
        const glint = warm ? 0xffab71 : frost
        const tint = mirror(lit)
        const base = warm ? silver[3] : silver[4]
        const offset = -random()*3, cant = (random()-.5)*3.6
        const v = t+(u-t)*(.21+.48*random()), w = v+.13*(u-t)
        const A = point(a,t,offset), B = point(b,t,offset+cant), C = point(b,u,offset+cant), D = point(a,u,offset)
        const E = point(a,v,offset-1), F = point(b,w,offset-1+cant)
        face(high && t<.6 ? tint : base,A,B,F,E)
        face(t<.63 ? base : silver[4],E,F,C,D)
        face(high && t<.53 ? glint : t<.74 ? tint : base,E,F,point(b,w+.007,offset-1+cant),point(a,v+.003,offset-1))
        face(t<.63 ? steel : base,C,D,point(a,u-.004,offset),point(b,u-.004,offset))
        // Polished ribs across each fourth bay, with a second glint
        // that tapers to a needle when seen from across the throat.
        if (i%4===1) {
          face(steel,A,D,point(a+.014,u,offset-3),point(a+.014,t,offset-3))
          face(high ? glint : tint,A,D,point(a+.004,u,offset-2),point(a+.004,t,offset-2))
        }
        if (high && t<.76) face(tint,point(a,v+.016,offset-1),point(b,w+.018,offset-1),point(b,w+.02,offset-1))
      }
      // Broken concentric catches recede from the mouth to the last iris.
      for (const t of [.05,.23,.49,.76,.95]) {
        const r = (funnel ? 208-190*t : 236-151*t)
        const z = 155-310*t
        block(a,b,r-7,9,z,4,steel,night)
        if (i%5!==1) face(i%4 ? 0x799aca : frost,polar(a,r-7,z+.6),polar(a,r-5,z+.6),polar(b,r-5,z+.6),polar(b,r-7,z+.6))
      }
      const r = funnel ? 205 : 231
      const gap = !funnel && [3,4,16,17,25,34,39,45].includes(i)
      // Tie open spans together with cross-braced rails. Intact sections
      // project forward in groups of four, creating a crenellated profile.
      if (!gap) {
        const h = i%4 ? 164 : 176, width = i%4 ? 21 : 30
        block(a,b,r,width,h,h-137,mirror(sin(a*3)),0x364967)
        block(a+.011,b-.011,r+5,width-10,h+2,3,night,steel)
        for (let j=0;j<5;j++) {
          const angle = a+.012+.021*j
          face(j===0 ? 0xe6eafa : steel,polar(angle,r+6,h+3),polar(angle+.009,r+6,h+3),
            polar(angle+.009,r+width-6,h+3),polar(angle,r+width-6,h+3))
        }
      }
      for (const edge of [r,r+21]) block(a,b,edge,2.5,166,10,i%5 ? 0xa9bad1 : frost,steel)
      if (gap) {
        face(steel,polar(a,r,163),polar(a,r+4,163),polar(b,r+23,163),polar(b,r+19,163))
        face(frost,polar(b,r,164),polar(b,r+2,164),polar(a,r+23,164),polar(a,r+21,164))
      }
    }
    if (funnel) {
      for (let i=0;i<11;i++) {
        const size = 18-i*.74
        box([0,0,-183-21*i],size,size,size,silver[1],.16)
      }
    } else {
      // Gloaming hangs outside the aperture. Only the far starfield shows
      // through the empty throat. Leave the two Monoliths unlit.
      star([-349,-253,-182],62,true)
      for (const [x,y,r] of [[-223,-75,42],[-288,-37,19]]) {
        put(new THREE.BoxGeometry(r,r,r).rotateY(-.42).rotateX(.25).rotateZ(.53).translate(x,y,202),silver[0],.16)
        for (let k=-3;k<=3;k++) {
          for (const a of [0,Math.PI/2]) {
            put(new THREE.BoxGeometry(r,.9,.9).translate(0,k*r/8,r*.51).rotateZ(a)
              .rotateY(-.42).rotateX(.25).rotateZ(.53).translate(x,y,202),night)
          }
        }
      }
      // The last course loses entire panels to the void beyond the gate.
      for (let i=0;i<72;i++) {
        const a = TAU*i/72
        const reach = 27+random()*42
        const r = 86-random()*9
        face(0x273346,polar(a,85,-155),polar(a+.078,85,-155),polar(a+.075,r,-155-reach),polar(a,r,-155-reach))
        face(i%5 ? steel : frost,polar(a,r,-155-reach),polar(a+.087,r,-155-reach),polar(a,r,-153-reach))
      }
      for (let i=0;i<350;i++) {
        const a = random()*TAU, r = 255+random()**2*81, z = 161-random()*142
        const arc = .006+random()**4*.061
        const d = 2+random()**4*12
        face(mirror(cos(a*3)+random()-.5),polar(a,r,z),polar(a+arc,r-d*.4,z+3),polar(a+arc*.7,r+d*.65,z))
        face(i%4 ? 0x42587a : frost,polar(a,r,z),polar(a+arc*.7,r+d*.65,z),polar(a+arc*.21,r+d*.51,z-3))
      }
    }

  }

  for (const [color, vertices] of groups) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    geometry.computeVertexNormals()
    const glowing = [mint,frost,...plasma,0xf6ffff,0xffbb68,0xffab71].includes(color)
    put(geometry,color,glowing ? .94 : .14)
  }
}
