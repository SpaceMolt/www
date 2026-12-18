import { createCombatEffects, shockFront } from './combat-effects'
import { createShieldMaterial, repeaterField } from './shield-effects'
import { ordnanceGeometry } from './ordnance'
import { indexSkin, trackShieldBeam, weaponContact, type WeaponSkin } from './weapon-contact'
import { createHullContactProfile, type HullContactProfile } from './hull-contact'
import { cinemaHullWorldSize } from './ship-scale'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildBackdrop } from './backdrop'
import { bakeLandmarkShadow, buildLandmark, gateField } from './landmarks'
import { applyMirror, mirrorProbe } from './mirrors'
import { CinemaAudio } from './audio'
import { buildAudioSchedule, audioCueRange } from './audioSchedule'
import { prioritizeCinemaEffects, selectCinemaPulseCue } from './effectPriority'
import { MISS_FLIGHT, cueRange, cueLifetime, weaponImpactAge } from './playback'
import { sampleCinemaHealth } from './director'
import { buildCinemaCascades, sampleCinemaCascade } from './cascades'
import { buildFleetFormation } from './formation'
import { sampleShipMotion, fleetMotionSpacing, ESCAPE_SPOOL, jumpsAway, type ShipMotionOptions } from './motion'
import { archetypeForShip, isRepeaterHull } from '../battle/shipGlyphs'
import { createBoardingMotionSampler } from './boarding-motion'
import { type CameraBody, type StoryCameraOptions } from './camera'
import { buildShotPlan, samplePlannedCamera, type ShotPlan } from './shot-planner'
import { addHullMarkings } from './hull-markings'
import { buildCameraTakes } from './camera-takes'
import { cinemaRenderSettings, initialCinemaQuality } from './quality'
import { weaponVisual, type WeaponVisualFrame } from './weaponVisuals'
import { boardingVisual } from './boardingVisuals'
import { getWeaponColor, resolveWeaponFamily } from './weapons'
import { createShip } from './ships'
import { createShipWreckage, WRECK_BREAKUP_DELAY } from './ship-wreckage'
import { creatureColors } from './ship-creatures'
import { bakeShipTemplateGeometry } from './ship-template'
import { aimWeaponMount, canAimWeaponMount, weaponMuzzleLocal, assignWeaponCues, type WeaponRig } from './ship-weapons'
import { updateRetrothrusters } from './ship-thrusters'
import { resolveAppearance, type ShipAppearance } from './appearance'
import { resolveStationAppearance } from './station-appearance'
import type { CinemaFilm, CinemaShip, CinemaCue, CinemaShot } from './types'

export type CinemaQuality = 'auto' | 'high' | 'medium' | 'low'
export interface CinemaOptions {
  onTime?: (seconds: number) => void
  onEnd?: () => void
  onError?: (error: string) => void
  onQuality?: (quality: string) => void
  quality?: CinemaQuality
  reducedMotion?: boolean
  muted?: boolean
  volume?: number
}
export interface CinemaController {
  seek: (seconds: number) => void
  setPlaying: (playing: boolean) => void
  setMuted: (muted: boolean) => void
  setVolume: (volume: number) => void
  setQuality: (quality: CinemaQuality) => void
  setReducedMotion: (reduced: boolean) => void
  dispose: () => void
}

function hash(value: string) {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619)
  return h >>> 0
}
function random(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
}
const clamp = THREE.MathUtils.clamp


function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.07, 'rgba(255,255,255,0.95)')
  gradient.addColorStop(0.2, 'rgba(255,255,255,0.3)')
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.06)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

interface Actor {
  ship: CinemaShip
  appearance: ShipAppearance
  model: THREE.Group | null
  weaponSkin?: WeaponSkin
  contactHull?: HullContactProfile
  contactBounds?: THREE.Box3
  shieldScale: THREE.Vector3
  facets?: THREE.BufferGeometry
  position: THREE.Vector3
  rotation: number
  bank: number
  thrust: number
  retroThrust: number
  size: number
  angle: number
  lane: number
  seed: number
  engineMaterials: { material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; intensity: number }[]
}

