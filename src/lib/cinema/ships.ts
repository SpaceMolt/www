import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { ShipAppearance } from './appearance'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { loft } from './ship-plates'
import { buildIndependentHull, independentHulls } from './ship-independent'
import { buildEmpireHull } from './ship-empires'
import { buildJumpGate } from './jump-gate'
import { buildStationHull } from './ship-stations'
import { buildSpecialHull, type SpecialHullMaterial as MaterialName } from './ship-recipes'
import { buildCreatureBody } from './ship-creatures'
import { buildRepeaterBody } from './ship-repeaters'
import { isRepeaterHull } from '../battle/shipGlyphs'
import { buildFittedHardware } from './ship-hardware'
import type { CinemaHardware } from './hardware'
import { createWeaponRig, tagWeaponGeometry, applyWeaponRig, createWeaponShadowMaterials } from './ship-weapons'
import { addRetrothrusters } from './ship-thrusters'
import { bindWeaponHullClearance } from './ship-clearance'
import { applyShipSurface } from './ship-surfaces'
import { cinemaHullWorldSize } from './ship-scale'
import { calibrateCrewWindows } from './ship-scale-windows'
import { addShipScaleDetails } from './ship-scale-details'
import { colorSalvagePart } from './ship-salvage'
import { applyEngineHeat } from './ship-engine-heat'

