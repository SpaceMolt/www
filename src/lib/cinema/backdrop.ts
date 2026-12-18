import * as THREE from 'three'
import type { Poi } from '@/components/play/panels/systemMapBodies'
import { backdropScene, drawPoiScene } from '../battle/poiScenes'
import { earthLandMask } from '../battle/poi/planets'
import { seeded, surface } from '../battle/poi/paint'
import type { CinemaFilm } from './types'

// One small, repeating noise tile supplies both the sky and the planet. The
// hardware filter replaces eight sine hashes per octave of the old sky.
const noise = `
  uniform sampler2D field;
  float grain(vec2 p) {
    vec2 f = fract(p);
    return texture2D(field, (floor(p) + f*f*(3.-2.*f) + .5) / 256.).r - .5;
  }
  float clouds(vec2 p) {
    return grain(p)*.65 + grain(p.yx*2.05)*.35 + grain(p*4.17)*.18 +
           grain(p.yx*8.51)*.10 + grain(p*17.23)*.06;
  }
`
const vertexShader = `
  varying vec3 local;
  void main() {
    local = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`

// Match the tactical viewer's atmospheric colors and special cases. An older
// record with no public location still gets a distant, unnamed world.
export function cinemaWorld(poi?: Poi) {
  const id = poi?.id
  const kind = poi?.type === 'moon' ? 'moon' : poi?.class ?? 'terran'
  const ring = id === 'saturn' || id === 'uranus' || (kind === 'ice_giant' && id !== 'neptune')
  if (id === 'earth') return { style: 'EARTH', tint: 0x498fff, ring }
  if (id === 'saturn') return { style: 'GIANT', tint: 0xe6be88, ring }
  if (id === 'uranus') return { style: 'GIANT', tint: 0x6cdaba, ring }
  if (id === 'jupiter') return { style: 'GIANT', tint: 0xe49257, ring }
  if (id === 'krynn_prime') return { style: 'ROCK', tint: 0xd64038, ring }
  switch (kind) {
    case 'jovian': return { style: 'GIANT', tint: 0xb698bb, ring }
    case 'ice_giant': return { style: 'GIANT', tint: 0x247ddd, ring }
    case 'hothouse': return { style: 'GIANT', tint: 0xffa63c, ring }
    case 'lava_world': return { style: 'MAGMA', tint: 0xff490d, ring }
    case 'arid': case 'scorched': return { style: 'ROCK', tint: 0xe07843, ring }
    case 'moon': return { style: 'ROCK', tint: 0x8794a7, ring }
    case 'glacial': case 'tundra': case 'ice_world': return { style: 'ROCK', tint: 0x76acc8, ring }
    case 'oceanic': return { style: 'OCEAN', tint: 0x21b1dd, ring }
    default: return { style: 'TERRAN', tint: 0x498fff, ring }
  }
}

