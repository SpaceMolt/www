import { afterEach, expect, test } from 'bun:test'
import { BoxGeometry, Group, type Material, Mesh, Raycaster, Vector3 } from 'three'
import { resolveAppearance } from './appearance'
import { repeaterField } from './shield-effects'
import { createShip } from './ships'
import { indexSkin, trackShieldBeam, weaponContact } from './weapon-contact'

const fixtures: Group[] = []
afterEach(() => {
  const materials = new Set<Material>()
  for (const group of fixtures.splice(0)) group.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return
    mesh.geometry.dispose()
    if (mesh.customDepthMaterial) materials.add(mesh.customDepthMaterial)
    if (mesh.customDistanceMaterial) materials.add(mesh.customDistanceMaterial)
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material)
  })
  for (const material of materials) material.dispose()
})

const scale = new Vector3(.63,.32,.46)
test('a beam that damages both shield and hull stops on the side facing the moving muzzle', () => {
  const model = new Group()
  const hull = new Mesh(new BoxGeometry(.7,.22,.3))
  hull.name = 'hull'
  model.add(hull)
  fixtures.push(model)
  const contact = weaponContact(new Vector3(1,0,0), indexSkin(model), scale, true)
  const plate = contact.armor.clone()
  for (const muzzle of [new Vector3(-3,.8,1), new Vector3(3,-1,2), new Vector3(-3,.8,1)]) {
    const endpoint = trackShieldBeam(contact, muzzle, scale)
    const ray = new Raycaster(muzzle, plate.clone().sub(muzzle).normalize()).ray
    expect(ray.distanceToPoint(endpoint)).toBeLessThan(1e-6)
    expect(endpoint.clone().divide(scale).length()).toBeCloseTo(1)
    expect(contact.shell.clone().divide(scale).distanceTo(contact.field)).toBeLessThan(1e-6)
    expect(endpoint.distanceTo(muzzle)).toBeLessThan(plate.distanceTo(muzzle))
    expect(contact.armor).toEqual(plate)
  }
})

test('shield contact is on the incoming side of a nonuniform field', () => {
  for (const direction of [new Vector3(4,1,-2), new Vector3(0,-1,0), new Vector3(-1,0,0), new Vector3()]) {
    const { field, shell, armor, axis } = weaponContact(direction, undefined, scale, false)
    expect(field.length()).toBeCloseTo(1)
    expect(shell.clone().divide(scale).distanceTo(field)).toBeLessThan(1e-6)
    expect(shell.sub(armor).normalize().dot(axis)).toBeCloseTo(1)
  }
})

test('penetration stops at the nearest skin and ignores markings and gun mounts', () => {
  const model = new Group()
  model.position.set(120,-4,600)
  model.rotation.y = 2
  for (const [name, width] of [['hull',.4],['markings',.9],['armor',.7],['metal',.8]] as const) {
    const mesh = new Mesh(new BoxGeometry(width,.22,.3))
    mesh.name = name
    if (name === 'metal') mesh.geometry.setAttribute('cinemaMount',mesh.geometry.getAttribute('uv'))
    model.add(mesh)
  }
  model.updateMatrixWorld()
  const skin = indexSkin(model)
  for (const x of [1,-1]) {
    const hit = weaponContact(new Vector3(x,0,0), skin, scale, true)
    expect(hit.armor.x).toBeCloseTo(x*.35)
    expect(hit.armor.y).toBeCloseTo(.06)
    expect(hit.shell.x*x).toBeGreaterThan(.6)
  }
})

test('a horizontal broadside finds the Sliver even above its thin deck', () => {
  const model = createShip(resolveAppearance('sliver'), 5)
  fixtures.push(model)
  const { armor, shell, axis } = weaponContact(new Vector3(0,0,1), indexSkin(model), scale, true)
  expect(Math.abs(armor.y)).toBeLessThanOrEqual(.045001)
  expect(Math.abs(armor.z)).toBeLessThanOrEqual(.100001)
  expect(Math.abs(armor.y)/.045 + Math.abs(armor.z)/.1).toBeCloseTo(1)
  expect(shell.sub(armor).normalize().dot(axis)).toBeCloseTo(1)
})

test('a shot aimed through an opening lands on solid structure', () => {
  const model = new Group()
  for (const side of [-1,1]) {
    const mesh = new Mesh(new BoxGeometry(.1,.25,.14).translate(side*.25,0,0))
    mesh.name = 'armor'
    model.add(mesh)
  }
  const { armor, shell, axis } = weaponContact(new Vector3(0,0,1), indexSkin(model), scale, true)
  expect(Math.abs(armor.x)).toBeGreaterThan(.19)
  expect(Math.abs(armor.x)).toBeLessThan(.31)
  expect(armor.z).toBeCloseTo(.07)
  expect(shell.sub(armor).normalize().dot(axis)).toBeCloseTo(1)
})

test('indexed station hits match a full raycast across multiple hull sections', () => {
  const station = createShip(resolveAppearance('station','solarian',5,'',5,'station'), 17, 'hero')
  fixtures.push(station)
  const skin = indexSkin(station)
  const surfaces = station.children.filter(child => ['hull','armor','metal','dark'].includes(child.name))
  const start = new Vector3(0,.06,0)
  const scale = new Vector3(1,1,1)
  let hits = 0
  for (let i = 0; i < 8; i++) {
    const axis = new Vector3(Math.cos(i),.7,Math.sin(i)).normalize()
    const ray = new Raycaster(start.clone().addScaledVector(axis,2),axis.clone().negate())
    const expected = ray.intersectObjects(surfaces,false).find(hit => {
      const mounts = (hit.object as Mesh).geometry.getAttribute('cinemaMount')
      return !mounts || (hit.face && mounts.getX(hit.face.a) < 0)
    })
    if (!expected) continue
    const contact = weaponContact(axis,skin,scale,true)
    expect(contact.armor.distanceTo(expected.point)).toBeLessThan(1e-5)
    hits++
  }
  expect(hits).toBeGreaterThan(4)
})

test('Repeater laser contacts land on the first visible facet of each hull', () => {
  for (const body of ['monolith','sliver','pane','spire','slab','spool'] as const) {
    const model = createShip(resolveAppearance(body), 5)
    fixtures.push(model)
    const skin = indexSkin(model)
    const field = new Mesh(repeaterField(body))
    const scale = new Vector3(1,1,1)
    const contact = weaponContact(new Vector3(1,.1,.3), skin, scale, true, field.geometry)
    for (let i=0;i<28;i++) {
      const muzzle = new Vector3(Math.cos(i)*3, Math.sin(i*1.75)*3, Math.sin(i)*3)
      const endpoint = trackShieldBeam(contact, muzzle, scale, field.geometry)
      const ray = new Raycaster(muzzle,contact.armor.clone().sub(muzzle).normalize())
      const [hit] = ray.intersectObject(field)
      expect(hit).toBeDefined()
      expect(endpoint.distanceTo(hit.point)).toBeLessThan(1e-5)
      expect(endpoint.distanceTo(muzzle)).toBeLessThan(contact.armor.distanceTo(muzzle))
    }
    field.geometry.dispose()
    field.material.dispose()
  }
})