/** Object-space mineral grain stays attached to the shell, with sparse branching seams. */
function crystalDetail(material: THREE.MeshStandardMaterial, beam: number, height: number) {
  // Three folds emissiveIntensity into the emissive uniform. Normalize against
  // this material's active value so scene cloak/capture/KO changes affect veins.
  const activeEmission = Math.max(new THREE.Vector3(material.emissive.r, material.emissive.g, material.emissive.b).length() * material.emissiveIntensity, 1e-8).toFixed(8)
  material.customProgramCacheKey = () => `cinema-grown-crystal-v7-${activeEmission}-${beam}-${height}`
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCinemaCrystal, vInnerCrystal;')
    // Project one shallow layer inside the crystal. It shifts behind the
    // surface as the camera moves, without sampling a second scene render.
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
vCinemaCrystal = position;
vec3 incident = normalize(mvPosition.xyz * mat3(modelViewMatrix));
vInnerCrystal = position + refract(incident, normalize(normal), .68) * ${(height * .13).toFixed(6)};`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCinemaCrystal, vInnerCrystal;
float mineralHash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float mineralNoise(vec3 p) {
  vec3 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mineralHash(cell), mineralHash(cell + vec3(1,0,0)), f.x),
                 mix(mineralHash(cell + vec3(0,1,0)), mineralHash(cell + vec3(1,1,0)), f.x), f.y),
             mix(mix(mineralHash(cell + vec3(0,0,1)), mineralHash(cell + vec3(1,0,1)), f.x),
                 mix(mineralHash(cell + vec3(0,1,1)), mineralHash(cell + vec3(1,1,1)), f.x), f.y), f.z);
}`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
vec3 mineralP = vCinemaCrystal * vec3(14.0, 23.0, 19.0);
float mineralGrain = mineralNoise(mineralP * 0.58);
// Connected longitudinal trunks divide into daughter paths as they sweep toward
// the bow. Projection onto the shell keeps every branch on its own curved skin.
float mineralX = vCinemaCrystal.x;
float mineralLane = abs(vCinemaCrystal.z) / ${(beam * .5).toFixed(6)} + vCinemaCrystal.y / ${height.toFixed(6)} * 0.14;
float mineralTrunk = 0.32 + smoothstep(-0.40, 0.12, mineralX) * 0.30 - smoothstep(0.1, 0.46, mineralX) * 0.19;
float mineralBend = (mineralGrain - 0.5) * 0.22 + 0.065 * sin(mineralX * 21.0 + mineralLane * 4.0);
float mineralFork = smoothstep(-0.19, 0.34, mineralX);
float mineralField = min(abs(mineralLane - mineralTrunk - mineralBend),
  min(abs(mineralLane - mineralTrunk - mineralFork * 0.42 - mineralBend),
      abs(mineralLane - mineralTrunk + mineralFork * 0.28 - mineralBend)));
float mineralSeam = min(mineralField, abs(mineralField - .15 - mineralBend * .4) * 1.7);
float mineralAA = max(fwidth(mineralField), 0.003);
// Compensate the widening filter footprint and fade unresolved veins rather
// than making the fine network increasingly luminous in distant views.
float mineralCoverage = 0.009 / (0.006 + mineralAA) * (1.0 - smoothstep(0.02, 0.08, mineralAA));
float crystalVein = (1.0 - smoothstep(0., .009 + mineralAA, mineralSeam)) * (.26 + mineralGrain) * mineralCoverage;
diffuseColor.rgb *= mix(vec3(.06,.08,.115), vec3(1.04,.60,.77), smoothstep(.25,.78,mineralGrain));
float glancing = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
float rim = glancing * glancing;
// The embedded filaments show through clear bands between darker inclusions.
float inner = mineralNoise(vInnerCrystal * vec3(18., 82., 76.) + 3.1 + mineralGrain * 1.5);
float band = abs(inner - .54);
float spread = fwidth(inner);
float filament = .035 / (.035 + spread) * exp(-band * 30.);
float clearBand = smoothstep(.3,.8,mineralGrain);
diffuseColor.a *= .87 + .13 * rim - .25 * clearBand;
vec3 innerLight = vec3(.36,.09,.78) * (filament + .055 * clearBand) * (.32 + .8 * clearBand)
                + vec3(.105,.19,.50) * rim * (.14 + clearBand)
                + vec3(.01,.18,.32) * exp(-mineralSeam * 34.) * mineralCoverage;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += (vec3(.065, 1.58, 2.72) * crystalVein + innerLight) * min(1.0, length(emissive) / ${activeEmission});`)
  }
}

/**
 * +X is bow, +Y is dorsal. Every returned geometry/material belongs to this group.
 * Static details are merged by material (seven draw calls, regardless of panel count).
 * engine meshes remain separate with userData.engine=true and baseIntensity for animation.
 * Dispose unique geometry/material instances by traversing the group on teardown.
 */
export function createShip(appearance: ShipAppearance, seed: number, detail: 'hero' | 'distant' = 'hero', hardware?: CinemaHardware): THREE.Group {
  const group = new THREE.Group()
  group.name = `${appearance.empire}-${appearance.family}`
  const hero = detail === 'hero'
  const worldSize = cinemaHullWorldSize(appearance)
  const { family, beam: width, height, accent } = appearance
  const empire = appearance.hullEmpire ?? appearance.empire
  const pirate = appearance.empire === 'pirate'
  const pirateCrystal = pirate && empire === 'voidborn'
  let rng = seed | 0
  const random = () => { rng = (Math.imul(rng, 1664525) + 1013904223) | 0; return (rng >>> 0) / 4294967296 }
  const independent = empire === 'neutral' && family !== 'drone' && appearance.design ? independentHulls.get(appearance.design) : undefined
  const hullColor = new THREE.Color(appearance.hull)
  const materialIdentity = {
    solarian: { structure: 0x465769, armor: 0x63768a, metal: 0x91a0aa, livery: 0xbda779, roughness: .42 },
    voidborn: { structure: appearance.hull, armor: 0x743fb0, metal: 0x6e7bc4, livery: 0xb45cff, roughness: .43 },
    crimson: { structure: 0x343236, armor: 0x69383a, metal: 0x646268, livery: 0x401f24, roughness: .62 },
    nebula: { structure: 0x655635, armor: 0xc2ab70, metal: 0x9c844f, livery: 0x294c3a, roughness: .31 },
    outerrim: { structure: 0x586264, armor: 0xa69170, metal: 0x835a3e, livery: 0x526d69, roughness: .75 },
    pirate: { structure: 0x25282b, armor: 0x633c31, metal: 0xb06a35, livery: 0xa12620, roughness: .78 },
    neutral: { structure: appearance.hull, armor: hullColor.clone().multiplyScalar(1.24).getHex(), metal: 0x98a1ab, livery: accent, roughness: .43 },
  }[empire]
  if (independent) {
    materialIdentity.structure = independent[2]
    materialIdentity.armor = independent[3]
    materialIdentity.livery = independent[4]
  }
  if (appearance.gateOnline !== undefined) materialIdentity.livery = 0xc88751
  if (appearance.recipe === 'comet') { materialIdentity.structure=0xc6c8b8; materialIdentity.armor=0xe0ddc7; materialIdentity.metal=0xbca363 }
  if (hero && appearance.design === 'tariff') {
    materialIdentity.armor = 0xe5daba
    materialIdentity.structure = 0x3c614f
    materialIdentity.livery = 0x17514a
  }
  if (appearance.recipe === 'liquidity_event') {
    materialIdentity.structure=0x13524d
    materialIdentity.armor=0x217971
    materialIdentity.metal=0xd1c5a6
  }
  if (appearance.recipe === 'shard') {
    materialIdentity.structure=0x57282a
    materialIdentity.armor=0x9b2925
    materialIdentity.livery=0xbf4030
  }
  if (appearance.recipe === 'midas') { materialIdentity.structure=0x7b6539; materialIdentity.armor=0xc5ac70; materialIdentity.metal=0xd0b77b }
  const materials: Record<MaterialName, THREE.MeshStandardMaterial> = {
    hull: new THREE.MeshStandardMaterial({ color: materialIdentity.structure, metalness: .62, roughness: materialIdentity.roughness }),
    armor: new THREE.MeshStandardMaterial({ color: materialIdentity.armor, metalness: empire === 'outerrim' ? .3 : .58, roughness: materialIdentity.roughness }),
    dark: new THREE.MeshStandardMaterial({ color: 0x101923, metalness: .65, roughness: .62 }),
    metal: new THREE.MeshStandardMaterial({ color: materialIdentity.metal, metalness: .82, roughness: materialIdentity.roughness }),
    accent: new THREE.MeshStandardMaterial({ color: materialIdentity.livery, metalness: .4, roughness: materialIdentity.roughness }),
    glass: new THREE.MeshStandardMaterial({ color: 0x071f31, metalness: .88, roughness: .12, emissive: accent, emissiveIntensity: .4 }),
    windows: new THREE.MeshStandardMaterial({ color: 0xd8f2ff, emissive: accent, emissiveIntensity: 3.2, toneMapped: false }),
  }
  if (hero && appearance.design === 'tariff') {
    materials.windows.emissive.setHex(0x14caff)
    materials.windows.emissiveIntensity = 1.7
  }
  if (independent && appearance.design !== 'magnate') materials.windows.emissive.setHex(0xffac54)
  if (appearance.gateOnline) materials.glass.color.setHex(accent)
  // The canopy has a cold sky reflection and a narrow line of sunlight.
  // Keep the body paint, cabin lights and engine exhaust independent.
  if (hero && empire !== 'voidborn' && family !== 'station' && family !== 'creature' && family !== 'repeater') {
    const glass = materials.glass
    glass.color.setHex(0x17334b)
    glass.emissive.setHex(empire === 'crimson' && family === 'carrier' ? 0xff7b1a : 0x66acd4)
    glass.emissiveIntensity = empire === 'crimson' && family === 'carrier' ? .72 : .08
    glass.customProgramCacheKey = () => 'cinema-canopy'
    glass.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 V = normalize(vViewPosition);
        vec3 skyRay = inverseTransformDirection(reflect(-V,normal), viewMatrix);
        float altitude = skyRay.y + .18*skyRay.z;
        float edge = 1.-abs(dot(normal,V));
        vec3 reflection = vec3(.08,.21,.34)*smoothstep(-.08,.14,altitude)
          + vec3(.5,.78,1.)*exp(-abs(altitude)*31.);
        outgoingLight += reflection*(.46+edge) + vec3(.14,.34,.47)*edge*edge;
        #include <opaque_fragment>`)
    }
  }
  if (appearance.recipe === 'liquidity_event' || appearance.recipe === 'midas' || appearance.recipe === 'comet' || appearance.recipe === 'concordia') {
    materials.windows.emissive.setHex(0xffb967)
    materials.windows.emissiveIntensity = 1.75
  }
  if (pirateCrystal) {
    // Pirate repairs sit on top of the original crystal in one opaque batch.
    materials.accent.setValues({ color: 0xffffff, roughness: .7, metalness: .5, vertexColors: true })
    if (hero) applyShipSurface(materials.accent, { kind: 'accent', empire: 'pirate', pirate, seed, density: 1.5, worldSize })
  } else if (pirate) {
    for (const key of ['hull','armor'] as const) {
      materials[key].color.lerp(new THREE.Color(0x53483e), .22)
      materials[key].roughness = .76
    }
    materials.metal.color.setHex(0x87664b)
  }
  const salvage = !pirateCrystal && (pirate || empire === 'outerrim')
  if (salvage) {
    materials.glass.color.setHex(0x192a2b)
    materials.glass.emissiveIntensity = .035
    materials.glass.roughness = .32
  }
  const salvagePaint = salvage
    ? { hull: materials.hull.color.clone(), armor: materials.armor.color.clone() } : undefined
  if(salvagePaint) for(const key of ['hull','armor'] as const) {
    materials[key].color.setHex(0xffffff)
    materials[key].vertexColors=true
  }
  if (empire === 'voidborn' && family !== 'creature') {
    for (const key of ['hull', 'armor'] as const) {
      materials[key].metalness = .18
      materials[key].roughness = .34
      // Keep depth writes so the overlapping ribs still hide distant effects.
      materials[key].transparent = true
      materials[key].emissive.setHex(0xb45cff)
      materials[key].emissiveIntensity = key === 'hull' ? .009 : .023
    }
    materials.glass.color.setHex(0x2c566f)
    materials.glass.emissive.setHex(0x279abb)
    materials.glass.emissiveIntensity = .32
    materials.glass.roughness = .23
    materials.glass.metalness = .3
    if(family==='station') {
      materials.hull.color.setHex(0x312942)
      materials.glass.emissiveIntensity=.18
    }
    for (const key of ['hull', 'armor', 'glass'] as const) crystalDetail(materials[key], width, height)
  } else if (hero && family !== 'creature' && family !== 'repeater') {
    const density = family === 'station' ? 3 : family === 'fighter' || family === 'scout' || family === 'drone' ? .75 : 1.5
    for (const key of ['hull', 'armor', 'dark', 'metal', 'accent'] as const) applyShipSurface(materials[key], { kind: key, empire, pirate, seed, density, worldSize })
  }
  const rig=createWeaponRig()
  const engineHeatCenters: THREE.Vector4[] = []
  group.userData.weaponRig=rig
  let weaponIndex=-1, weaponRoll=0, weaponElevates=false, structuralPart=0
  const wreckPartRoles:Record<number,string>={}
  group.userData.wreckPartRoles=wreckPartRoles
  group.userData.wreckSurface={empire,pirate,seed,worldSize,density:family==='station'?3:family==='fighter'||family==='scout'||family==='drone'?.75:1.5}
  const batches = new Map<MaterialName, THREE.BufferGeometry[]>()
  const add = (geometry: THREE.BufferGeometry, material: MaterialName, x = 0, y = 0, z = 0, rotation?: THREE.Euler) => {
    // Keep moving gun mounts solid when the surrounding crystal transmits light.
    if (weaponIndex >= 0 && empire === 'voidborn') {
      if (material === 'armor') material = 'metal'
      else if (material === 'hull') material = 'dark'
    }
    if (material === 'windows' && hero && family !== 'station' && family !== 'carrier' && empire !== 'voidborn' && family !== 'creature') geometry = calibrateCrewWindows(geometry, worldSize)
    if (rotation) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation))
    geometry.translate(x, y, z)
    // Side and ventral batteries share the same +X firing axis while their
    // mounting bases point into the supporting hull surface.
    if(weaponIndex>=0 && weaponRoll) {
      const pivot=rig.mounts[weaponIndex].pivot
      geometry.translate(-pivot.x,-pivot.y,-pivot.z)
      geometry.rotateX(weaponRoll)
      geometry.translate(pivot.x,pivot.y,pivot.z)
    }
    // All batches use the same position/normal layout, including procedural primitives.
    let flat = geometry
    if (geometry.index) { flat = geometry.toNonIndexed(); geometry.dispose() }
    for (const key of Object.keys(flat.attributes)) if (key !== 'position' && key !== 'normal') flat.deleteAttribute(key)
    if (pirateCrystal && material === 'accent') colorSalvagePart(flat, new THREE.Color(geometry.userData.scrapTint ?? 0x964732), seed, false)
    if(salvagePaint&&(material==='hull'||material==='armor')) colorSalvagePart(flat,salvagePaint[material],seed,weaponIndex<0)
    tagWeaponGeometry(flat,weaponIndex,weaponIndex>=0?rig.mounts[weaponIndex].pivot:undefined,weaponElevates)
    // Preserve actual construction boundaries through material batching. Wrecks
    // can recover hull/armor/engine components without retaining source meshes.
    const part=material!=='windows' ? ++structuralPart : 0
    if(part)wreckPartRoles[part]=weaponIndex>=0?'hardware':material
    flat.setAttribute('cinemaStructuralPart',new THREE.Float32BufferAttribute(new Float32Array(flat.getAttribute('position').count).fill(part),1))
    const batch = batches.get(material) ?? []
    batch.push(flat)
    batches.set(material, batch)
  }
  const slab = (x: number, y: number, z: number, length: number, w: number, h: number, material: MaterialName = 'armor') => {
    if (Math.min(length, w, h) <= .01 || !hero) {
      add(new THREE.BoxGeometry(length, h, w), material, x, y, z)
      return
    }
    const chamfer = Math.min(length * .1, .015)
    add(loft([[-length / 2, w * .43, h * .38], [-length / 2 + chamfer, w / 2, h / 2], [length / 2 - chamfer, w / 2, h / 2], [length / 2, w * .38, h * .36]]), material, x, y, z)
  }
  const rounded = (x: number, y: number, z: number, length: number, w: number, h: number, material: MaterialName = 'armor') => {
    // Pressure hulls can have generous fillets; gun housings are machined parts
    // with broad flat faces and a small edge break, regardless of their empire.
    const fillet = weaponIndex >= 0 ? .065 : empire === 'solarian' ? .16 : .24
    const segments = hero && weaponIndex < 0 && Math.min(length, w, h) >= .025 ? 2 : 1
    add(new RoundedBoxGeometry(length, h, w, segments, Math.min(length, w, h) * fillet), material, x, y, z)
  }
  const rod = (x: number, y: number, z: number, radius: number, length: number, material: MaterialName = 'metal', alongX = true) => {
    add(new THREE.CylinderGeometry(radius * .8, radius, length, hero && radius >= .008 ? 8 : 5), material, x, y, z, alongX ? new THREE.Euler(0, 0, Math.PI / 2) : undefined)
  }
  const panel = (x: number, y: number, z: number, length: number, w: number, h: number) => {
    slab(x, y, z, length, w, h)
    if (hero) {
      slab(x - length * .1, y + h * .54, z, length * .62, w * .74, .0025, 'hull')
      slab(x + length * .24, y + h * .58, z, length * .055, w * .72, .003, 'metal')
      // Actual chamfered fasteners catch moving specular light on close passes;
      // they share the metal batch rather than becoming separate draw calls.
      const radius = Math.min(length, w) * .043
      for (const fore of [-1, 1]) for (const side of [-1, 1]) {
        rod(x + fore * length * .34, y + h * .58, z + side * w * .29, radius, .0028, 'metal', false)
      }
    }
  }
  const engine = (x: number, y: number, z: number, radius: number) => {
    engineHeatCenters.push(new THREE.Vector4(x, y, z, radius))
    rod(x + .025, y, z, radius * 1.4, .1, 'dark')
    rod(x, y, z, radius * 1.18, .045, 'metal')
    if (hero && (pirate || empire === 'outerrim')) {
      // An open bell makes the throat recede behind a rolled lip. The dark
      // throat and flange seams read as heat-blackened propulsion hardware.
      const bell = new THREE.LatheGeometry([
        new THREE.Vector2(radius * .78, .033), new THREE.Vector2(radius * .80, .042),
        new THREE.Vector2(radius * 1.02, .068), new THREE.Vector2(radius * 1.13, .071),
        new THREE.Vector2(radius * 1.21, .060), new THREE.Vector2(radius * 1.24, .008),
      ], 20)
      bell.rotateZ(Math.PI / 2)
      add(bell, 'dark', x, y, z)
      for (const [axial, ringRadius, thickness] of [[-.065, 1.12, .055], [.014, 1.27, .07]] as const) {
        add(new THREE.TorusGeometry(radius * ringRadius, radius * thickness, 5, 24), 'metal', x + axial, y, z, new THREE.Euler(0, Math.PI / 2, 0))
      }
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3
        rod(x + .011, y + Math.sin(angle) * radius * 1.31, z + Math.cos(angle) * radius * 1.31, radius * .055, .012, 'metal')
      }
    } else rod(x - .02, y, z, radius, .025, 'dark')
    if (hero && empire !== 'voidborn' && !salvagePaint && radius >= .014) {
      // Segmented cooling vanes and a rolled lip catch side light during turns.
      const lip = new THREE.LatheGeometry([[.81,-.11],[.94,-.13],[1.08,-.02],[1.15,.18],[1.05,.49]]
        .map(([r,d]) => new THREE.Vector2(radius*r,radius*d)), 20)
      add(lip.rotateZ(-Math.PI/2), 'metal', x-.034, y, z)
      for (let i=0; i<10; i++) {
        const a = i*Math.PI/5
        const fin = new THREE.BoxGeometry(.046,radius*.14,radius*.19)
        fin.translate(0,radius*1.16,0).rotateX(a)
        add(fin,'armor',x-.005,y,z)
      }
    }
    const glowMaterial = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
    glowMaterial.customProgramCacheKey = () => 'cinema-drive-core'
    glowMaterial.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 drive;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ndrive = uv*2.-1.;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 drive;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float r = length(drive);
          float heat = 1.-smoothstep(.14,.82,r);
          float lip = exp(-64.*abs(r-.88));
          diffuseColor.rgb = diffuseColor.rgb*(.56+2.8*heat+lip) + vec3(2.2)*heat*heat;`)
    }
    const core = new THREE.Mesh(new THREE.CircleGeometry(radius * .79, hero ? 20 : 8), glowMaterial)
    core.rotation.y = -Math.PI / 2
    core.position.set(x - .034, y, z)
    core.userData.engine = true
    core.userData.baseIntensity = 1
    group.add(core)
    const plumeMaterial = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    plumeMaterial.customProgramCacheKey = () => 'cinema-engine-falloff-v3'
    plumeMaterial.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCinemaPlumeUv;')
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCinemaPlumeUv = uv;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCinemaPlumeUv;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
// MSAA fragment centers may lie outside a covered triangle and extrapolate UVs
// beyond the cone tip. Negative fractional powers produce NaN, poisoning bloom.
float engineTail = pow(clamp(1.0 - vCinemaPlumeUv.y, 0.0, 1.0), 2.5);
float engineFilament = 0.72 + 0.28 * sin(vCinemaPlumeUv.x * 37.699);
float diamonds = pow(.5+.5*cos(32.*vCinemaPlumeUv.y),3.);
diffuseColor.rgb = diffuseColor.rgb*(1.2+1.6*diamonds) + vec3(1.36)*engineTail*diamonds;
diffuseColor.a *= engineTail * engineFilament;`)
    }
    const plume = new THREE.Mesh(new THREE.ConeGeometry(radius * .7, radius * 5.5, hero ? 20 : 10, 1, true), plumeMaterial)
    plume.rotation.z = Math.PI / 2
    plume.position.set(x - .035 - radius * 2.75, y, z)
    plume.userData.engine = true
    plume.userData.plume = true
    plume.userData.baseIntensity = .3
    group.add(plume)
  }

  const h = independent?.[1] ?? height / 2, w = independent?.[0] ?? width / 2
  const context = { add, slab, rounded, rod, engine, hero, h, w }
  const fitHardware = () => {
    const detailSurfaces = [...batches.entries()].filter(([key])=>key==='hull'||key==='armor'||key==='metal').flatMap(([,pieces])=>pieces)
    // Seat mounts on the actual hull surface, including named exceptions and grown hulls.
    const surfaces = [...batches.entries()].filter(([key])=>['hull','armor','dark','metal'].includes(key)).flatMap(([,pieces])=>pieces)
    // The same rigid parts get queried for every mount and accessory. Skip
    // complete parts before intersecting their triangles, including bevels.
    for (const geometry of surfaces) if (!geometry.boundingBox) geometry.computeBoundingBox()
    const deckAt = (x:number,z:number) => {
      let top = -Infinity
      for(const geometry of surfaces) {
        const box = geometry.boundingBox!
        if (x < box.min.x-1e-5 || x > box.max.x+1e-5 || z < box.min.z-1e-5 || z > box.max.z+1e-5 || top >= box.max.y) continue
        const p=geometry.getAttribute('position')
        for(let i=0;i<p.count;i+=3) {
          const ax=p.getX(i),az=p.getZ(i),bx=p.getX(i+1),bz=p.getZ(i+1),cx=p.getX(i+2),cz=p.getZ(i+2)
          const det=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz)
          if(Math.abs(det)<1e-10) continue
          const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/det
          const v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/det
          if(u>=-1e-5 && v>=-1e-5 && u+v<=1.00001) top=Math.max(top,u*p.getY(i)+v*p.getY(i+1)+(1-u-v)*p.getY(i+2))
        }
      }
      return top
    }
    const surfaceRay=new THREE.Ray(), a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), hit=new THREE.Vector3()
    const hullSurface=(point:THREE.Vector3,outward:THREE.Vector3):THREE.Vector3|undefined => {
      surfaceRay.origin.copy(point).addScaledVector(outward,2)
      surfaceRay.direction.copy(outward).negate()
      let nearest=Infinity, result:THREE.Vector3|undefined
      for(const geometry of surfaces) {
        if (!surfaceRay.intersectsBox(geometry.boundingBox!)) continue
        const position=geometry.getAttribute('position')
        for(let i=0;i<position.count;i+=3) {
          a.fromBufferAttribute(position,i);b.fromBufferAttribute(position,i+1);c.fromBufferAttribute(position,i+2)
          if(surfaceRay.intersectTriangle(a,b,c,false,hit)) {
            const distance=surfaceRay.origin.distanceToSquared(hit)
            if(distance<nearest){nearest=distance;result=hit.clone()}
          }
        }
      }
      return result
    }
    buildFittedHardware(hardware, family, { ...context, deckAt, hullSurface, appearance,
      beginWeapon: (family,pivot,muzzle,constructionRoll=0,normal) => {
        weaponRoll=constructionRoll
        weaponElevates=false
        weaponIndex=rig.mounts.length
        rig.mounts.push({family,pivot,muzzle,normal,rotation:new THREE.Quaternion(),traverseRotation:new THREE.Quaternion()})
      },
      elevateWeapon: () => { weaponElevates=true },
      endWeapon: () => { weaponIndex=-1; weaponRoll=0; weaponElevates=false },
    })
    return { deckAt, detailSurfaces }
  }

  if (family === 'station') {
    if (appearance.gateOnline !== undefined) buildJumpGate(appearance.gateOnline, context)
    else if (appearance.mobileHull) {
      // Parked drives have real nozzles, but no animated exhaust.
      buildEmpireHull({ ...appearance, family: appearance.mobileHull }, {
        ...context,
        engine(x,y,z,r) {
          rod(x+.024,y,z,r*1.45,.095,'metal')
          rod(x-.023,y,z,r*1.11,.012,'dark')
        },
      })
    } else buildStationHull(appearance, context)
    fitHardware()
  } else if (family === 'creature') {
    group.userData.swim = { value: 0 }
    buildCreatureBody(appearance.body, seed, context, materials, group.userData.swim)
  } else if (family === 'repeater' && appearance.body && isRepeaterHull(appearance.body)) {
    buildRepeaterBody(appearance.body, seed, context, materials)
  } else {
    const small = family === 'fighter' || family === 'scout' || family === 'drone'
    if (independent && appearance.design) buildIndependentHull(appearance.design, context)
    else if (!buildSpecialHull(appearance.recipe, context) && !buildEmpireHull(appearance, context)) {
    const nose = small ? .51 : .49
    add(loft([
      [-.49, w * .57, h * .55], [-.38, w * .9, h * .82],
      [-.18, w, h], [.14, w * .77, h * .85],
      [.36, w * .43, h * .68], [nose, w * .08, h * .26],
    ]), 'hull')
    // Exposed keel, long machine recesses, and separate upper armor silhouette.
    add(loft([[-.44, w * .4, h * .25], [.2, w * .37, h * .2], [.45, .008, h * .1]]), 'dark', 0, -h * .95)
    add(loft([[-.31, w * .7, h * .45], [-.03, w * .65, h * .55], [.35, w * .32, h * .2], [.43, .01, .006]]), 'armor', 0, h * .66)

    if (small) {
      for (const side of [-1, 1]) {
        const spread = family === 'drone' ? 1.1 : .88
        add(loft([[-.4, .05, .035], [-.29, .13, .025], [.06, .13 * spread, .016], [.29, .004, .006]]), 'armor', -.02, -.02, side * w * .65, new THREE.Euler(0, side * -.32, side * -.08))
        // Armored nacelles stand apart from the wing, giving a mechanical profile.
        add(loft([[-.41, .035, .033], [-.31, .046, .045], [-.10, .036, .033], [.025, .009, .012]]), 'hull', 0, .008, side * w * .57)
        add(loft([[-.34, .027, .02], [-.14, .025, .019], [-.055, .005, .006]]), 'armor', 0, .048, side * w * .57)
        engine(-.41, -.01, side * w * .55, .035)
        if (hero) {
          panel(-.1, .006, side * w * .99, .14, .05, .043)
          for (let i = 0; i < 7; i++) {
            const x = -.30 + i * .023
            slab(x, .073, side * w * .57, .009, .051, .005, 'dark')
            slab(x + .005, .075, side * w * .57, .004, .048, .004, 'metal')
          }
          for (let i = 0; i < 4; i++) {
            panel(-.25 + i * .07, .008, side * w * .81, .052, .039, .008)
            slab(-.22 + i * .07, .014, side * w * .81, .004, .035, .003, 'dark')
          }
          slab(-.36, .014, side * w * .82, .019, .015, .007, 'windows')
          // Dorsal fins and exposed hydraulic lines add readable vertical structure.
          add(loft([[-.37, .004, .016], [-.26, .006, .078], [-.11, .004, .012]]), 'armor', 0, .055, side * w * .59)
          rod(-.2, .03, side * w * .74, .004, .22, 'metal')
        }
      }
      // Canopy frame is larger than the inset glazing and remains visible in backlight.
      add(loft([[-.10, .049, .019], [.026, .056, .04], [.235, .023, .019], [.28, .005, .005]]), 'dark', 0, h + .015)
      add(loft([[-.08, .045, .018], [.03, .05, .036], [.22, .019, .016], [.26, .003, .004]]), 'glass', 0, h + .018)
      if (hero) {
        for (let i = 0; i < 5; i++) slab(-.29 + i * .026, h * 1.12, 0, .012, .07, .006, 'dark')
        for (const x of [-.045, .09]) slab(x, h + .048, 0, .009, .075, .006, 'metal')
        slab(.083, h + .054, 0, .20, .007, .005, 'hull')
        panel(.325, h * .72, 0, .105, .052, .018)
        slab(.38, h * .88, 0, .05, .016, .004, 'accent')
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) slab(.17 + i * .035, h * .64, side * .041, .018, .009, .008, 'dark')
          rod(.30, -h * .55, side * .048, .006, .10, 'metal')
        }
      }
    } else if (family === 'industrial') {
      // Repeated pressure vessels and cargo cradles make industrial roles legible.
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x = -.31 + i * .18
        slab(x, 0, side * w * .81, .15, w * .76, h * 1.8, i % 2 ? 'hull' : 'armor')
        for (const rib of [-1, 1]) {
          slab(x + rib * .05, .005, side * w * .82, .018, w * .8, h * 1.88, 'dark')
          if (hero && (pirate || empire === 'outerrim')) {
            slab(x + rib * .05, h * .97, side * w * .82, .03, .037, .011, 'metal')
            slab(x + rib * .05, h * .978, side * w * .82, .013, .018, .005, 'dark')
            slab(x + rib * .05, -h * .55, side * w * 1.225, .030, .010, .032, 'metal')
          }
        }
        if (hero) slab(x, h * .98, side * w * .82, .09, .012, .005, 'accent')
      }
      slab(.35, h * .65, 0, .19, w, h, 'armor')
      slab(.38, h * 1.16, 0, .08, w * .8, .008, 'glass')
      engine(-.49, -.02, -w * .6, .049)
      engine(-.49, -.02, w * .6, .049)
    } else if (family === 'carrier') {
      // Open, luminous flight corridor between two armored outriggers.
      slab(0, h * .1, 0, .82, w * .85, .015, 'dark')
      for (const side of [-1, 1]) {
        add(loft([[-.49, w * .27, h * .68], [-.35, w * .34, h], [.25, w * .3, h * .7], [.44, w * .13, h * .5]]), 'armor', 0, h * .25, side * w * .86)
        slab(-.04, h * .2, side * w * .45, .71, .007, .006, 'windows')
        engine(-.49, 0, side * w * .88, .053)
        for (let i = 0; i < (hero ? 7 : 3); i++) slab(-.33 + i * .09, h * .2, side * w * .26, .028, .007, .003, 'windows')
      }
    } else if (family === 'support') {
      for (const side of [-1, 1]) {
        rod(-.03, -.02, side * w * .8, .063, .61, 'armor')
        for (let i = 0; i < 5; i++) rod(-.27 + i * .11, -.02, side * w * .8, .066, .014, 'dark')
        engine(-.4, -.02, side * w * .8, .041)
      }
      add(new THREE.SphereGeometry(.075, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 'metal', -.07, h * 1.8)
      rod(-.07, h * 1.3, 0, .008, .19, 'metal', false)
    } else {
      // Main armored battle hull: separated side casemates and broadside machinery.
      const count = hero ? 5 : 3
      for (const side of [-1, 1]) {
        slab(-.035, -.002, side * w * .88, .77, .038, h * .95, 'dark')
        for (let i = 0; i < count; i++) {
          const x = -.32 + i * .66 / count
          panel(x, h * .17, side * w * .87, .54 / count, .057, h * 1.45)
          if (hero) {
            for (let j = 0; j < 3; j++) rod(x, -.018 + j * .019, side * (w + .005), .005, .057, 'metal')
            slab(x, h * 1.05, side * w * .47, .067, .039, .027, i % 2 ? 'hull' : 'armor')
          }
        }
        engine(-.49, -.007, side * w * .55, family === 'capital' ? .055 : .043)
      }
      engine(-.48, h * .14, 0, family === 'capital' ? .055 : .037)

    }

    if (!small) {
      // Naval bridge rises aft of the weapon line, with a luminous inset wraparound.
      slab(-.23, h * 1.45, 0, .16, w * .7, h * .8, 'hull')
      slab(-.245, h * 1.97, 0, .12, w * .61, h * .3, 'dark')
      slab(-.235, h * 2.16, 0, .15, w * .87, .023, 'armor')
      slab(-.171, h * 1.99, 0, .006, w * .56, .012, 'glass')
      if (hero) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 8; i++) slab(-.295 + i * .014, h * 1.99, side * w * .315, .006, .004, .005, 'windows')
          rod(-.25, h * 2.45, side * .035, .002, .1, 'metal', false)
          for (let i = 0; i < 12; i++) slab(-.35 + i * .058, -h * .14, side * w * .93, .011, .003, .004, 'windows')
        }
        rod(-.22, h * 2.8, 0, .002, .12, 'metal', false)
        slab(-.22, h * 3.1, 0, .035, .065, .012, 'dark')
      }
    }

    if (empire === 'pirate') {
      // Stolen frames, blackened salvage armor and irregular red/ochre repair
      // plates. This is heavier and more jagged than the Rim's lean fast craft.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = -.32 + i * .18 + (side > 0 ? .035 : 0)
          const lean = (i % 2 ? .13 : -.16) * side
          add(loft([[-.09, .025, .024], [-.065, w * .27, h * .52], [.055, w * .23, h * .40], [.12, .007, .006]]),
            (i + (side > 0 ? 1 : 0)) % 3 === 0 ? 'metal' : 'armor', x, h * .4, side * w * .84, new THREE.Euler(lean, side * .09, -.08))
          slab(x - .02, h * 1.0, side * w * .6, .09, .033, .012, i % 2 ? 'accent' : 'dark')
          if (hero) for (const offset of [-1, 1]) rod(x + offset * .035, h * 1.10, side * w * .61, .006, .009, 'metal', false)
        }
      }
      // The salvaged dorsal mast and one overplated prow give an asymmetric
      // profile even when the viewer cannot resolve rivets or painted panels.
      add(loft([[-.11, .01, .024], [-.03, .025, h * 1.12], [.07, .008, h * .24]]), 'dark', -.25, h * 1.10, -w * .35, new THREE.Euler(.17, 0, -.15))
      slab(.34, h * .85, w * .28, .22, w * .59, .023, 'accent')
      slab(.20, h * .84, -w * .38, .13, w * .41, .02, 'metal')
      rod(-.28, -h * .3, w * 1.10, .023, .34, 'dark')
      rod(-.31, -h * .3, w * 1.10, .026, .06, 'metal')
    }
    } // default empire / role assembly
    const { deckAt, detailSurfaces } = fitHardware()
    if (salvage) {
      // Donor panels sit on supported deck areas, with a dark gasket and a
      // contrasting retaining strip. Fewer, larger repairs tell a clearer
      // construction story than scattered blocks on arbitrary hull slopes.
      const colors: MaterialName[] = ['armor','hull','metal','hull','dark']
      for (let i=0; i<(hero?10:4); i++) {
        const x=-.35+random()*.65, side=i%2?1:-1
        const z=side*w*(.33+random()*.4), length=.09+random()*.09, breadth=.032+random()*.035
        const supports = [deckAt(x,z)]
        for (const fore of [-1,1]) for (const flank of [-1,1]) supports.push(deckAt(x+fore*length*.48,z+flank*breadth*.48))
        const deck = Math.max(...supports)
        if (!Number.isFinite(deck) || supports.some(value => !Number.isFinite(value)) || deck-Math.min(...supports)>.004) continue
        slab(x,deck+.002,z,length+.008,breadth+.008,.004,'dark')
        slab(x,deck+.007,z,length,breadth,.008,colors[i%colors.length])
        slab(x+length*.34,deck+.012,z,.012,breadth*.92,.004, i%2?'metal':'hull')
        if(hero) for (const flank of [-1,1]) rod(x+length*.34,deck+.016,z+flank*breadth*.30,.0025,.004,'metal',false)
      }
      if (pirate) {
        slab(-.12,h*.14,w*.91,.23,.033,h*.8,'metal')
        rod(-.28,h*1.8,-w*.44,.003,.18,'dark',false)
      }
    }
    const detailExclusions = [...batches.values()].flatMap(pieces=>pieces).filter(geometry=>
      (geometry.getAttribute('cinemaMount')?.getX(0) ?? -1)>=0).map(geometry=>{
        geometry.computeBoundingBox();return geometry.boundingBox!.clone()
      })
    group.userData.scaleDetails = addShipScaleDetails({surfaces:detailSurfaces,worldSize,family,empire,seed,hero,
      exclusions:detailExclusions,add:(geometry,material)=>add(geometry,empire === 'voidborn' && material === 'hull' ? 'metal' : material)})
  }

  if (pirate || empire === 'outerrim') {
    const heated: MaterialName[] = pirateCrystal ? ['dark', 'metal'] : ['hull', 'armor', 'dark', 'metal']
    applyEngineHeat(heated.map(key => materials[key]), engineHeatCenters)
  }
  const shadows=rig.mounts.length?createWeaponShadowMaterials(rig):undefined
  if(hero&&rig.mounts.length) bindWeaponHullClearance(rig,[...batches.entries()].filter(([key])=>['hull','armor','dark','metal'].includes(key)).flatMap(([,geometries])=>geometries))
  for (const [key, geometries] of batches) {
    const merged = mergeGeometries(geometries, false)
    for (const geometry of geometries) geometry.dispose()
    if (merged) {
      if(rig.mounts.length) applyWeaponRig(materials[key],rig)
      const mesh = new THREE.Mesh(merged, materials[key])
      if(shadows) { mesh.customDepthMaterial=shadows.depth;mesh.customDistanceMaterial=shadows.distance;mesh.frustumCulled=false }
      // Keep the inner crystal behind the armor as their mesh centers cross in camera space.
      if (key === 'hull' && materials[key].transparent) mesh.renderOrder = -1
      mesh.name = key
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
  }
  // Families may not use every palette entry; dispose those immediately.
  for (const key of Object.keys(materials) as MaterialName[]) if (!batches.has(key)) materials[key].dispose()
  if(family!=='station' && family!=='creature' && family!=='repeater') addRetrothrusters(group,appearance,seed,hero)
  return group
}