const planetShader = `
  ${noise}
  varying vec3 local;
  uniform vec3 tint;
  uniform float radius;
  #ifdef EARTH
    uniform sampler2D coast;
  #endif
  void main() {
    vec3 n = normalize(local);
    vec3 eye = normalize(vec3(0.,0.,1.) - radius*n);
    vec3 sun = normalize(vec3(-.83,.45,.19));
    float light = dot(n,sun);
    vec2 uv = n.xy*(1.26-.26*n.z);
    float relief = clouds(uv*4.);
    float detail = clouds(uv*37. + relief);
    vec3 albedo, emission = vec3(0.);
    #ifdef GIANT
      // Differential winds roll bands into a vortex below the equator.
      vec2 v = (uv - vec2(-.29,-.18))*vec2(1.,1.9);
      float spin = 3.6*exp(-dot(v,v)*15.);
      float lat = uv.y + (sin(spin)*v.x + (cos(spin)-1.)*v.y)*.52 + .038*relief + .012*detail;
      float stream = clouds(vec2(uv.x*4.,lat*43.+relief));
      float band = clouds(vec2(lat*9.,17.)) + .17*sin(32.*lat) + .22*stream;
      albedo = mix(tint*.25, tint+vec3(.22,.25,.26),smoothstep(-.45,.45,band));
      albedo += .10*stream + .09*detail;
      albedo *= 1.-.5*(1.-smoothstep(.08,.16,length(v)+.05*detail));
    #elif defined(ROCK) || defined(MAGMA)
      float h = relief+.34*detail+.08*grain(uv*376.);
      albedo = tint*max(.12,.52+h*1.45);
      // Basin rims catch light on one side and cast a short inner shadow.
      vec2 cell = uv*6.;
      vec2 center = floor(cell);
      vec2 pit = fract(cell)-.5-vec2(grain(center),grain(center.yx))*.37;
      float r = length(pit) - (.18+.26*grain(center+3.)+.029*detail);
      float lip = exp(-abs(r)*22.)*(pit.x-.55*pit.y);
      albedo *= clamp(.86+3.6*lip-.6*smoothstep(.0,.12,-r),.22,1.46);
      #ifdef MAGMA
        albedo = vec3(.067,.049,.042) * max(.1,.7+h);
        emission = tint*(smoothstep(.22,.45,h)+.8*exp(-abs(h+.08)*77.));
      #endif
    #else
      float elevation = relief + .24*detail;
      #ifdef OCEAN
        elevation -= .28;
      #endif
      #ifdef EARTH
        // The same post-Exodus Atlantic coast as the tactical replay.
        float lat = degrees(asin(clamp(.985*n.y+.173*n.z,-1.,1.)));
        float lon = 12.+degrees(atan(n.x,.985*n.z-.173*n.y));
        vec2 sampleAt = vec2(380.,270.)+vec2(lon,-lat)*3.+detail*5.;
        float land = texture2D(coast,sampleAt/vec2(760.,540.)).r;
        elevation = .45 - abs(abs(lat+relief*9.)-25.)*.021;
      #else
        float land = smoothstep(.05,.065,elevation);
      #endif
      vec3 water = tint*(.08+.21*smoothstep(-.26,.06,elevation));
      float glint = max(0.,dot(n,normalize(eye+sun)));
      water += vec3(.24,.33,.39)*pow(glint,76.);
      vec3 earth = mix(vec3(.056,.12,.074),vec3(.52,.36,.21),smoothstep(.05,.48,elevation));
      albedo = mix(water,earth*(.8+detail),land);
      #ifndef EARTH
        albedo = mix(albedo,vec3(.72,.82,.91),smoothstep(.77,.96,abs(n.y)+.23*relief));
      #endif
      vec2 wind = uv*vec2(6.,11.) + vec2(1.9*relief,1.5*detail);
      float cover = smoothstep(.035,.42,clouds(wind)+.19*detail)*.81;
      albedo = mix(albedo,vec3(.76,.84,.9),cover);
    #endif
    float rim = 1. - clamp(dot(n,eye),0.,1.);
    float atmosphere = smoothstep(-.22,.77,light)*(pow(rim,3.)*.53 + pow(rim,14.)*.72);
    #ifdef ROCK
      atmosphere *= .20;
    #endif
    vec3 color = max(albedo,vec3(0.))*(.009+.70*max(0.,light));
    gl_FragColor = vec4(color + emission + tint*atmosphere + vec3(.002,.004,.009),1.);
  }
`

