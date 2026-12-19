import { describe, expect, test } from 'bun:test'
import * as THREE from 'three'
import { buildShipAppearances, resolveAppearance, type ShipEmpire } from './appearance'
import { createShip } from './ships'
import { aimWeaponMount, canAimWeaponMount, weaponMuzzleLocal, type WeaponRig } from './ship-weapons'

function dispose(group: THREE.Group) {
  const materials = new Set<THREE.Material>()
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    if(object.customDepthMaterial) materials.add(object.customDepthMaterial)
    if(object.customDistanceMaterial) materials.add(object.customDistanceMaterial)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
  })
  for (const material of materials) material.dispose()
}

test('Voidborn armor and hull retain translucent violet layers at both detail levels', () => {
  const ships = buildShipAppearances([
    { id: 'apotheosis', class: 'Dreadnought', faction: 'voidborn', scale: 5 },
    { id: 'voidborn_singularity', class: 'Cruiser', faction: 'voidborn', scale: 3 },
  ])
  for (const appearance of Object.values(ships)) for (const detail of ['hero', 'distant'] as const) {
    const model = createShip(appearance, 7, detail)
    try {
      for (const key of ['hull', 'armor']) {
        const mesh = model.getObjectByName(key) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
        const { r, g, b } = mesh.material.color
        expect(b).toBeGreaterThan(r)
        expect(r).toBeGreaterThan(g)
        expect(mesh.material.transparent).toBe(true)
        expect(mesh.material.depthWrite).toBe(true)
      }
    } finally { dispose(model) }
  }
})