/** The cinema owns its GPU and audio resources; nothing is shared with the tactical viewer. */
export function mountCinema(canvas: HTMLCanvasElement, film: CinemaFilm, appearances: Record<string, ShipAppearance>, options: CinemaOptions = {}): CinemaController {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
  const cleanups: (() => void)[] = [() => renderer.dispose()]
  try {
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.info.autoReset = false
  const scene = new THREE.Scene()
  cleanups.push(() => {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>()
    scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite) {
        if ('geometry' in object) geometries.add(object.geometry)
        if (object.customDepthMaterial) materials.add(object.customDepthMaterial)
        if (object.customDistanceMaterial) materials.add(object.customDistanceMaterial)
        if (object instanceof THREE.InstancedMesh) object.dispose()
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
      }
    })
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
  })
  scene.background = new THREE.Color(0x02050b)
  scene.fog = new THREE.FogExp2(0x08151f, 0.00010)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 14000)
  const audio = new CinemaAudio()
  cleanups.push(() => audio.dispose())
  audio.setMuted(options.muted ?? true)
  audio.setVolume(options.volume ?? 0.65)
  const sceneTarget = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples)})
  cleanups.push(()=>sceneTarget.dispose())
  const composer = new EffectComposer(renderer)
  cleanups.push(() => { for (const pass of composer.passes) pass.dispose(); composer.dispose() })
  // Resolve scene MSAA once. Bloom blends only into ordinary color targets.
  const scenePass = new TexturePass(sceneTarget.texture)
  // Bound HDR input before the blur pyramid can spread one invalid sample.
  scenePass.material.fragmentShader = `uniform sampler2D tDiffuse; uniform float opacity; varying vec2 vUv;
    float finiteRadiance(float c){return c >= 0.0 ? min(c, 64.0) : 0.0;}
    void main(){vec4 c=texture2D(tDiffuse,vUv);gl_FragColor=vec4(finiteRadiance(c.r),finiteRadiance(c.g),finiteRadiance(c.b),1.0)*opacity;}`
  composer.addPass(scenePass)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.31, 0.38, 1.37)
  composer.addPass(bloom)
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amount: { value: 0.018 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float amount; varying vec2 vUv;
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 p=vUv-.5;
      float vignette=1.-smoothstep(.22,.76,length(p))*.16;
      float grain=fract(sin(dot(vUv*vec2(1920.,1080.)+mod(time,73.),vec2(12.9898,78.233)))*43758.5453)-.5;
      c*=vignette; c+=grain*amount; gl_FragColor=vec4(max(c,vec3(0.)),1.);}`,
  })
  composer.addPass(grade)
  composer.addPass(new OutputPass())

  // Near-white sunlight preserves livery colors. Cool rim light separates the silhouettes.
  scene.add(new THREE.HemisphereLight(0xbacbdc, 0x101119, 1.35))
  const sun = new THREE.DirectionalLight(0xfffaf6, 3.0)
  sun.position.set(-400, 260, 170); scene.add(sun); scene.add(sun.target)
  const sunDirection = sun.position.clone().normalize()
  cleanups.push(()=>sun.shadow.dispose())
  sun.castShadow=true; sun.shadow.bias=-.00004; sun.shadow.normalBias=.045
  sun.shadow.camera.near=10;sun.shadow.camera.far=3000
  const rim = new THREE.DirectionalLight(0x94c9ed, 1.8)
  rim.position.set(150, 80, -300); scene.add(rim)
  const fill = new THREE.DirectionalLight(0xc4ccdd, .45)
  fill.position.set(0, -150, 200); scene.add(fill)
  // A restrained stellar reflection field lets machined metal reveal its
  // roughness and tiny bevels without placing studio scenery in the battle.
  const reflectionScene = new THREE.Scene()
  const reflectionMaterial = new THREE.ShaderMaterial({side:THREE.BackSide,
    vertexShader:'varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 d;void main(){vec3 n=normalize(d);
      float key=pow(max(0.,dot(n,normalize(vec3(-.7,.6,.35)))),24.);
      float rim=pow(max(0.,dot(n,normalize(vec3(.5,.2,-.7)))),8.);
      vec3 c=vec3(.014,.023,.034)+vec3(3.52,3.45,3.38)*key+vec3(.18,.38,.65)*rim;
      // Thin sunward edges and a cool planetary horizon in polished metal.
      float horizon = n.y + .23*n.x;
      c += vec3(.17,.32,.56)*exp(-abs(horizon+.11)*8.);
      c += vec3(1.,1.52,1.94)*exp(-abs(horizon+.07)*90.)*smoothstep(-.62,.3,n.z);
      c += vec3(4.,3.9,3.8)*pow(max(0.,dot(n,normalize(vec3(-.7,.6,.35)))),260.);
      gl_FragColor=vec4(c,1.);}`})
  const reflectionShell = new THREE.Mesh(new THREE.SphereGeometry(10,24,16),reflectionMaterial)
  reflectionScene.add(reflectionShell)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const reflectionMap = pmrem.fromScene(reflectionScene,.025,.1,50)
  scene.environment=reflectionMap.texture; scene.environmentIntensity=.8
  pmrem.dispose();reflectionShell.geometry.dispose();reflectionMaterial.dispose()
  cleanups.push(()=>reflectionMap.dispose())
  const glow = glowTexture()
  cleanups.push(() => glow.dispose())
  const rng = random(film.seed)

  const sky = buildBackdrop(film, rng, cleanups)
  let skyOriented = false
  let landmarkFar = 0
  scene.add(sky)
  const landmark = buildLandmark(film)
  const fieldTime = { value: 0 }
  const reflectedFlash = new THREE.Vector4(0, 0, 0, 0)
  const flashTint = new THREE.Color()
  const reflectionUniforms = {
    reflectedFlash: { value: reflectedFlash }, flashTint: { value: flashTint },
    cinemaReflection: { value: null as THREE.CubeTexture | null },
  }
  if (landmark) {
    scene.add(landmark)
    bakeLandmarkShadow(renderer, landmark)
    if (film.poi?.gate_to_system && film.poi.gate_online) landmark.add(gateField(fieldTime))
  }
  const starPositions = new Float32Array(6000 * 3)
  const starColors = new Float32Array(6000 * 3)
  for (let i = 0; i < 6000; i++) {
    const angle = rng() * Math.PI * 2, y = rng() * 2 - 1, radial = Math.sqrt(1 - y * y), radius = 5000 + rng() * 2500
    starPositions.set([Math.cos(angle) * radial * radius, y * radius, Math.sin(angle) * radial * radius], i * 3)
    const v = 0.3 + rng() * 1.3
    starColors.set([v * (0.7 + rng() * 0.3), v * (0.8 + rng() * 0.2), v], i * 3)
  }
  const starsGeometry = new THREE.BufferGeometry()
  starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
  starsGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3))
  const stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({ size: 3.2, vertexColors: true, transparent: true, opacity: 0.85, sizeAttenuation: true, depthWrite: false }))
  stars.renderOrder = -2
  sky.add(stars)
  if (!film.arena && film.poi?.type !== 'sun') {
    const solar = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd6a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    solar.position.set(-2600, 950, -2100); solar.scale.set(1800, 1800, 1); sky.add(solar)
  }

  const sides = [...new Set(film.ships.map(s => s.sideIndex))]
  const shipRanks = new Map<string, number>()
  const sideCounts = new Map<number, number>()
  for (const ship of film.ships) {
    const key = `${ship.sideIndex}:${ship.playerId}`
    if (!shipRanks.has(key)) { shipRanks.set(key, sideCounts.get(ship.sideIndex) ?? 0); sideCounts.set(ship.sideIndex, (sideCounts.get(ship.sideIndex) ?? 0) + 1) }
  }
  // Hero detail is reserved for participants the director actually follows.
  const featured = new Set(film.shots.flatMap(s => [s.subject, s.target]).filter(Boolean))
  const boardingParticipants = new Set(film.cues.filter(cue=>cue.kind==='boarding').flatMap(cue=>[cue.from,cue.to]).filter(Boolean))
  const priority = [...film.ships].sort((a, b) => Number(boardingParticipants.has(b.id))-Number(boardingParticipants.has(a.id)) || Number(featured.has(b.id)) - Number(featured.has(a.id)))
  const detailed = new Set(priority.slice(0, 28).map(s => s.id))
  let markingMilliseconds = 0
  const fields = new Map<string, THREE.BufferGeometry>()
  cleanups.push(() => { for (const geometry of fields.values()) geometry.dispose() })
  const actors = film.ships.map((ship): Actor => {
    const known = ship.kind==='station' ? resolveStationAppearance(ship.playerId, film.poi, appearances[ship.shipClass]) : appearances[ship.shipClass]
    const appearance = ['station', 'creature', 'drone'].includes(ship.kind) ? { ...(known ?? resolveAppearance(ship.shipClass)), family: ship.kind as ShipAppearance['family'] } : known ?? resolveAppearance(ship.shipClass)
    if (ship.kind === 'creature') {
      appearance.body = archetypeForShip('creature', undefined, undefined, 1, ship.name)
      // Whales and leviathans are medium hulls; other wildlife stays small.
      if (appearance.body === 'whale' || appearance.body === 'lobster') appearance.length = resolveAppearance('', undefined, 3).length
    }
    const size = cinemaHullWorldSize(appearance)
    const seed = hash(ship.id)
    const side = sides.indexOf(ship.sideIndex)
    const angle = side / Math.max(2, sides.length) * Math.PI * 2
    const lane = shipRanks.get(`${ship.sideIndex}:${ship.playerId}`) ?? 0
    const model = detailed.has(ship.id) ? createShip(appearance, seed, 'hero', ship.hardware) : null
    // Fit one ellipsoid to the merged skin as we already visit its vertices.
    const shieldScale = new THREE.Vector3(.63,.32,.45)
    let fit = 1
    const scaled = new THREE.Vector3()
    let weaponSkin: WeaponSkin | undefined
    let contactHull: HullContactProfile | undefined
    let contactBounds: THREE.Box3 | undefined
    if (model) {
      const points: THREE.Vector3[] = []
      const bounds = new THREE.Box3()
      weaponSkin = indexSkin(model, vertex => {
        fit = Math.max(fit, scaled.copy(vertex).divide(shieldScale).lengthSq())
        scaled.copy(vertex).multiplyScalar(size)
        bounds.expandByPoint(scaled)
        if (boardingParticipants.size) points.push(scaled.clone())
      })
      if (!bounds.isEmpty()) {
        contactBounds = bounds
        if (boardingParticipants.size) contactHull = createHullContactProfile(points, boardingParticipants.has(ship.id))
      }
    }
    const engineMaterials: { material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; intensity: number }[] = []
    if (model) {
      if (!['creature','drone'].includes(ship.kind) && appearance.family !== 'repeater') {
        const started=performance.now()
        addHullMarkings(model, {name:ship.name,worldSize:size,empire:appearance.empire,seed})
        markingMilliseconds+=performance.now()-started
      }
      model.scale.setScalar(size)
      model.traverse(object => {
        if (object instanceof THREE.Mesh && object.userData.engine && !object.userData.retrothruster) {
          const material = object.material
          if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshBasicMaterial) engineMaterials.push({ material, intensity: object.userData.baseIntensity ?? 1 })
        }
      })
      scene.add(model)
    }
    let facets: THREE.BufferGeometry | undefined
    if (appearance.family === 'repeater' && appearance.body && isRepeaterHull(appearance.body)) {
      facets = fields.get(appearance.body) ?? repeaterField(appearance.body)
      fields.set(appearance.body, facets)
      shieldScale.setScalar(1)
    } else shieldScale.multiplyScalar(Math.sqrt(fit)*1.04)
    return { ship, appearance, model, weaponSkin, contactHull, contactBounds, shieldScale, facets, position: new THREE.Vector3(), rotation: 0, bank: 0, thrust: 1, retroThrust: 0, size, angle, lane, seed, engineMaterials }
  })
  const repeaters = actors.filter(a => a.appearance.family === 'repeater')
  for (const actor of repeaters) {
    for (const part of actor.model?.children ?? []) {
      if (part instanceof THREE.Mesh && ['hull','armor','metal'].includes(part.name)) applyMirror(part.material, reflectionUniforms)
    }
  }
  const fleetSpacing = new Map(sides.map(side => [side, fleetMotionSpacing(actors.filter(a=>a.ship.sideIndex===side && a.ship.kind!=='station').map(a=>({size:a.size,beam:a.appearance.beam})))]))
  const fleetDepth = new Map(sides.map(side => [side, Math.max(130,...actors.filter(a=>a.ship.sideIndex===side && a.ship.kind!=='station').map(a=>a.size*1.25+55))]))
  const formations = new Map(sides.flatMap(side => [...buildFleetFormation(actors.filter(actor => actor.ship.sideIndex === side).map(actor => ({
    id: actor.ship.id, playerId: actor.ship.playerId, size: actor.size, beam: actor.appearance.beam, kind: actor.ship.kind, family: actor.appearance.family,
  })), sides.length)]))
  const byId = new Map(actors.map(a => [a.ship.id, a]))
  // Only the bounded detailed cast owns wreck geometry; each actor is one draw
  // regardless of how many original hull components survive its breakup.
  const wrecks = actors.filter(actor=>actor.model && actor.ship.fate==='destroyed').map(actor=>{
    // A carcass comes apart in more chunks that drift wider, then fades out.
    const creature=actor.ship.kind==='creature'
    const wreck=createShipWreckage(actor.model!,actor.seed,creature?{pieces:4,spread:4}:{})
    if(creature)wreck.mesh.material.transparent=true
    wreck.mesh.scale.setScalar(actor.size);scene.add(wreck.mesh)
    cleanups.push(()=>wreck.dispose())
    return {actor,wreck}
  })
  // The ion sheath doesn't participate in collisions or become wreckage.
  for (const actor of actors) {
    if (actor.model && actor.appearance.gateOnline) actor.model.add(gateField(fieldTime))
  }
  const gunTracks = new Map<string, CinemaCue[][]>()
  const cueMount = new Map<string, number>(), suppressedGuns = new Set<string>()
  // Distant actors remain real participants, rendered with a bounded number of draw calls.
  const distantGroups = new Map<string,{mesh:THREE.InstancedMesh;count:number}>()
  const distantKey = ({ appearance: a }: Actor) => {
    const shape = a.gateOnline ?? a.recipe ?? a.body ?? a.mobileHull ?? (a.hullEmpire === 'neutral' ? a.design : undefined)
    return `${a.empire}:${a.hullEmpire}:${a.family}:${shape ?? 'standard'}`
  }
  for (const key of new Set(actors.filter(actor=>!actor.model).map(distantKey))) {
    const members = actors.filter(actor=>!actor.model && distantKey(actor)===key)
    const example = members[0]
    const template = createShip(example.appearance, 31, 'distant')
    template.updateMatrixWorld(true)
    const pieces:THREE.BufferGeometry[]=[]
    template.traverse(object=>{
      if(object instanceof THREE.Mesh && !object.userData.engine) {
        const material = (Array.isArray(object.material)?object.material[0]:object.material) as THREE.MeshStandardMaterial
        pieces.push(bakeShipTemplateGeometry(object.geometry,material,object.matrixWorld))
      }
    })
    const geometry=mergeGeometries(pieces)!
    for(const piece of pieces)piece.dispose()
    template.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.dispose();for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose()}})
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.35,roughness:.6}),members.length)
    // Dither per-instance cloak visibility without changing the shared fleet material.
    geometry.setAttribute('cinemaVisibility',new THREE.InstancedBufferAttribute(new Float32Array(members.length).fill(1),1).setUsage(THREE.DynamicDrawUsage))
    mesh.material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float cinemaVisibility; varying float vCinemaVisibility;').replace('#include <begin_vertex>','#include <begin_vertex>\nvCinemaVisibility=cinemaVisibility;')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vCinemaVisibility;').replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if(vCinemaVisibility<.999 && fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>vCinemaVisibility) discard;`)
    }
    mesh.material.customProgramCacheKey=()=> 'cinema-fleet-cloak-v1'
    if (example.appearance.family === 'repeater') applyMirror(mesh.material, reflectionUniforms, true)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;scene.add(mesh)
    distantGroups.set(key,{mesh,count:0})
  }
  const dummy = new THREE.Object3D(), tint = new THREE.Color()
  const engineSprites: THREE.Sprite[] = []
  for (let i = 0; i < 40; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x75dfff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    sprite.visible = false; scene.add(sprite); engineSprites.push(sprite)
  }
  // Near-field particulate and exhaust give tracked shots visible parallax.
  const dustGeometry = new THREE.BufferGeometry()
  const dustPositions = new Float32Array(800 * 3)
  for (let i=0;i<dustPositions.length;i++) dustPositions[i]=(rng()-.5)*2200
  dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3))
  scene.add(new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:0xa0b6c4,size:.75,transparent:true,opacity:.24,depthWrite:false})))
  const trails = new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,5),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.1,blending:THREE.AdditiveBlending,depthWrite:false}),240)
  trails.frustumCulled=false; trails.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(trails)
  const effects = createCombatEffects(scene)
  const addBeam = effects.line
  // Physical boarding hardware uses opaque lit metal, never the additive
  // weapon pool. One bounded draw covers all active rails and clamps.
  const boardingStructures = new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,8),
    new THREE.MeshStandardMaterial({color:0xffffff,metalness:.4,roughness:.6}),32)
  boardingStructures.count=0;boardingStructures.frustumCulled=false
  boardingStructures.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(boardingStructures)
  const missileMaterial = new THREE.MeshBasicMaterial({ vertexColors: true })
  const projectiles = (['missile','torpedo','mine'] as const).map(kind => {
    const mesh = new THREE.InstancedMesh(ordnanceGeometry(kind), missileMaterial, 96)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  })
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .55, roughness: .6 }), 800)
  sparks.frustumCulled = false; sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(sparks)
  const shieldReduced = { value: 0 }
  const shieldGeometry: THREE.BufferGeometry = new THREE.SphereGeometry(1, 48, 32)
  cleanups.push(() => shieldGeometry.dispose())
  const shields = Array.from({ length: 32 }, () => {
    const shield = new THREE.Mesh(shieldGeometry, createShieldMaterial(shieldReduced))
    shield.visible = false
    scene.add(shield)
    return shield
  })
  const front = shockFront()
  cleanups.push(() => front.map.dispose())
  const shockwaves = Array.from({ length: 12 }, () => {
    const ring = new THREE.Mesh(front.geometry, new THREE.MeshBasicMaterial({ map: front.map, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
    ring.visible = false; scene.add(ring); return ring
  })
  // Dedicated cascade resources keep fleet-wide effects from exhausting the
  // close-up impact pools. A sphere reads across all formation layers.
  const cascadeWaves = Array.from({ length: 4 }, () => {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { opacity: { value: 0 }, color: { value: new THREE.Color() }, voidWave: {value:false}, age:{value:0} },
      vertexShader: 'varying vec3 n;varying vec3 v;varying vec3 p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);p=position;gl_Position=projectionMatrix*q;}',
      fragmentShader: `
        varying vec3 n,v,p;
        uniform float opacity, age;
        uniform vec3 color;
        uniform bool voidWave;
        void main(){
          float edge = abs(dot(normalize(n),normalize(v)));
          float rim = pow(1.-edge,5.);
          float bands = .7+.3*sin(p.y*35.+p.x*18.);
          if (!voidWave) {
            gl_FragColor = vec4(color,rim*bands*opacity);
            return;
          }
          // A pair of rippled interference fringes fold into the void front.
          float bend = .038*sin(18.*p.y+age*5.)+.024*sin(25.*p.x-age*3.);
          float phase = edge+bend;
          float width = .024+min(fwidth(phase),.09);
          float crest = 1.-smoothstep(0.,width,abs(phase-.12));
          float echo = 1.-smoothstep(0.,width,abs(phase-.32+age*.14));
          vec3 ion = vec3(.46,.055,1.)*(1.6*rim+bands*echo)
                   + vec3(1.,.62,1.)*crest + vec3(.22,.035,.56)*exp2(-7.*phase*phase);
          gl_FragColor = vec4(ion,opacity);
        }`,
    }))
    shell.visible=false;scene.add(shell);return shell
  })
  const cascadeFlashes = Array.from({ length: 32 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}))
    sprite.visible=false;scene.add(sprite);return sprite
  })
  const cascadeArcs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,4),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}),128)
  cascadeArcs.frustumCulled=false;cascadeArcs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(cascadeArcs)
  const pulseLight = new THREE.PointLight(0x66dcff, 0, 320, 2); scene.add(pulseLight)
  let time = 0, playing = false, disposed = false, reduced = options.reducedMotion ?? false
  let requestedQuality: CinemaQuality = options.quality ?? 'auto'
  let actualQuality = requestedQuality === 'auto' ? initialCinemaQuality(canvas.clientWidth || window.innerWidth) : requestedQuality
  let raf = 0, last = performance.now(), reportAt = 0, sampleFrames = 0, sampleElapsed = 0, qualityAge = 0
  const cuesById = new Map(film.cues.map(cue=>[cue.id,cue]))
  const effectWindow = film.cues.reduce((max, cue) => Math.max(max, cue.duration + MISS_FLIGHT + .1), 7)
  let shotPlan: ShotPlan | undefined
  let shotPlanKey = ''
  const cameraTakes = buildCameraTakes(film.story?.sequences ?? [], film.shots)
  const boardingTakes = new Set((film.story?.sequences ?? []).filter(sequence=>
    cuesById.get(sequence.causeCueId ?? '')?.kind==='boarding').map(sequence=>cameraTakes.get(sequence.id)?.id))
  const cameraTarget = new THREE.Vector3(), cameraPosition = new THREE.Vector3()
  const pointA = new THREE.Vector3(), pointB = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3()
  const streakHead = new THREE.Vector3(), streakTail = new THREE.Vector3(), streakVelocity = new THREE.Vector3(), heat = new THREE.Color()
  const motionOptions = (actor: Actor): ShipMotionOptions => ({ size: actor.size, angle: actor.angle, lane: actor.lane, seed: actor.seed,
    formation: formations.get(actor.ship.id), fleetCount: sides.length, sideCount: sideCounts.get(actor.ship.sideIndex) ?? 1, spacing: fleetSpacing.get(actor.ship.sideIndex) ?? 90, depth: fleetDepth.get(actor.ship.sideIndex) ?? 130 })
  const boardingMotion = createBoardingMotionSampler(film.cues,
    actors.map(actor=>({id:actor.ship.id,start:actor.ship.start,end:actor.ship.end,radius:actor.size*.78,kind:actor.ship.kind,hull:actor.contactHull})),
    (id,at)=>{const actor=byId.get(id)!;const pose=sampleShipMotion(actor.ship,at,motionOptions(actor));return reduced?{...pose,bank:0}:pose})
  const motionAt = (actor: Actor, at: number) => boardingMotion(actor.ship.id,at)
  // Freeze the hit in local space at the recorded arrival, even on a seek.
  let contacts = new WeakMap<CinemaCue, ReturnType<typeof weaponContact>>()
  const orientation = new THREE.Quaternion(), hitAxis = new THREE.Vector3()
  const shieldPoint = new THREE.Vector3(), armorPoint = new THREE.Vector3()
  const positionAt = (actor: Actor, t: number) => {
    const motion = motionAt(actor,t)
    actor.position.set(motion.x,motion.y,motion.z)
    actor.rotation=motion.yaw; actor.bank=motion.bank; actor.thrust=motion.thrust; actor.retroThrust=motion.retroThrust
    return actor.position
  }
  const cascadePlans = buildCinemaCascades(film.cues,(id,at)=>{
    const actor=byId.get(id)
    return actor ? motionAt(actor,at) : undefined
  }).filter(plan=>plan.kind!=='ammo_splash' || plan.recipients.length>=6)
  const cascadeGroups = new Set(cascadePlans.map(plan=>`${plan.sourceCueId}:${plan.kind==='chain'?'chain':'area'}`))
  const cascadeCollateral = new Set(film.cues.filter(cue=>cue.hit===true && cue.parentId &&
    ['aoe','ammo_splash','chain'].includes(cue.secondaryKind??'') &&
    cascadeGroups.has(`${cue.parentId}:${cue.secondaryKind==='chain'?'chain':'area'}`)).map(cue=>cue.id))
  const isVisible = (actor: Actor, t: number) => t >= actor.ship.start && (t <= actor.ship.end || !['escaped', 'withdrawn'].includes(actor.ship.fate) || t < actor.ship.end + (jumpsAway(actor.ship) ? ESCAPE_SPOOL + .4 : actor.ship.kind === 'creature' ? 5 : 2.5))
  const cameraBodyAt = (id: string | undefined, at: number): CameraBody | undefined => {
    const actor=id ? byId.get(id) : undefined
    if (!actor) return undefined
    // The camera holds the jump point, so an escaping ship visibly streaks away.
    const motion=motionAt(actor,actor.ship.fate==='escaped' ? Math.min(at,actor.ship.end+(jumpsAway(actor.ship) ? ESCAPE_SPOOL : 0)) : at)
    return {id:actor.ship.id,size:actor.size,position:new THREE.Vector3(motion.x,motion.y,motion.z),
      ...(actor.contactBounds ? {contactHull:{min:actor.contactBounds.min,max:actor.contactBounds.max,yaw:motion.yaw,bank:reduced?0:motion.bank}} : {})}
  }
  const cameraBodiesAt = (at: number) => actors.filter(actor=>isVisible(actor,at) &&
    !(actor.ship.fate==='destroyed' && at>actor.ship.end+.32)).map(actor=>cameraBodyAt(actor.ship.id,at)!)
  const cameraOptionsAt = (shot: CinemaShot, at: number): StoryCameraOptions => {
    const storySequence=film.story?.sequences.find(sequence=>sequence.id===shot.sequenceId)
    const take=storySequence ? cameraTakes.get(storySequence.id) : undefined
    const sequence=storySequence && take ? {...storySequence,start:take.start,end:take.end} : storySequence
    const subject=cameraBodyAt(shot.subject,at) ?? cameraBodiesAt(at)[0] ?? {id:'empty',size:60,position:new THREE.Vector3()}
    const target=cameraBodyAt(shot.target,at)
    const referenceTime=sequence?.start ?? shot.start
    const axisFrom=cameraBodyAt(shot.axis?.from ?? subject.id,referenceTime)?.position ?? subject.position
    const axisTo=cameraBodyAt(shot.axis?.to ?? target?.id,referenceTime)?.position ?? subject.position.clone().add(new THREE.Vector3(100,0,0))
    const battlefield=shot.battlefield ? actors.filter(actor=>isVisible(actor,at) &&
      !(actor.ship.fate==='destroyed' && shot.start>actor.ship.end+7)).map(actor=>cameraBodyAt(actor.ship.id,at)!) : cameraBodiesAt(at)
    return {shot,sequence,time:at,aspect:camera.aspect,subject,target,battlefield,axisFrom,axisTo,reduced,boarding:!!take && boardingTakes.has(take.id)}
  }
  const setResolution = () => {
    const width = canvas.clientWidth || 1280, height = canvas.clientHeight || 720
    const settings=cinemaRenderSettings(actualQuality,window.devicePixelRatio || 1,renderer.capabilities.maxSamples,
      {width,height,maxTextureSize:renderer.capabilities.maxTextureSize})
    renderer.setDrawingBufferSize(width,height,settings.pixelRatio)
    if(sceneTarget.samples!==settings.samples){sceneTarget.samples=settings.samples;sceneTarget.dispose()}
    sceneTarget.setSize(Math.floor(width*settings.pixelRatio),Math.floor(height*settings.pixelRatio))
    composer.setPixelRatio(settings.pixelRatio); composer.setSize(width,height)
    camera.aspect=width/height;camera.updateProjectionMatrix()
    bloom.enabled=settings.bloom
    // Three's material fast path does not invalidate programs when global shadows change.
    if(renderer.shadowMap.enabled!==settings.shadows){
      renderer.shadowMap.enabled=settings.shadows
      scene.traverse(object=>{if(object instanceof THREE.Mesh){for(const material of Array.isArray(object.material)?object.material:[object.material])material.needsUpdate=true}})
    }
    if(sun.shadow.mapSize.x!==settings.shadowMapSize){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.setScalar(settings.shadowMapSize)}
    options.onQuality?.(actualQuality)
  }
  const resize = new ResizeObserver(() => { setResolution(); if (!playing) safeDraw() }); cleanups.push(() => resize.disconnect()); resize.observe(canvas); setResolution()

  const aimPoint = (cue: CinemaCue, output: THREE.Vector3, at?: number) => {
    const target=byId.get(cue.to??'')
    if(!target) return output.set(0,0,0)
    if(at===undefined) output.copy(target.position)
    else {const pose=motionAt(target,at);output.set(pose.x,pose.y,pose.z)}
    output.y+=target.size*.06
    if(!cue.hit){output.y+=target.size*.8;output.z+=target.size*(hash(cue.id)%2?.7:-.7)}
    return output
  }
  // Reserve an actual gun with a clear outward firing arc for the whole cue.
  // Sampling both banking modes also keeps toggling reduced motion deterministic.
  for(const actor of actors) {
    const rig=actor.model?.userData.weaponRig as WeaponRig|undefined
    if(!rig?.mounts.length) continue
    const localTargets=new Map<string,THREE.Vector3[]>()
    const inverse=new THREE.Matrix4(), rotation=new THREE.Quaternion()
    const eligible=(index:number,cue:CinemaCue) => {
      let targets=localTargets.get(cue.id)
      if(!targets) {
        targets=[]
        for(const phase of [0,.5,1]) {
          const at=cue.time+cue.duration*phase, pose=motionAt(actor,at)
          for(const bank of [0,pose.bank]) {
            rotation.setFromEuler(new THREE.Euler(bank,pose.yaw,0,'YXZ'))
            inverse.compose(new THREE.Vector3(pose.x,pose.y,pose.z),rotation,new THREE.Vector3(actor.size,actor.size,actor.size)).invert()
            targets.push(aimPoint(cue,new THREE.Vector3(),at).applyMatrix4(inverse))
          }
        }
        localTargets.set(cue.id,targets)
      }
      return targets.every(target=>canAimWeaponMount(rig,index,target))
    }
    const assigned=assignWeaponCues(rig,film.cues.filter(cue=>cue.from===actor.ship.id),eligible)
    gunTracks.set(actor.ship.id,assigned.tracks)
    for(const [id,index] of assigned.byCue) cueMount.set(id,index)
    for(const id of assigned.suppressed) suppressedGuns.add(id)
  }
  function muzzle(cue: CinemaCue, from: Actor) {
    pointA.set(Math.cos(from.rotation)*.42,.12,-Math.sin(from.rotation)*.42).multiplyScalar(from.size).add(from.position)
    aimPoint(cue,pointB)
    const mount = cueMount.get(cue.id), rig = from.model?.userData.weaponRig as WeaponRig | undefined
    if (cue.secondaryKind === 'retaliation' || /galvanic hull grid/i.test(cue.weaponName ?? '')) pointA.copy(from.position)
    if (mount === undefined || !rig || !from.model) return false
    if (weaponMuzzleLocal(rig,mount,pointA)) from.model.localToWorld(pointA)
    return !canAimWeaponMount(rig,mount,from.model.worldToLocal(pointB.clone()))
  }
  function aimHit(cue: CinemaCue, from: Actor, to: Actor, source?: Actor) {
    const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName,cue.damageType)
    const penetrated = (cue.hullDamage ?? 0) > 0
    const shielded = (cue.shieldDamage ?? 0) > 0 || (!penetrated && to.ship.kind !== 'creature')
    const optical = family === 'beam' || family === 'laser' || !!cue.reflectedEnergy
    const stopsAtShield = shielded && (optical || !penetrated)
    let contact = contacts.get(cue)
    if (cue.hit) {
      if (!contact) {
        const at = cue.time + Math.max(.015, cue.duration)
        const origin = motionAt(source ?? from, at), target = motionAt(to, at)
        orientation.setFromEuler(new THREE.Euler(target.bank, target.yaw, 0, 'YXZ'))
        hitAxis.set(origin.x-target.x, origin.y-target.y, origin.z-target.z).applyQuaternion(orientation.invert())
        contact = weaponContact(hitAxis, to.weaponSkin, to.shieldScale, penetrated, to.facets)
        contacts.set(cue, contact)
      }
      orientation.setFromEuler(dummy.rotation.set(reduced ? 0 : to.bank, to.rotation, 0, 'YXZ'))
      let shell = contact.shell
      if (optical && shielded && !source) {
        hitAxis.copy(pointA).sub(to.position).divideScalar(to.size).applyQuaternion(orientation.invert())
        shell = trackShieldBeam(contact, hitAxis, to.shieldScale, to.facets)
        orientation.invert()
      }
      hitAxis.copy(contact.axis).applyQuaternion(orientation)
      shieldPoint.copy(shell).multiplyScalar(to.size).applyQuaternion(orientation).add(to.position)
      armorPoint.copy(contact.armor).multiplyScalar(to.size).applyQuaternion(orientation).add(to.position)
    }
    return {contact,penetrated,shielded,optical,stopsAtShield}
  }
  const audioCues = buildAudioSchedule(film.cues, new Set(film.ships.filter(ship => ship.kind === 'creature').map(ship => ship.id)), suppressedGuns, cascadePlans)
  const previousAim=new THREE.Quaternion(), previousTraverse=new THREE.Quaternion(), aimTarget=new THREE.Vector3(), frozenInverse=new THREE.Matrix4(), frozenRotation=new THREE.Quaternion()
  function updateGuns() {
    for(const actor of actors) {
      const model=actor.model, tracks=gunTracks.get(actor.ship.id)
      if(!model||!tracks) continue
      model.updateMatrixWorld(true)
      const rig=model.userData.weaponRig as WeaponRig
      const retired=time>=actor.ship.end && actor.ship.fate!=='survived'
      const aimAt=retired?actor.ship.end:time
      if(retired) {
        const pose=motionAt(actor,Math.max(actor.ship.start,actor.ship.end-.00001))
        frozenRotation.setFromEuler(new THREE.Euler(reduced?0:pose.bank,pose.yaw,0,'YXZ'))
        frozenInverse.compose(new THREE.Vector3(pose.x,pose.y,pose.z),frozenRotation,new THREE.Vector3(actor.size,actor.size,actor.size)).invert()
      }
      const targetLocal=(cue:CinemaCue)=>retired?aimPoint(cue,aimTarget,aimAt).applyMatrix4(frozenInverse):model.worldToLocal(aimPoint(cue,aimTarget))
      for(let index=0;index<tracks.length;index++) {
        const track=tracks[index]
        let low=0,high=track.length
        while(low<high){const mid=(low+high)>>>1;if(track[mid].time<=aimAt)low=mid+1;else high=mid}
        const previous=track[low-1], next=track[low]
        const approaching=next && aimAt>=next.time-1.2 && (!previous || aimAt>=previous.time+previous.duration)
        if(previous) aimWeaponMount(rig,index,targetLocal(previous))
        else {
          rig.mounts[index].rotation.identity();rig.uniforms[index].set(0,0,0,1)
          const base=rig.mounts[index].traverseRotation??=new THREE.Quaternion()
          base.identity();rig.traverseUniforms[index].set(0,0,0,1)
        }
        if(approaching) {
          previousAim.copy(rig.mounts[index].rotation)
          previousTraverse.copy(rig.mounts[index].traverseRotation!)
          aimWeaponMount(rig,index,targetLocal(next))
          const t=clamp((aimAt-next.time+1.2)/1.1,0,1), blend=t*t*(3-2*t)
          rig.mounts[index].rotation.slerpQuaternions(previousAim,rig.mounts[index].rotation.clone(),blend)
          const q=rig.mounts[index].rotation;rig.uniforms[index].set(q.x,q.y,q.z,q.w)
          const base=rig.mounts[index].traverseRotation!
          base.slerpQuaternions(previousTraverse,base.clone(),blend)
          rig.traverseUniforms[index].set(base.x,base.y,base.z,base.w)
        }
      }
    }
  }

  function draw() {
    fieldTime.value = reduced ? 0 : time
    shieldReduced.value = Number(reduced)
    let engineCount = 0, trailCount = 0
    const activeCues = [...cueRange(film.cues, time - effectWindow, time + .00001)]
    const cloakById = new Map<string,number>()
    for(const cue of activeCues)if(cue.kind==='cloak' && cue.to && time>=cue.time && time<cue.time+cue.duration){
      const phase=(time-cue.time)/Math.max(.01,cue.duration)
      cloakById.set(cue.to,Math.sin(phase*Math.PI))
    }
    for(const group of distantGroups.values())group.count=0
    for (const actor of actors) {
      positionAt(actor, time)
      const visible = isVisible(actor, time)
      const cloak=cloakById.get(actor.ship.id) ?? 0

      if (actor.model) {
        actor.model.visible = visible && !(actor.ship.fate === 'destroyed' && time >= actor.ship.end + WRECK_BREAKUP_DELAY)
        actor.model.position.copy(actor.position)
        actor.model.rotation.set(reduced ? 0 : actor.bank, actor.rotation, 0, 'YXZ')
        updateRetrothrusters(actor.model,actor.retroThrust*(1-cloak*.95))
        if (actor.model.userData.swim) actor.model.userData.swim.value = reduced ? 0 : time
        for (const { material, intensity } of actor.engineMaterials) { if (material instanceof THREE.MeshStandardMaterial) material.emissiveIntensity = actor.thrust * (2.4 + Math.sin(time * 8 + actor.seed) * .3) * (1-cloak*.95); else { material.transparent = true; material.opacity = actor.thrust * intensity * (.7 + Math.sin(time * 8 + actor.seed) * .06) * (1-cloak*.95) } }
      } else if (visible && !(actor.ship.fate === 'destroyed' && time > actor.ship.end + .32)) {
        dummy.position.copy(actor.position); dummy.rotation.set(reduced ? 0 : actor.bank, actor.rotation, 0, 'YXZ'); dummy.scale.setScalar(actor.size); dummy.updateMatrix()
        const group=distantGroups.get(distantKey(actor))!
        group.mesh.setMatrixAt(group.count, dummy.matrix); (group.mesh.geometry.getAttribute('cinemaVisibility') as THREE.InstancedBufferAttribute).setX(group.count,1-cloak*.95); group.mesh.setColorAt(group.count++, tint.setHex(0xffffff).multiplyScalar(1 - (time >= actor.ship.end && actor.ship.fate === 'knocked_out' ? .72 : 1 - sampleCinemaHealth(actor.ship,time).hull) * .55))
      }
      if (visible && actor.appearance.family !== 'repeater' && actor.thrust > 0 && engineCount < engineSprites.length && actor.model) {
        const sprite = engineSprites[engineCount++]
        sprite.visible = true; sprite.position.copy(actor.position).add(new THREE.Vector3(-Math.cos(actor.rotation) * actor.size * 0.49, 0, Math.sin(actor.rotation) * actor.size * 0.49))
        sprite.scale.setScalar(actor.size * actor.thrust * (.34 + Math.sin(time * 6 + actor.seed) * .012))
        sprite.material.color.setHex(actor.appearance.accent);sprite.material.opacity=1-cloak*.95
      }
    }
    updateGuns()
    if (!reduced) for (const actor of actors) {
      if (!actor.model || actor.ship.kind==='station' || actor.appearance.family==='repeater' || time < actor.ship.start || time > actor.ship.end+5) continue

      for (let segment=0;segment<8 && trailCount<240;segment++) {
        const now=time-segment*.65, before=now-.65
        if (before<actor.ship.start || now>actor.ship.end) continue
        const head=motionAt(actor,now), tail=motionAt(actor,before)
        if (head.thrust < .4 || tail.thrust < .4) continue
        // A hard turn swings the nozzle sideways; a trail through it draws a bent wire.
        if (Math.abs(Math.atan2(Math.sin(head.yaw-tail.yaw),Math.cos(head.yaw-tail.yaw))) > .3) break
        pointA.set(head.x-Math.cos(head.yaw)*actor.size*.51,head.y,head.z+Math.sin(head.yaw)*actor.size*.51)
        pointB.set(tail.x-Math.cos(tail.yaw)*actor.size*.51,tail.y,tail.z+Math.sin(tail.yaw)*actor.size*.51)
        direction.copy(pointB).sub(pointA)
        dummy.position.copy(pointA).add(pointB).multiplyScalar(.5); dummy.quaternion.setFromUnitVectors(up,direction.clone().normalize())
        dummy.scale.set(actor.size*.004*(1-segment/9),direction.length(),actor.size*.004*(1-segment/9));dummy.updateMatrix()
        trails.setMatrixAt(trailCount,dummy.matrix); trails.setColorAt(trailCount++,tint.setHex(actor.appearance.accent).multiplyScalar((1-segment/9)*1.4))
      }
    }
    trails.count=trailCount;trails.instanceMatrix.needsUpdate=true;if(trails.instanceColor)trails.instanceColor.needsUpdate=true
    for(const group of distantGroups.values()){group.mesh.count=group.count;group.mesh.instanceMatrix.needsUpdate=true;group.mesh.geometry.getAttribute('cinemaVisibility').needsUpdate=true;if(group.mesh.instanceColor)group.mesh.instanceColor.needsUpdate=true}
    for (let i = engineCount; i < engineSprites.length; i++) engineSprites[i].visible = false

    let shotIndex = film.shots.findIndex(s => time >= s.start && time < s.end)
    if (shotIndex < 0) shotIndex = Math.max(0, film.shots.length - 1)
    const shot = film.shots[shotIndex]
    const cameraOptions=cameraOptionsAt(shot,time)
    const {subject,target,sequence}=cameraOptions
    const subjectActor=byId.get(subject.id), targetActor=target ? byId.get(target.id) : undefined
    const battlefield=cameraOptions.battlefield ?? []
    const planKey=`${camera.aspect.toFixed(4)}:${reduced}`
    if (!shotPlan || shotPlanKey!==planKey) {
      const started=performance.now()
      shotPlan=buildShotPlan(film,{optionsAt:cameraOptionsAt,bodiesAt:cameraBodiesAt})
      if(process.env.NODE_ENV==='development') {canvas.dataset.cinemaPlanningMs=(performance.now()-started).toFixed(1);canvas.dataset.cinemaMarkingMs=markingMilliseconds.toFixed(1)}
      shotPlanKey=planKey
    }
    const frame=samplePlannedCamera(shotPlan,shot,cameraOptions,cameraBodiesAt(time))
    cameraPosition.copy(frame.position);cameraTarget.copy(frame.target)
    camera.position.copy(frame.position);camera.fov=frame.fov
    // Even in a wide fleet shot the nearest belt fragments (at least 1,100
    // units away) must stay behind the ships. Preserve their angular size.
    const extent = Math.max(0,...battlefield.map(body=>camera.position.distanceTo(body.position)+body.size*2+500))
    sky.position.copy(camera.position)
    sky.scale.setScalar(Math.max(1,extent/1100))
    stars.material.size = 3.2*sky.scale.x
    camera.far = Math.max(14000,8600*sky.scale.x,landmarkFar)
    // Depth precision scales with the near plane. A fixed 0.5 made thin station caps z-fight in wide shots.
    camera.near=THREE.MathUtils.clamp(Math.min(...battlefield.map(body=>camera.position.distanceTo(body.position)-body.size))*.5,.5,40);camera.lookAt(frame.target);camera.updateProjectionMatrix()
    // Establish geography in the opening shot, then keep it fixed through all cuts.
    if (!skyOriented) {
      sky.quaternion.copy(camera.quaternion)
      skyOriented = true
      if (landmark) {
        // Place it beyond the opening formation once. Subsequent shots, even
        // reverse angles, see the same fixed structure from different positions.
        const distance = Math.max(1200, extent * 1.9, camera.position.distanceTo(frame.target) * 2.5)
        landmark.position.set(.24, -.07, -1).multiplyScalar(distance).applyQuaternion(camera.quaternion).add(camera.position)
        landmark.quaternion.premultiply(camera.quaternion)
        landmark.scale.multiplyScalar(distance)
        landmarkFar = distance * 2
        if (landmarkFar > camera.far) { camera.far = landmarkFar; camera.updateProjectionMatrix() }
      }
      // Capture the empty sky for mirrored structures first. Ships can then
      // reflect the structure without sampling the target being written.
      if (landmark?.material.defines.MIRRORED) {
        const probe = mirrorProbe(renderer, sky)
        cleanups.push(() => probe.dispose())
        Object.assign(landmark.material.uniforms, reflectionUniforms, { cinemaReflection: { value: probe.texture } })
      }
      if (repeaters.length) {
        const probe = mirrorProbe(renderer, sky, landmark)
        cleanups.push(() => probe.dispose())
        reflectionUniforms.cinemaReflection.value = probe.texture
      }
    }
    const shadowRadius=Math.max(32,subject.size*.86)
    sun.position.copy(subject.position).addScaledVector(sunDirection,1400);sun.target.position.copy(subject.position)
    Object.assign(sun.shadow.camera,{left:-shadowRadius,right:shadowRadius,top:shadowRadius,bottom:-shadowRadius})
    sun.shadow.camera.updateProjectionMatrix()
    if(process.env.NODE_ENV==='development'){
      const planned = shotPlan?.shots.get(shot)
      canvas.dataset.cinemaTransition=planned ? planned.transition.kind+': '+planned.transition.reason : ''
      canvas.dataset.cinemaGoal=planned?.goal ?? ''
      canvas.dataset.cinemaCandidate=String(planned?.candidate ?? 0)
      canvas.dataset.cinemaScore=planned?.score.toFixed(1) ?? ''
      canvas.dataset.cinemaCoverage=planned?.readableIds.join(',') ?? ''
      canvas.dataset.cinemaConcerns=planned?.concerns.join('; ') ?? ''
      canvas.dataset.cinemaShot=shot.role ?? shot.kind
      canvas.dataset.cinemaSubject=subjectActor?.ship.name ?? ''
      canvas.dataset.cinemaTarget=targetActor?.ship.name ?? ''
      canvas.dataset.cinemaSequence=sequence?.id ?? 'opening'
      canvas.dataset.cinemaPixelRatio=String(renderer.getPixelRatio())
      canvas.dataset.cinemaSamples=String(sceneTarget.samples)
      canvas.dataset.cinemaCamera=frame.position.toArray().map(value=>value.toFixed(1)).join(',')
      canvas.dataset.cinemaFocus=frame.target.toArray().map(value=>value.toFixed(1)).join(',')
    }

    let boardingStructureCount = 0, sparkCount = 0, shieldCount = 0, shockwaveCount = 0
    effects.begin(sceneTarget.height, actualQuality === 'low', reduced)
    for (const mesh of projectiles) mesh.count = 0
    for (const shield of shields) {
      if (!shield.visible) break
      shield.geometry = shieldGeometry
      shield.material.uniforms.faceted.value = false
      shield.material.uniforms.impact.value.setScalar(0)
      shield.rotation.set(0,0,0)
      shield.visible = false
    }
    pulseLight.intensity = 0
    reflectedFlash.w = 0
    const addFlash = (position: THREE.Vector3, radius: number, color: number, opacity: number, flare = 0) => {
      opacity = clamp(opacity, 0, reduced ? .35 : 1)
      effects.flash(position, radius, color, opacity, reduced ? 0 : flare)
      const power = radius * opacity
      if (power > reflectedFlash.w) {
        reflectedFlash.set(position.x, position.y, position.z, power)
        flashTint.setHex(color).multiplyScalar(1.9 * opacity)
      }
    }
    const drawVisual = (visual: WeaponVisualFrame) => {
      for(const beam of visual.lines)addBeam(beam.from,beam.to,beam.width,beam.color,beam.opacity,beam.taper)
      for(const flash of visual.glows)addFlash(flash.position,flash.radius,flash.color,flash.opacity)
      for(const wave of visual.rings){
        if(shockwaveCount>=shockwaves.length)break
        const ring=shockwaves[shockwaveCount++];ring.visible=true;ring.position.copy(wave.position);ring.quaternion.copy(camera.quaternion)
        ring.scale.setScalar(wave.radius);ring.material.color.setHex(wave.color);ring.material.opacity=wave.opacity
      }
    }
    // Sparks from the game's hit and blast effects: streaks fly out, slow under
    // damping, and cool from white through `hot` to dark. Beams stay first in line.
    const addStreaks = (at: THREE.Vector3, count: number, speed: number, age: number, life: number, hot: number, seed: number, normal?: THREE.Vector3) => {
      if (reduced || age < 0 || age >= life) return
      const fade = 1 - age / life, drift = (1 - Math.exp(-3 * age)) / 3, tail = .07 * Math.exp(-3 * age)
      const color = heat.setHex(0xfff6e0).lerp(tint.setHex(hot), Math.min(1, age / life * 2.5)).multiplyScalar(fade).getHex()
      const r = random(seed)
      for (let j = 0; j < count; j++) {
        streakVelocity.set(r() - .5, r() - .5, r() - .5).normalize()
        if (normal) streakVelocity.addScaledVector(normal, .72).normalize()
        streakVelocity.multiplyScalar(speed * (.4 + r()))
        streakHead.copy(at).addScaledVector(streakVelocity, drift); streakTail.copy(streakHead).addScaledVector(streakVelocity, -Math.min(tail,drift))
        addBeam(streakTail, streakHead, speed * .00165 * fade, color, fade, 1, true)
      }
    }
    for (const actor of actors) {
      if (!isVisible(actor,time) || !actor.model) continue
      const health=sampleCinemaHealth(actor.ship,time)
      const destroyed=time>=actor.ship.end && actor.ship.fate==='destroyed'
      const disabled = time >= actor.ship.end && ['destroyed', 'knocked_out'].includes(actor.ship.fate)
      const damage=destroyed ? 1 : disabled ? .72 : 1-health.hull
      actor.model.traverse(object=> {
        if (actor.appearance.gateOnline && object instanceof THREE.Mesh && object.material instanceof THREE.ShaderMaterial) object.visible = !disabled
        if(object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && !object.userData.engine){
          const material=object.material
          const cloak=cloakById.get(actor.ship.id) ?? 0
          material.userData.uncloaked ??= {opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite}
          const original=material.userData.uncloaked
          const transparent=original.transparent || cloak>.01
          if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true}
          material.opacity=original.opacity*(1-cloak*.88);material.depthWrite=cloak>.01?false:original.depthWrite
          material.userData.originalColor ??= material.color.clone()
          material.color.copy(material.userData.originalColor).multiplyScalar(1-damage*.55)
          material.userData.originalEmissive ??= material.emissiveIntensity
          material.emissiveIntensity = disabled ? 0 : material.userData.originalEmissive*(1-cloak*.95)
        }
      })
      if(damage>.5 && actor.ship.fate!=='knocked_out' && actor.ship.fate!=='captured'){
        pointA.copy(actor.position);pointA.y+=actor.size*.08
        addFlash(pointA,actor.size*.28,0xff873e,(.12+Math.sin(time*5+actor.seed)*.04)*damage)
      }
    }
    let cascadeWaveCount=0,cascadeFlashCount=0,cascadeArcCount=0
    const cascadeLine=(a:THREE.Vector3,b:THREE.Vector3,width:number,color:number,opacity:number)=>{
      if(cascadeArcCount>=128)return
      direction.copy(b).sub(a)
      dummy.position.copy(a).add(b).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,direction.clone().normalize())
      dummy.scale.set(width,Math.max(.01,direction.length()),width);dummy.updateMatrix()
      cascadeArcs.setMatrixAt(cascadeArcCount,dummy.matrix);cascadeArcs.setColorAt(cascadeArcCount++,tint.setHex(color).multiplyScalar(opacity*1.5))
    }
    for(const plan of cascadePlans){
      if(time<plan.time || time>=plan.time+plan.duration)continue
      const cascade=sampleCinemaCascade(plan,time,(actualQuality==='low'?16:32)-cascadeFlashCount)
      const source=cuesById.get(plan.sourceCueId)
      const color=getWeaponColor(source?.weaponFamily??resolveWeaponFamily(source?.weaponName,plan.damageType),plan.damageType)
      if(cascade.wave && cascadeWaveCount<cascadeWaves.length){
        const shell=cascadeWaves[cascadeWaveCount++];shell.visible=true
        shell.position.set(cascade.wave.center.x,cascade.wave.center.y,cascade.wave.center.z)
        shell.scale.setScalar(Math.max(1,cascade.wave.radius));shell.material.uniforms.color.value.setHex(color)
        const isVoid = plan.damageType === 'void'
        shell.material.uniforms.voidWave.value = isVoid
        shell.material.uniforms.age.value = reduced ? .5 : time-plan.time
        shell.material.uniforms.opacity.value=cascade.wave.opacity*(reduced?.15:isVoid?.96:.5)
      }
      for(const pulse of cascade.pulses){
        const actor=byId.get(pulse.actorId)
        if(!actor)continue
        const pulseColor=pulse.fate==='knockout'?0x98d8ff:pulse.fate==='death'?0xffa65d:color
        const flash=cascadeFlashes[cascadeFlashCount++];flash.visible=true;flash.position.copy(actor.position)
        flash.scale.setScalar(actor.size*(pulse.fate==='hit'?1.8:3.2)*(1+pulse.age*2))
        flash.material.color.setHex(pulseColor);flash.material.opacity=pulse.opacity*(reduced?.2:.85)
        if(!reduced)for(let branch=0;branch<3;branch++){
          const phase=branch*2.1+pulse.age*15
          pointA.set(Math.cos(phase)*actor.size*.5,Math.sin(phase*2)*actor.size*.2,Math.sin(phase)*actor.size*.3).applyAxisAngle(up,actor.rotation).add(actor.position)
          pointB.set(Math.cos(phase+1.4)*actor.size*.5,Math.sin(phase*2+2.8)*actor.size*.2,Math.sin(phase+1.4)*actor.size*.3).applyAxisAngle(up,actor.rotation).add(actor.position)
          cascadeLine(pointA,pointB,Math.max(.18,actor.size*.006),pulseColor,pulse.opacity)
        }
      }
      if(!reduced)for(const link of cascade.links){
        const from=byId.get(link.fromActorId),to=byId.get(link.toActorId)
        if (!from || !to) continue
        const bolt = random(hash(link.toActorId) + Math.floor(time*28))
        const span = Math.min(from.position.distanceTo(to.position)*.038, to.size*.26)
        pointA.copy(from.position)
        for (let j=1;j<=9;j++) {
          pointB.copy(from.position).lerp(to.position,j/9)
          if (j<9) {
            pointB.y += (bolt()-.5)*span
            pointB.z += (bolt()-.5)*span
          }
          cascadeLine(pointA,pointB,.65,color,link.opacity)
          if (j%3===1) {
            const fork = pointB.clone().lerp(to.position,.14)
            fork.y += (bolt()-.5)*span*2
            cascadeLine(pointB,fork,.28,0xccddff,link.opacity*.7)
          }
          pointA.copy(pointB)
        }
      }
    }
    cascadeArcs.count=cascadeArcCount;cascadeArcs.instanceMatrix.needsUpdate=true;if(cascadeArcs.instanceColor)cascadeArcs.instanceColor.needsUpdate=true
    for(let i=cascadeWaveCount;i<cascadeWaves.length;i++)cascadeWaves[i].visible=false
    for(let i=cascadeFlashCount;i<cascadeFlashes.length;i++)cascadeFlashes[i].visible=false
    const effectFocus = { subjectId: subject.id, causeCueId: sequence?.causeCueId, eventCueId: sequence?.eventCueId }
    const pulseCue = selectCinemaPulseCue(activeCues, time, effectFocus)
    for (const cue of prioritizeCinemaEffects(activeCues, effectFocus)) {
      const age = time - cue.time
      if (age < 0 || age > cueLifetime(cue)) continue
      const from = cue.from ? byId.get(cue.from) : undefined
      const to = cue.to ? byId.get(cue.to) : undefined
      const destination = to ?? from
      if (!destination) continue
      const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName,cue.damageType)
      const color = getWeaponColor(family,cue.damageType)
      const seed = hash(cue.id)
      if (cue.kind === 'boarding' && from && to) {
        const contact = boardingMotion(from.ship.id, time).boardingContact
        if (!contact) continue
        const sockets = { from: new THREE.Vector3(contact.actor.x, contact.actor.y, contact.actor.z), to: new THREE.Vector3(contact.target.x, contact.target.y, contact.target.z) }
        const visual=boardingVisual(cue,age,from.position,to.position,from.size,to.size,reduced,sockets)
        for(const rail of visual.structuralLines){
          if(boardingStructureCount>=32)break
          direction.copy(rail.to).sub(rail.from)
          const length=direction.length()
          if(length<.001)continue
          dummy.position.copy(rail.from).add(rail.to).multiplyScalar(.5)
          dummy.quaternion.setFromUnitVectors(up,direction.divideScalar(length))
          dummy.scale.set(rail.width,length,rail.width);dummy.updateMatrix()
          boardingStructures.setMatrixAt(boardingStructureCount,dummy.matrix)
          boardingStructures.setColorAt(boardingStructureCount++,tint.setHex(rail.color))
        }
        drawVisual(visual)
      } else if (cue.kind === 'weapon' && from && to) {
        if(cascadeCollateral.has(cue.id))continue
        const outsideArc = muzzle(cue, from)
        const parent = cuesById.get(cue.parentId ?? '')
        const source = parent?.to ? byId.get(parent.to) : undefined
        const impactAge = weaponImpactAge(cue, time)
        const incoming = cue.reflectionOf && cuesById.get(cue.reflectionOf)
        if (incoming && impactAge >= 0) {
          // Recompute the exact entry point even on a seek, or if the
          // director draws this response before the incoming shot.
          muzzle(incoming,to)
          const entry = aimHit(incoming,to,from)
          pointA.copy(entry.stopsAtShield ? shieldPoint : armorPoint)
        }
        const {contact,penetrated,shielded,optical,stopsAtShield} = aimHit(cue,from,to,source)
        if (cue.hit) {
          if (family === 'smartbomb') armorPoint.copy(to.position)
          else pointB.copy(stopsAtShield ? shieldPoint : armorPoint)
        }
        const visual=suppressedGuns.has(cue.id)||outsideArc?{lines:[],glows:[],rings:[],projectiles:[]}:weaponVisual(cue,age,pointA,pointB,from.size,to.size,reduced,source?.position)
        drawVisual(visual)
        for (const projectile of visual.projectiles) {
          const pool = projectiles[family === 'missile' ? 0 : family === 'torpedo' ? 1 : 2]
          if (pool.count >= pool.instanceMatrix.count) break
          dummy.position.copy(projectile.position)
          dummy.quaternion.setFromUnitVectors(up, projectile.direction)
          dummy.scale.setScalar(projectile.size)
          dummy.updateMatrix()
          pool.setMatrixAt(pool.count++, dummy.matrix)
        }
        if (!cue.hit || !contact || impactAge >= 1.2) continue
        const size = to.size * (cue.critical ? 1.3 : 1)
        const explosive = ['missile','torpedo','mine','smartbomb','plasma'].includes(family)
        const electric = family === 'disruptor' || family === 'exotic'
        // A beam heats its contact point while firing. Damage, penetration and
        // shield propagation still wait for the recorded strike.
        if (impactAge < 0 && !(optical && visual.lines.length)) continue
        const at = stopsAtShield ? shieldPoint : armorPoint
        if (!reduced && !pulseCue && !pulseLight.intensity) {
          pulseLight.position.copy(at).addScaledVector(hitAxis, size*.16)
          pulseLight.color.setHex(color)
          pulseLight.distance = size*1.8
          pulseLight.intensity = size*size*(impactAge < 0 ? .16 : .72*Math.exp(-impactAge*7))
        }
        if (impactAge < 0) addFlash(at, size*.27, color, .72, 1.8)
        if (shielded && !(time >= to.ship.end && ['destroyed','knocked_out'].includes(to.ship.fate))) {
          if (shieldCount < shields.length) {
            const shield = shields[shieldCount++]
            shield.visible = true
            shield.geometry = to.facets ?? shieldGeometry
            shield.material.uniforms.faceted.value = !!to.facets
            shield.position.copy(to.position)
            shield.quaternion.copy(orientation)
            shield.scale.copy(to.shieldScale).multiplyScalar(to.size)
            const u = shield.material.uniforms
            u.opacity.value = (impactAge < 0 ? .38 : 1 - impactAge/1.2) * (reduced ? .25 : penetrated ? .68 : .92)
            u.time.value = Math.max(0,impactAge)
            u.impact.value.copy(contact.field)
            u.color.value.setHex(0x35bbff).lerp(tint.setHex(color), .28)
          }
          if (impactAge < 0) continue
          addFlash(shieldPoint, size*(.58 + impactAge), color, Math.exp(-9*impactAge), 2.5)
          if (!penetrated) addStreaks(shieldPoint, 6, size*1.25, impactAge, .34, 0x70ceff, seed, hitAxis)
        }
        if (penetrated && impactAge >= 0) {
          const blastSize = size * (family === 'torpedo' || family === 'smartbomb' ? 1.42 : explosive ? 1 : electric ? .72 : .48)
          const hot = electric || family === 'plasma' ? color : 0xff5c16
          addFlash(armorPoint, blastSize*(1 + impactAge), color, Math.exp(-impactAge*4), 2.8)
          addFlash(armorPoint, blastSize*.42, 0xfff3d8, 1 - impactAge/.15)
          if (!electric) effects.blast(armorPoint, blastSize, hot, impactAge/(explosive ? 1.12 : .48), seed)
          addStreaks(armorPoint, explosive ? 20 : optical ? 9 : 14, size*(explosive ? 2.7 : 1.9), impactAge, explosive ? .88 : .55, hot, seed, hitAxis)
        }
      } else if (cue.kind === 'death' || cue.kind === 'knockout' || cue.kind === 'capture') {
        const death = cue.kind === 'death', radius = destination.size
        const creatureColor = destination.ship.kind === 'creature' ? creatureColors(destination.appearance.body) : undefined
        const effectColor = creatureColor && death ? creatureColor[1] : death ? 0xffa058 : cue.kind === 'capture' ? 0x8cf1cd : 0x8acbff
        const knockout = cue.kind === 'knockout'
        // Knockouts leave an intact unpowered hull; destruction breaks into fragments.
        if (age < 3.8) {
          addFlash(destination.position, radius * (death ? 1 + 3.2 * (1 - Math.exp(-age * 4)) : 1.7 + age), effectColor, Math.exp(-age * (death ? .95 : 1.1)) * (death ? 1 : .8))
          if (death && age < 1.1) addFlash(destination.position, radius * (1 + age), 0xfff5d8, 1 - age / 1.1)
        }
        if (!death && shieldCount < shields.length && age < 3.2) {
          const shield = shields[shieldCount++]; shield.visible = true; shield.position.copy(destination.position); shield.rotation.y = destination.rotation
          shield.scale.set(radius * (.68 + age * .12), radius * .38, radius * .5)
          shield.material.uniforms.opacity.value = Math.exp(-age * .6) * (reduced ? .15 : .95)
          shield.material.uniforms.time.value = age * (knockout ? 3 : 1); shield.material.uniforms.color.value.setHex(effectColor)
        }
        if (!reduced && age < 3.2 && shockwaveCount < shockwaves.length) {
          const ring = shockwaves[shockwaveCount++]; ring.visible = true; ring.position.copy(destination.position)
          ring.rotation.set(Math.PI * .43, 0, destination.rotation)
          ring.scale.setScalar(radius * (.55 + age * (death ? 1.8 : .65)))
          ring.material.color.setHex(effectColor); ring.material.opacity = Math.pow(1 - age / 3.2, 2) * .8
        }
        if (knockout && age < 1.8 && !reduced) {
          for (let branch = 0; branch < 3; branch++) {
            let previous = destination.position.clone()
            for (let j = 1; j <= 5; j++) {
              const phase = j / 5 * Math.PI * 2 + branch * 2.1
              const vertex = new THREE.Vector3(Math.cos(phase) * radius * .5, Math.sin(phase * 2 + age * 19) * radius * .2, Math.sin(phase) * radius * .3)
              vertex.applyAxisAngle(up, destination.rotation).add(destination.position)
              addBeam(previous, vertex, Math.max(.22, radius * .004) * (1 - age / 1.8), 0x94cfff); previous = vertex
            }
          }
        }
        if (death) {
          // Secondary blasts ripple across the hull, as in the game's big-ship explosions.
          for (let burst=0;burst<3;burst++) {
            const r=random(seed+burst*73), stage=age-(burst?.18+.22*burst:0)
            if (stage<0 || stage>=2.8) continue
            pointA.copy(destination.position).add(new THREE.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(radius*(burst?.8:.15)))
            addFlash(pointA,radius*(burst?.5:.9)*(1+2*(1-Math.exp(-stage*5))),burst===0?0xffd196:0xf47731,Math.exp(-stage*1.6)*.8)
            effects.blast(pointA, radius*(burst ? 1.45 : 2.4), effectColor, stage/2.25, seed+burst)
            if (stage<.2) addFlash(pointA,radius*.6,0xfff6e0,1-stage/.2)
            addStreaks(pointA,burst?5:12,radius*(burst?2:3.5),stage,1.2,0xff8a3a,seed+burst*311)
          }
          if (!reduced && age>.25 && age<2.25 && shockwaveCount<shockwaves.length) {
            const t=(age-.25)/2,ring=shockwaves[shockwaveCount++];ring.visible=true;ring.position.copy(destination.position);ring.quaternion.copy(camera.quaternion)
            ring.scale.setScalar(radius*(.6+Math.sqrt(t)*4.5));ring.material.color.setHex(0xffe2c0);ring.material.opacity=Math.pow(1-t,2)*.7
          }
          for (let j = 0; j < 48 && sparkCount < 800; j++) {
            const r = random(seed + j * 997)
            dummy.position.copy(destination.position).add(new THREE.Vector3(r() - .5, r() - .35, r() - .5).multiplyScalar(radius * (.15 + age * .72)))
            dummy.rotation.set(r() * 6 + age, r() * 6 + age * .4, r() * 6)
            const fragment = radius * (.018 + r() * .055) * Math.max(.3, 1 - age / 10)
            dummy.scale.set(fragment * (j % 3 === 0 ? 2.8 : 1), fragment * .45, fragment); dummy.updateMatrix()
            sparks.setMatrixAt(sparkCount, dummy.matrix); sparks.setColorAt(sparkCount++, creatureColor ? tint.setHex(creatureColor[j % 3]).multiplyScalar(Math.max(0, 1 - age / 4) * (j % 3 === 1 ? 1.6 : 1)) : tint.setHex(age < 1.3 ? 0xffc280 : age < 2.6 ? 0xd75625 : 0x42464d))
          }
        }
        if (cue.id === pulseCue?.id && !reduced) { pulseLight.position.copy(destination.position); pulseLight.color.setHex(effectColor); pulseLight.intensity = radius * radius * 12 * Math.exp(-age * 3); pulseLight.distance = radius * 7 }
      } else if (cue.kind === 'repair' && age < cue.duration) {
        const progress=age/Math.max(.01,cue.duration), wave=Math.sin(progress*Math.PI), repairColor=cue.repairKind==='shield'?0x70cbe6:0x70e6b4
        const center=destination.position.clone();center.y+=destination.size*(progress-.5)*.45
        addFlash(center,destination.size*.5,repairColor,wave*.22)
        if (from && to && from !== to) {
          // A continuous guide ray carries packets toward the repair sweep.
          const width = Math.max(.18,Math.min(from.size,to.size)*.004)
          addBeam(from.position,center,width,repairColor,wave*(reduced?.18:.52))
          addFlash(from.position,from.size*.37,repairColor,wave*.65)
          if (!reduced) for (let i=0; i<3; i++) {
            const t = (progress*1.5+i/3)%1
            pointA.copy(from.position).lerp(center,Math.max(0,t-.09))
            pointB.copy(from.position).lerp(center,t)
            addBeam(pointA,pointB,width*1.6,0xbaffdc,wave,1)
            addFlash(pointB,width*18,repairColor,wave*.8)
          }
        }
        if(shockwaveCount<shockwaves.length){const ring=shockwaves[shockwaveCount++];ring.visible=true;ring.position.copy(center);ring.rotation.set(Math.PI/2,0,destination.rotation);ring.scale.setScalar(destination.size*.45);ring.material.color.setHex(repairColor);ring.material.opacity=wave*(reduced?.12:.45)}
      } else if (cue.kind === 'disable' && age < cue.duration) {
        const fade=1-age/Math.max(.01,cue.duration)
        for(let branch=0;branch<(reduced?1:3);branch++){
          let previous=destination.position.clone()
          for(let j=1;j<=5;j++){
            const phase=j/5*Math.PI*2+branch*2.1
            const next=new THREE.Vector3(Math.cos(phase)*destination.size*.5,Math.sin(phase*2+age*11)*destination.size*.16,Math.sin(phase)*destination.size*.3).applyAxisAngle(up,destination.rotation).add(destination.position)
            addBeam(previous,next,Math.max(.18,destination.size*.003)*fade,0xabbbff);previous=next
          }
        }
      } else if (cue.kind === 'drain' && from && to && age < cue.duration) {
        const progress=age/Math.max(.01,cue.duration)
        if(cue.drainTransferred){
          const siphon = cue.drainKind==='hull', tint = siphon ? 0xff376a : 0xbba0ff
          const wave = Math.sin(progress*Math.PI)
          const head=to.position.clone().lerp(from.position,progress),tail=to.position.clone().lerp(from.position,Math.max(0,progress-.2))
          addBeam(tail,head,Math.max(.25,from.size*.006),tint,wave,1)
          addFlash(head,from.size*.18,tint,.68*wave)
          if (siphon) {
            addBeam(to.position,from.position,Math.max(.18,from.size*.003),tint,wave*.35)
            addFlash(to.position,to.size*.6,tint,wave*(1-progress))
            addFlash(from.position,from.size*.72,0x62ffbc,progress*wave)
          }
        }else if(shockwaveCount<shockwaves.length){
          const ring=shockwaves[shockwaveCount++];ring.visible=true;ring.position.copy(to.position);ring.quaternion.copy(camera.quaternion)
          ring.scale.setScalar(to.size*(.65-progress*.4));ring.material.color.setHex(0x859fcf);ring.material.opacity=Math.sin(progress*Math.PI)*.45
        }
      } else if (cue.kind === 'cloak' && age < cue.duration) {
        if(shieldCount<shields.length){const shield=shields[shieldCount++];shield.visible=true;shield.position.copy(destination.position);shield.rotation.y=destination.rotation;shield.scale.set(destination.size*.6,destination.size*.32,destination.size*.43);shield.material.uniforms.opacity.value=Math.sin(age/cue.duration*Math.PI)*(reduced?.1:.45);shield.material.uniforms.time.value=age*.4;shield.material.uniforms.color.value.setHex(0x8999b8)}
      } else if (cue.kind === 'escape' && jumpsAway(destination.ship) && age < ESCAPE_SPOOL + 1.2) {
        // As in the game: the jump drive spools with a growing glow, then the hull
        // streaks away and leaves a flash and a ring at the departure point.
        if (age < ESCAPE_SPOOL) addFlash(destination.position, destination.size * (.6 + age), 0x80d8ff, age / ESCAPE_SPOOL * .55)
        else {
          const t = (age - ESCAPE_SPOOL) / 1.2, jump = motionAt(destination, cue.time + ESCAPE_SPOOL)
          pointA.set(jump.x, jump.y, jump.z)
          if (t < .4) addBeam(pointA, destination.position, destination.size * .05 * (1 - t / .4), 0xbfeaff)
          addFlash(pointA, destination.size * (1.2 + t), 0x80d8ff, Math.pow(1 - t, 2))
          if (t < .25) addFlash(pointA, destination.size * .5, 0xffffff, 1 - t / .25)
          if (!reduced && shockwaveCount < shockwaves.length) {
            const ring = shockwaves[shockwaveCount++]; ring.visible = true; ring.position.copy(pointA); ring.quaternion.copy(camera.quaternion)
            ring.scale.setScalar(destination.size * (.4 + Math.sqrt(t) * 2.4)); ring.material.color.setHex(0xa8e4ff); ring.material.opacity = Math.pow(1 - t, 2)
          }
        }
      } else if (cue.kind === 'arrival' && destination.ship.kind !== 'creature' && age < 1.7) {
        addFlash(destination.position, destination.size * (1.3 + age), 0x80d8ff, Math.exp(-age * 3) * 0.35)
        if (age < .3) addFlash(destination.position, destination.size * .5, 0xffffff, 1 - age / .3)
      } else if (cue.kind === 'burn' && age < cue.duration) {
        addFlash(destination.position, destination.size * 0.5, 0xff8c40, 0.18 * Math.sin(age / cue.duration * Math.PI))
      }
    }
    for(const {actor,wreck} of wrecks){
      wreck.sample(time-actor.ship.end-WRECK_BREAKUP_DELAY,reduced)
      if(actor.ship.kind==='creature')wreck.mesh.visible&&=(wreck.mesh.material.opacity=1-THREE.MathUtils.smoothstep(time-actor.ship.end,1,4))>0
      wreck.mesh.position.copy(actor.position)
      wreck.mesh.rotation.set(reduced?0:actor.bank,actor.rotation,0,'YXZ')
    }
    for (const mesh of projectiles) {
      mesh.visible = mesh.count > 0
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    }
    boardingStructures.count=boardingStructureCount;boardingStructures.instanceMatrix.needsUpdate=true
    if(boardingStructures.instanceColor)boardingStructures.instanceColor.needsUpdate=true
    effects.flush()
    sparks.count = sparkCount; sparks.instanceMatrix.needsUpdate = true; if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
    for (let i = shockwaveCount; i < shockwaves.length; i++) shockwaves[i].visible = false
    grade.uniforms.time.value = reduced ? 0 : time
    grade.uniforms.amount.value = 0
    renderer.info.reset()
    renderer.setRenderTarget(sceneTarget);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null)
    composer.render()
  }

  function safeDraw() {
    try { draw() } catch (error) { playing = false; audio.setPlaying(false); options.onError?.(error instanceof Error ? error.message : 'The renderer stopped.') }
  }
  const panOf = (id?: string) => {
    const actor = id && byId.get(id)
    return actor ? pointA.copy(actor.position).project(camera).x : 0
  }
  let resumeAudio = false
  const emitCues = (previous: number, current: number) => {
    for (const cue of audioCueRange(audioCues, resumeAudio ? previous - effectWindow : previous, current)) {
      const resume = cue.time < previous
      if (resume && cue.time + cue.duration <= current) continue
      const pan = panOf(cue.audioActorId)
      const endPan = cue.drainKind === 'hull' ? panOf(cue.from) :
        cue.audioPhase === 'release' || cue.reflectedEnergy || (cue.repairKind && cue.from) ? panOf(cue.to) : pan
      audio.cue(cue, pan, endPan, reduced, current - cue.time, resume)
    }
    resumeAudio = false
  }
  const loop = (now: number) => {
    if (disposed) return
    raf = requestAnimationFrame(loop)
    const realElapsed = (now - last) / 1000
    const elapsed = Math.min(0.1, realElapsed); last = now
    if (!playing || document.hidden) return
    const previous = time
    time = Math.min(film.duration, time + elapsed)
    try { draw() } catch (error) { playing = false; audio.setPlaying(false); options.onError?.(error instanceof Error ? error.message : 'The renderer stopped.'); return }
    emitCues(previous, time)
    if (now - reportAt > 100) { options.onTime?.(time); reportAt = now }
    if (time >= film.duration) { playing = false; audio.setPlaying(false); options.onTime?.(time); options.onEnd?.() }
    sampleFrames++; sampleElapsed += realElapsed; qualityAge += realElapsed
    if (sampleElapsed > 3) {
      if (process.env.NODE_ENV === 'development') { canvas.dataset.cinemaFps = (sampleFrames / sampleElapsed).toFixed(1); canvas.dataset.cinemaDrawCalls = String(renderer.info.render.calls); canvas.dataset.cinemaTriangles = String(renderer.info.render.triangles); canvas.dataset.cinemaQuality = actualQuality }
    }
    if (requestedQuality === 'auto' && qualityAge > 8 && sampleElapsed > 3) {
      const fps = sampleFrames / sampleElapsed
      if (fps < 33 && actualQuality !== 'low') { actualQuality = actualQuality === 'high' ? 'medium' : 'low'; setResolution(); qualityAge = 0 }
      sampleFrames = 0; sampleElapsed = 0
    }
  }
  const visibility = () => {
    if (document.hidden) { playing = false; audio.setPlaying(false); options.onTime?.(time) }
    last = performance.now()
  }
  const contextLost = (event: Event) => { event.preventDefault(); playing = false; audio.setPlaying(false); options.onError?.('Graphics context lost. Reload the cinematic to try again.') }
  document.addEventListener('visibilitychange', visibility)
  canvas.addEventListener('webglcontextlost', contextLost)
  cleanups.push(() => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', visibility); canvas.removeEventListener('webglcontextlost', contextLost) })
  draw()
  // The opening shot leaves most effect pools hidden. Compile them for
  // the same HDR target now so the first volley or seek can draw at once.
  renderer.setRenderTarget(sceneTarget)
  renderer.compile(scene, camera)
  renderer.setRenderTarget(null)
  raf = requestAnimationFrame(loop)
  return {
    seek(seconds) { time = clamp(seconds, 0, film.duration); audio.clear(); resumeAudio = true; safeDraw(); options.onTime?.(time) },
    setPlaying(value) { if (value && !playing) resumeAudio = true; playing = value; last = performance.now(); audio.setPlaying(value) },
    setMuted(value) { if (!value) resumeAudio = true; audio.setMuted(value) },
    setVolume(value) { audio.setVolume(value) },
    setQuality(value) { requestedQuality = value; actualQuality = value === 'auto' ? initialCinemaQuality(canvas.clientWidth || window.innerWidth) : value; sampleFrames=0;sampleElapsed=0;qualityAge=0;setResolution(); safeDraw() },
    setReducedMotion(value) { reduced = value; contacts = new WeakMap(); safeDraw() },
    dispose() {
      if (disposed) return
      disposed = true
      for (const cleanup of cleanups.reverse()) { try { cleanup() } catch { /* Continue disposing independent resources. */ } }
    },
  }
  } catch (error) {
    for (const cleanup of cleanups.reverse()) { try { cleanup() } catch { /* Preserve the initialization error. */ } }
    throw error
  }
}