function addPlanet(sky: THREE.Group, world: ReturnType<typeof cinemaWorld>, radius: number, field: THREE.Texture, axis: THREE.Vector3, cleanups: (() => void)[]) {
  let coast: THREE.DataTexture | undefined
  if (world.style === 'EARTH') {
    coast = new THREE.DataTexture(new Uint8Array(earthLandMask().buffer),760,540)
    coast.minFilter = coast.magFilter = THREE.LinearFilter
    coast.needsUpdate = true
    cleanups.push(() => coast?.dispose())
  }
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
    vertexShader, fragmentShader: planetShader, defines: { [world.style]: 1 },
    uniforms: { coast: { value: coast }, field: { value: field }, tint: { value: new THREE.Color(world.tint) }, radius: { value: radius } },
  }))
  planet.position.copy(axis).multiplyScalar(4100)
  planet.scale.setScalar(radius*4100)
  planet.lookAt(0, 0, 0)
  planet.rotateZ(.31)
  sky.add(planet)
  if (!world.ring) return

  const ring = new THREE.Mesh(new THREE.RingGeometry(1.13, 1.89, 112), new THREE.ShaderMaterial({
    vertexShader, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    uniforms: { field: { value: field }, tint: { value: new THREE.Color(world.tint) } },
    fragmentShader: `
      ${noise}
      varying vec3 local;
      uniform vec3 tint;
      void main(){
        float r = length(local.xy);
        float band = .58 + .45*grain(vec2(r*26.,.5)) + .38*grain(vec2(r*253.,.5));
        band *= smoothstep(.018,.031,abs(r-1.58)) * smoothstep(1.13,1.25,r) * (1.-smoothstep(1.8,1.89,r));
        float shade = smoothstep(-.85,.35,-local.x);
        gl_FragColor = vec4(mix(tint,vec3(.68),.45)*(.09+.51*shade),band);
      }`,
  }))
  ring.rotation.x = 1.23
  planet.add(ring)
}

// A single instanced belt runs around the whole battle, so reverse shots also
// see debris. The nearest shards are still well outside the flight paths.
function addBelt(sky: THREE.Group, ice: boolean, random: () => number) {
  const rock = new THREE.IcosahedronGeometry(1, 0)
  const points = rock.getAttribute('position')
  // Displace coincident corners together to keep each fragment watertight.
  for (let i = 0; i < points.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(points,i)
    p.multiplyScalar(1+.32*Math.sin(p.x*23+p.y*7+p.z*13))
    points.setXYZ(i,p.x,p.y,p.z)
  }
  rock.computeVertexNormals()
  const rocks = new THREE.InstancedMesh(rock,
    new THREE.MeshLambertMaterial({ flatShading: true, fog: false }), 238)
  const transform = new THREE.Object3D()
  const color = new THREE.Color()
  for (let i = 0; i < rocks.count; i++) {
    const angle = random()*Math.PI*2
    const distance = 1650 + random()*1450
    const size = 4 + 93*random()**8
    transform.position.set(Math.cos(angle)*distance, (random()-.5)*490, Math.sin(angle)*distance)
    transform.rotation.set(random()*6,random()*6,random()*6)
    transform.scale.set(size, size*(ice ? .23 : .64),size*(.56+random()))
    transform.updateMatrix()
    rocks.setMatrixAt(i, transform.matrix)
    rocks.setColorAt(i, color.setHex(ice ? 0x88bdd7 : 0x82716a).multiplyScalar(.12+.49*random()))
  }
  rocks.rotation.z = .24
  rocks.position.y = -320
  sky.add(rocks)
}

// Project distant architecture and phenomena once into a fixed part of the
// sky. A soft perimeter blends the edges of the tactical illustration.
function addLandmark(sky: THREE.Group, poi: Poi, cleanups: (() => void)[]) {
  const ctx = surface(960,540)
  drawPoiScene(ctx,poi,960,540)
  ctx.globalCompositeOperation = 'destination-in'
  for (const [x,y] of [[960,0],[0,540]]) {
    const mask = ctx.createLinearGradient(0,0,x,y)
    mask.addColorStop(0,'transparent')
    mask.addColorStop(.11,'black')
    mask.addColorStop(.89,'black')
    mask.addColorStop(1,'transparent')
    ctx.fillStyle = mask
    ctx.fillRect(0,0,960,540)
  }
  const map = new THREE.CanvasTexture(ctx.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  cleanups.push(() => map.dispose())
  const matte = new THREE.Mesh(new THREE.PlaneGeometry(5440,3060), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, fog: false, opacity: .59,
  }))
  matte.position.set(-20,-230,-3900)
  matte.renderOrder = -1
  sky.add(matte)
}