test('Voidborn mineral emission follows disabled and cloaked material intensity', () => {
  const group = createShip(resolveAppearance('Cruiser', 'voidborn'), 91)
  try {
    for (const name of ['hull', 'armor', 'glass']) {
      const material = (group.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material
      const shader = { ...THREE.ShaderLib.standard, uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms) }
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
      // Evaluate the actual injected radiance expression per color channel.
      // This catches unconditionally glowing seams even when Three's standard
      // emissive uniform has been zeroed by knockout/capture or scaled by cloak.
      const expression = shader.fragmentShader.match(/totalEmissiveRadiance\s*\+=\s*([^;]*crystalVein[^;]*);/)?.[1]
      expect(expression).toBeDefined()
      const originalIntensity = material.emissiveIntensity
      const evaluate = (scale: number) => {
        material.emissiveIntensity = originalIntensity * scale
        const emissive = material.emissive.clone().multiplyScalar(material.emissiveIntensity)
        return [0, 1, 2].map(channel => {
          const scalar = expression!
            .replace(/vec3\(([^)]+)\)/g, (_, components: string) => components.split(',')[channel].trim())
            .replace(/length\(emissive\)/g, String(new THREE.Vector3(emissive.r, emissive.g, emissive.b).length()))
            .replace(/\bmin\(/g, 'Math.min(').replace(/\bmax\(/g, 'Math.max(')
          return new Function('crystalVein', 'innerLight', `return ${scalar}`)(1, .3) as number
        })
      }
      const active = evaluate(1), cloaked = evaluate(.05), disabled = evaluate(0), overdriven = evaluate(20)
      expect(Math.max(...active)).toBeGreaterThan(.1)
      expect(disabled).toEqual([0, 0, 0])
      for (let channel = 0; channel < 3; channel++) {
        expect(cloaked[channel] / active[channel]).toBeCloseTo(.05, 3)
        expect(overdriven[channel]).toBeCloseTo(active[channel], 5)
      }
    }
  } finally { dispose(group) }
})

test('unresolved Voidborn veins lose coverage instead of glowing more at distance', () => {
  const group = createShip(resolveAppearance('Cruiser', 'voidborn'), 91)
  try {
    const material = (group.getObjectByName('armor') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material
    const shader = { ...THREE.ShaderLib.standard, uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms) }
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    const expression = shader.fragmentShader.match(/float mineralCoverage\s*=\s*([^;]+);/)?.[1]
    expect(expression).toBeDefined()
    const smoothstep = (a: number, b: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    const evaluate = new Function('mineralAA', 'smoothstep', `return ${expression}`) as (footprint: number, smoothstep: (a: number, b: number, x: number) => number) => number
    const footprints = [.003, .008, .02, .04, .06, .08, .16]
    const coverage = footprints.map(footprint => evaluate(footprint, smoothstep))
    expect(coverage[0]).toBeCloseTo(1, 5)
    for (let i = 1; i < coverage.length; i++) {
      expect(coverage[i]).toBeLessThanOrEqual(coverage[i - 1])
      // The wider AA filter cannot add energy before the fine pattern fades out.
      expect(coverage[i] * (.006 + footprints[i])).toBeLessThanOrEqual(.009 + 1e-10)
    }
    expect(coverage.at(-1)).toBe(0)
  } finally { dispose(group) }
})

describe('cinematic ship geometry', () => {
  const classes = ['Fighter', 'Cruiser', 'Dreadnought', 'Fleet Carrier', 'Freighter', 'Scout', 'Logistics', 'Drone', 'Station', 'Creature']
  for (const shipClass of classes) test(`${shipClass} has finite volumetric geometry with a bounded draw budget`, () => {
    const group = createShip(resolveAppearance(shipClass, 'crimson'), 41)
    const bounds = new THREE.Box3().setFromObject(group)
    const size = bounds.getSize(new THREE.Vector3())
    expect(size.x).toBeGreaterThan(.35)
    expect(size.y).toBeGreaterThan(.06)
    expect(size.z).toBeGreaterThan(.1)
    expect(size.length()).toBeLessThan(2)
    expect(group.children.filter(mesh => !mesh.userData.engine && !mesh.userData.retrothruster).length).toBeLessThanOrEqual(7)
    for (const object of group.children) {
      const mesh = object as THREE.Mesh
      const positions = mesh.geometry.getAttribute('position')
      const normals = mesh.geometry.getAttribute('normal')
      expect(positions.count).toBeGreaterThan(2)
      expect(Array.from(positions.array).every(Number.isFinite)).toBe(true)
      expect(Array.from(normals.array).every(Number.isFinite)).toBe(true)
    }
    dispose(group)
  })

  test('empire construction changes physical geometry', () => {
    const empires: ShipEmpire[] = ['solarian', 'voidborn', 'crimson', 'nebula', 'outerrim', 'pirate']
    const signatures = empires.map(empire => {
      const group = createShip(resolveAppearance('Cruiser', empire), 72)
      const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
      // Outer bounds can coincide even when a ram, outriggers and armored trim differ.
      const geometry = group.children.map(object => Array.from((object as THREE.Mesh).geometry.getAttribute('position').array).join(',')).join(';')
      dispose(group)
      return `${size.toArray().join(',')}:${geometry}`
    })
    expect(new Set(signatures).size).toBe(empires.length)
  })

  test('empire silhouettes remain distinct without hero details or illumination', () => {
    const empires: ShipEmpire[] = ['solarian', 'voidborn', 'crimson', 'nebula', 'outerrim', 'pirate']
    for (const shipClass of ['Fighter', 'Cruiser', 'Freighter', 'Carrier']) {
      const outlines = empires.map(empire => {
        const group = createShip(resolveAppearance(shipClass, empire), 12, 'distant')
        const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
        const armor = group.getObjectByName('armor') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
        expect(armor.geometry.getAttribute('position').count).toBeGreaterThan(200)
        expect(group.children.filter(child => !child.userData.engine && !child.userData.retrothruster).length).toBeLessThanOrEqual(7)
        const silhouette = size.toArray().map(value => value.toFixed(3)).join(',')
        dispose(group)
        return silhouette
      })
      expect(new Set(outlines).size).toBe(empires.length)
    }
  })

  test('grown Voidborn hulls and all empire variants have finite normals and bounded volumes', () => {
    for (const empire of ['solarian', 'voidborn', 'crimson', 'nebula', 'outerrim', 'pirate']) {
      for (const shipClass of classes) {
        const group = createShip(resolveAppearance(shipClass, empire), 9)
        const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
        expect(size.length()).toBeLessThan(2)
        for (const object of group.children) {
          const mesh = object as THREE.Mesh
          expect(Array.from(mesh.geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
        }
        dispose(group)
      }
    }
  })

  test('distant models reduce geometry and groups do not share disposable resources', () => {
    const appearance = resolveAppearance('Dreadnought', 'crimson')
    const hero = createShip(appearance, 11)
    const distant = createShip(appearance, 11, 'distant')
    const count = (group: THREE.Group) => group.children.reduce((sum, object) => sum + (object as THREE.Mesh).geometry.getAttribute('position').count, 0)
    expect(count(distant)).toBeLessThan(count(hero) * .6)
    const heroMaterials = new Set(hero.children.map(object => (object as THREE.Mesh).material))
    for (const object of distant.children) expect(heroMaterials.has((object as THREE.Mesh).material)).toBe(false)
    dispose(hero)
    dispose(distant)
  })

  test('seeded construction is stable', () => {
    const appearance = resolveAppearance('Cruiser', 'outerrim')
    const a = createShip(appearance, 103)
    const b = createShip(appearance, 103)
    for (let i = 0; i < a.children.length; i++) {
      expect((a.children[i] as THREE.Mesh).geometry.getAttribute('position').array).toEqual((b.children[i] as THREE.Mesh).geometry.getAttribute('position').array)
    }
    dispose(a)
    dispose(b)
  })
})

describe('creature bodies', () => {
  const bodies = ['whale', 'jelly', 'lobster', 'bug', 'ray', 'eel', 'creature'] as const
  test('every body plan is a distinct, finite, engineless organism that swims', () => {
    const signatures = bodies.map(body => {
      const group = createShip({ ...resolveAppearance('', undefined, 2, '', 1, 'creature'), body }, 5)
      const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
      expect(size.x).toBeGreaterThan(.35)
      expect(size.length()).toBeLessThan(2)
      expect(group.children.some(child => child.userData.engine || child.userData.retrothruster)).toBe(false)
      expect(group.children.length).toBeLessThanOrEqual(7)
      for (const object of group.children) {
        const geometry = (object as THREE.Mesh).geometry
        expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true)
        expect(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
      }
      // One shared clock drives the swim deformation of every creature material.
      const skin = (group.getObjectByName('hull') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material
      const shader = { ...THREE.ShaderLib.standard, uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms) }
      skin.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
      expect(shader.uniforms.cinemaSwim).toBe(group.userData.swim)
      const signature = size.toArray().map(value => value.toFixed(3)).join(',')
      dispose(group)
      return signature
    })
    expect(new Set(signatures).size).toBe(bodies.length)
  })
})

describe('Repeater hulls', () => {
  const hulls = ['sliver', 'pane', 'spire', 'spool', 'monolith', 'slab'] as const
  test('every Repeater class is a distinct, finite mirror machine with no drive', () => {
    const signatures = hulls.map(id => {
      const appearance = resolveAppearance(id)
      expect(appearance.family).toBe('repeater')
      expect(appearance.body).toBe(id)
      const group = createShip(appearance, 5)
      const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
      expect(size.length()).toBeGreaterThan(.4)
      expect(size.length()).toBeLessThan(2)
      expect(group.children.some(child => child.userData.engine || child.userData.retrothruster)).toBe(false)
      expect(group.getObjectByName('windows')).toBeUndefined()
      for (const object of group.children) {
        const geometry = (object as THREE.Mesh).geometry
        expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true)
        expect(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
      }
      const mirror = (group.getObjectByName('hull') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material
      expect(mirror.metalness).toBe(1)
      expect(mirror.roughness).toBeLessThan(.1)
      const cargo = group.getObjectByName('accent') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined
      if (id === 'slab' || id === 'spool') expect(cargo!.material.roughness).toBeGreaterThan(.8)
      const signature = size.toArray().map(value => value.toFixed(3)).join(',')
      dispose(group)
      return signature
    })
    expect(new Set(signatures).size).toBe(hulls.length)
  })

  test('Repeater size follows its hull scale, not the generic default', () => {
    expect(resolveAppearance('monolith').length).toBeGreaterThan(resolveAppearance('pane').length)
    expect(resolveAppearance('pane').length).toBeGreaterThan(resolveAppearance('sliver').length)
  })
})

describe('public appearance projection', () => {
  test('public catalog faction IDs preserve five empire palettes and pirate salvage identity', () => {
    const empires = ['solarian', 'voidborn', 'crimson', 'nebula', 'outerrim', 'pirate'] as const
    const catalog = empires.map(faction => ({ id: `${faction}-hull`, class: 'Cruiser', faction, scale: 3 }))
    const manifest = buildShipAppearances(catalog)
    for (const empire of empires) expect(manifest[`${empire}-hull`].empire).toBe(empire)
    expect(manifest['solarian-hull'].hull).toBe(0x556374)
    expect(manifest['voidborn-hull'].hull).toBe(0x2a0f52)
    expect(manifest['crimson-hull'].hull).toBe(0x8b1a1a)
    expect(manifest['nebula-hull'].hull).toBe(0xb69a56)
    expect(manifest['outerrim-hull'].hull).toBe(0xc4a878)
    expect(manifest['pirate-hull'].hull).toBe(0x633c31)
    expect(manifest['pirate-hull'].hull).not.toBe(manifest['outerrim-hull'].hull)
  })

  test('projects only appearance fields without altering input catalog', () => {
    const catalog = [Object.freeze({ id: 'test', class: 'Cruiser', faction: 'crimson', category: 'Combat', scale: 3, tier: 4, lore: 'A long narrative', price: 500 })]
    const result = buildShipAppearances(catalog)
    expect(result.test.family).toBe('warship')
    expect(result.test.empire).toBe('crimson')
    expect(Object.keys(result.test).sort()).toEqual(['accent', 'beam', 'design', 'empire', 'family', 'height', 'hull', 'hullEmpire', 'length', 'tier'])
    expect(catalog[0].lore).toBe('A long narrative')
  })

  test('scale determines size independently of tier and non-ship kind overrides names', () => {
    expect(resolveAppearance('Cruiser', 'solarian', 3, '', 1).length).toBe(resolveAppearance('Cruiser', 'solarian', 3, '', 5).length)
    expect(resolveAppearance('Cruiser', 'solarian', 4).length).toBeGreaterThan(resolveAppearance('Cruiser', 'solarian', 1).length)
    expect(resolveAppearance('Carrier', 'solarian', 5).length / resolveAppearance('Fighter', 'solarian', 1).length).toBeGreaterThanOrEqual(18)
    expect(resolveAppearance('Unknown historical class', undefined, 2, '', 1, 'creature').family).toBe('creature')
    expect(resolveAppearance('Cruiser', undefined, 2, '', 1, 'drone').family).toBe('drone')
    expect(resolveAppearance('constructor', 'constructor', NaN).empire).toBe('neutral')
    expect(Number.isFinite(resolveAppearance('', undefined, NaN).length)).toBe(true)
  })
})

// Recorded equipment must alter geometry without inventing weapons for an empty fit.
describe('fitted ship hardware', () => {
  const empty = { source: 'modules' as const, weapons: {}, cargo: 0, mining: 0, salvage: 0, sensor: 0, defense: 0, utility: 0 }
  const vertices = (group: THREE.Group) => group.children.reduce((sum, object) => sum + (object as THREE.Mesh).geometry.getAttribute('position').count, 0)
  test('pirate retrofits keep the original Voidborn crystal and add opaque hardware', () => {
    for (const [id, donor] of [['dark_pool', 'voidborn_singularity'], ['no_take_backs', 'palinode']]) {
      const ships = buildShipAppearances([
        { id: donor, class: 'Cruiser', faction: 'voidborn', scale: 3 },
        { id, class: 'Cruiser', faction: 'pirate', scale: 3, based_on: donor },
      ])
      const original = createShip(ships[donor], 7, 'hero', empty)
      const pirate = createShip(ships[id], 7, 'hero', empty)
      try {
        for (const layer of ['hull', 'armor']) {
          const base = original.getObjectByName(layer) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
          const refit = pirate.getObjectByName(layer) as typeof base
          expect(refit.material.color.getHex()).toBe(base.material.color.getHex())
          expect(refit.material.vertexColors).toBe(false)
          expect(refit.geometry.getAttribute('position').count).toBe(base.geometry.getAttribute('position').count)
        }
        const scrap = pirate.getObjectByName('accent') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
        expect(scrap.material.transparent).toBe(false)
        expect(scrap.geometry.getAttribute('color').count).toBe(scrap.geometry.getAttribute('position').count)
        expect(vertices(pirate)).toBeGreaterThan(vertices(original))
      } finally { dispose(original); dispose(pirate) }
    }
  })
  test('Midas mounts recorded defenses and scanners on its structural metal hull', () => {
    const appearance = buildShipAppearances([{ id: 'midas', class: 'Yacht', faction: 'nebula', scale: 3 }]).midas
    const bare = createShip(appearance, 11, 'hero', empty)
    // Its default fit contains three defenses and one scanner. Verify each
    // category independently so one visible assembly cannot hide another lost fit.
    for (const equipment of [{ defense: 3 }, { sensor: 1 }]) {
      const fitted = createShip(appearance, 11, 'hero', { ...empty, ...equipment })
      expect(vertices(fitted)).toBeGreaterThan(vertices(bare))
      dispose(fitted)
    }
    dispose(bare)
  })
  test('an explicitly unarmed combat hull has no fallback turret geometry', () => {
    const appearance = resolveAppearance('Cruiser', 'solarian')
    const bare = createShip(appearance, 22, 'hero', empty), legacy = createShip(appearance, 22)
    expect(vertices(bare)).toBeLessThan(vertices(legacy))
    dispose(bare); dispose(legacy)
  })
  test('different weapon mechanisms produce different physical assemblies', () => {
    const signatures = new Set<string>()
    for (const family of ['laser','beam','railgun','autocannon','flak','plasma','missile','torpedo','disruptor','exotic','mine','kinetic','smartbomb'] as const) {
      const group = createShip(resolveAppearance('Cruiser','crimson'), 1, 'hero', { ...empty, weapons: { [family]: 2 } })
      signatures.add(group.children.map(o=>Array.from((o as THREE.Mesh).geometry.getAttribute('position').array).join(',')).join(';'))
      expect(new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).length()).toBeLessThan(2)
      dispose(group)
    }
    // Continuous beams / pulsed lasers share optics; mines / smartbombs share emitters.
    expect(signatures.size).toBeGreaterThanOrEqual(9)
  })
  test('large heterogeneous fits keep finite geometry and bounded static draw calls', () => {
    for (const empire of ['solarian','nebula','crimson','voidborn','outerrim'] as const) {
      const group = createShip(resolveAppearance('Dreadnought',empire), 7, 'hero', { ...empty, weapons:{laser:8,railgun:8,missile:8,exotic:8},cargo:8,mining:8,salvage:8,sensor:8,defense:8,utility:8 })
      expect(group.children.filter(o=>!o.userData.engine && !o.userData.retrothruster).length).toBeLessThanOrEqual(7)
      expect(new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).length()).toBeLessThan(2)
      for(const o of group.children) expect(Array.from((o as THREE.Mesh).geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true)
      dispose(group)
    }
  })
  test('named and converted hulls remain valid in both detail levels', () => {
    const sources = ['prayer','worship','congregation','comet','concordia','liquidity_event','midas'].map(id=>({id,class:'Freighter',faction:id==='concordia'?'solarian':id==='comet'||id==='liquidity_event'||id==='midas'?'nebula':'outerrim',scale:2}))
    const appearances=buildShipAppearances([...sources,{id:'start_praying',class:'Freighter',faction:'pirate',based_on:'prayer'}])
    for(const appearance of Object.values(appearances)) for(const detail of ['hero','distant'] as const) {
      const group=createShip(appearance,11,detail,empty)
      const size=new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
      expect(size.length()).toBeLessThan(2)
      expect(size.x).toBeGreaterThan(.7)
      for(const o of group.children) expect(Array.from((o as THREE.Mesh).geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
      dispose(group)
    }
  })
})

test('weapon proportions grow with tier while hull scale remains physical', () => {
  const lengths:number[]=[]
  for(const tier of [1,3,5]) {
    const appearance=resolveAppearance('Cruiser','solarian',3,'combat',tier)
    const model=createShip(appearance,1,'hero',{source:'modules',weapons:{railgun:1},cargo:0,mining:0,salvage:0,sensor:0,defense:0,utility:0})
    const mount=model.userData.weaponRig.mounts[0]
    lengths.push(mount.muzzle.distanceTo(mount.pivot))
    expect(appearance.length).toBe(resolveAppearance('Cruiser','solarian',3,'combat',1).length)
    expect(model.children.filter(child=>child.userData.retrothruster).length).toBe(2)
    dispose(model)
  }
  expect(lengths[0]).toBeGreaterThan(.20)
  expect(lengths[1]).toBeGreaterThan(lengths[0])
  expect(lengths[2]).toBeGreaterThan(lengths[1])
})


for (const family of ['autocannon', 'laser'] as const) test(`Shard ${family} mounts clear the hull throughout their legal firing envelope`, () => {
  const appearance = buildShipAppearances([{ id: 'shard', class: 'Miner', category: 'Industrial', faction: 'crimson', scale: 1, tier: 0 }]).shard
  const group = createShip(appearance, 90210, 'hero', { source: 'modules', weapons: { [family]: 2 }, cargo: 0, mining: 0, salvage: 0, sensor: 0, defense: 0, utility: 0 })
  try {
    group.updateMatrixWorld(true)
    const rig = group.userData.weaponRig as WeaponRig
    expect(rig.mounts).toHaveLength(2)
    const hull = group.children.filter(object => !object.userData.engine && !object.userData.retrothruster) as THREE.Mesh[]
    // Back faces detect muzzles embedded inside a closed hull, which a normal
    // front-face raycast can miss. GPU-rotated gun triangles are excluded below.
    for (const mesh of hull) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.side = THREE.DoubleSide
    const ray = new THREE.Raycaster()
    const failures: { mount: number; yaw: number; pitch: number; segment: string; surface: string }[] = []
    let checked = 0
    for (let index = 0; index < rig.mounts.length; index++) {
      const mount = rig.mounts[index]
      for (let yaw = -180; yaw < 180; yaw += 5) for (const pitch of [-10, -5, 0, 5, 10, 30, 60, 90]) {
        const heading = THREE.MathUtils.degToRad(yaw), elevation = THREE.MathUtils.degToRad(pitch)
        const direction = new THREE.Vector3(Math.cos(heading) * Math.cos(elevation), Math.sin(elevation), Math.sin(heading) * Math.cos(elevation))
        const target = mount.pivot.clone().addScaledVector(direction, 10)
        if (!canAimWeaponMount(rig, index, target)) continue
        checked++
        aimWeaponMount(rig, index, target)
        const muzzle = weaponMuzzleLocal(rig, index)!
        // Check both the visible barrel axis and the beam/projectile leaving
        // its animated muzzle. The old recessed mounts fail even at 60deg yaw.
        for (const [segment, origin, far] of [
          ['barrel', mount.pivot, mount.pivot.distanceTo(muzzle)],
          ['shot', muzzle, 10],
        ] as const) {
          ray.set(origin.clone().addScaledVector(direction, .0001), direction)
          ray.far = far
          const blocked = ray.intersectObjects(hull, false).find(hit => {
            if (!hit.face) return false
            const tag = (hit.object as THREE.Mesh).geometry.getAttribute('cinemaMount')
            return !tag || [hit.face.a, hit.face.b, hit.face.c].every(vertex => tag.getX(vertex) < 0)
          })
          if (blocked) failures.push({ mount: index, yaw, pitch, segment, surface: blocked.object.name })
        }
      }
    }
    // A bounded diagnostic avoids drowning the first failing headings in output.
    expect(checked).toBeGreaterThan(500)
    expect(failures.slice(0, 4)).toEqual([])
    expect(failures).toHaveLength(0)
  } finally {
    dispose(group)
  }
})