export function buildBackdrop(film: Pick<CinemaFilm, 'arena' | 'poi' | 'ships'>, random: () => number, cleanups: (() => void)[]) {
  const sky = new THREE.Group()
  const poi = !film.arena && !(film.poi?.type === 'station' && film.ships.some(ship => ship.kind === 'station')) ? film.poi : undefined
  const belt = ['asteroid_belt', 'asteroid', 'ice_field'].includes(poi?.type ?? '')
  const planet = !film.arena && (!poi || belt || poi.type === 'planet' || poi.type === 'moon')
  const world = cinemaWorld(belt ? undefined : poi)
  const radius = !poi || belt ? .211 : world.ring ? .232 : poi.type === 'moon' ? .185 : .31
  const axis = new THREE.Vector3(.31, -.16, -1).normalize()

  // A world keeps the same terrain between battles at the same public POI.
  const terrain = poi ? seeded(poi.id) : random
  const data = new Uint8Array(256*256)
  for (let i = 0; i < data.length; i++) data[i] = terrain()*256
  const field = new THREE.DataTexture(data,256,256,THREE.RedFormat)
  field.wrapS = field.wrapT = THREE.RepeatWrapping
  field.magFilter = THREE.LinearFilter
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.generateMipmaps = field.needsUpdate = true
  cleanups.push(() => field.dispose())

  const shell = new THREE.Mesh(new THREE.SphereGeometry(8500,32,20),new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, vertexShader, defines: { ARENA: film.arena },
    uniforms: {
      field: { value: field }, axis: { value: axis }, radius: { value: radius },
      tint: { value: new THREE.Color(planet ? world.tint : 0) },
    },
    fragmentShader: `
      ${noise}
      varying vec3 local;
      uniform vec3 axis, tint;
      uniform float radius;
      void main() {
        vec3 d = normalize(local);
        vec2 p = (d.xy + d.z*vec2(.41,.57))*vec2(5.,9.);
        float warp = clouds(p);
        float band = d.y + .23*d.x + .06 + warp*.34;
        float wisps = clouds(p*2.7+vec2(warp*2.4,warp*1.7));
        float lane = exp(-abs(band)*4.8);
        float light = max(0.,.41+warp+.80*wisps);
        vec3 dust = mix(vec3(.045,.145,.23),vec3(.28,.095,.042),smoothstep(-.32,.84,d.x+warp));
        vec3 c = vec3(.002,.004,.011) + dust*light*light*lane*.58;
        #ifdef ARENA
        // Two tiers of house lights echo the arena viewer's 56 marquee bulbs
        // and its gold ropes over a crimson floor. No moving spotlights.
        vec3 gold = vec3(1.,.56,.14), red = vec3(.87,.075,.047);
        float a = atan(d.x,-d.z) * 8.91268;
        float level = d.y-.065*d.x;
        float top = abs(level-.251), bottom = abs(level+.275);
        float bulb = length(vec2((fract(a)-.5)*.112,top));
        float flood = length(vec2((fract(a*.25)-.5)*.45,top));
        c = vec3(.009,.006,.012) + mix(red,gold,smoothstep(-.25,.30,level))*light*lane*.059;
        c += gold*(.25*exp(-flood*17.)+.39*exp(-bulb*83.)+1.25*exp(-bulb*275.));
        c += red*(.12*exp(-bottom*21.)+.62*exp(-bottom*355.));
        c += gold*.35*exp(-abs(top-.018)*390.);
        c += red*.23*exp(-abs(bottom-.019)*330.)*step(.08,fract(a*2.));
        #else
        // Atmospheric scattering fades outside the sunlit limb only.
        vec3 offset = d - axis;
        float gap = max(0.,length(offset) - radius*1.016);
        float day = smoothstep(-.07,.26,-offset.x+.52*offset.y);
        c += tint*day*(.27*exp(-gap*146.)+.06*exp(-gap*18.));
        #endif
        gl_FragColor = vec4(c,1.);
      }`,
  }))
  sky.add(shell)
  if (planet) addPlanet(sky,world,radius,field,axis,cleanups)
  else if (poi && backdropScene(poi)) addLandmark(sky,poi,cleanups)
  if (belt) addBelt(sky,poi?.type === 'ice_field',random)
  return sky
}
