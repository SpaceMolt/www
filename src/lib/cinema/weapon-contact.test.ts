import { expect, test } from 'bun:test'
import { BoxGeometry, Group, Mesh, Vector3 } from 'three'
import { weaponContact } from './weapon-contact'

const scale = new Vector3(.63,.32,.46)
test('shield contact is on the incoming side of a nonuniform field', () => {
  for (const direction of [new Vector3(4,1,-2), new Vector3(0,-1,0), new Vector3(-1,0,0), new Vector3()]) {
    const { field, shell, armor, axis } = weaponContact(direction, null, scale, false)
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
  for (const x of [1,-1]) {
    const hit = weaponContact(new Vector3(x,0,0), model, scale, true)
    expect(hit.armor.x).toBeCloseTo(x*.35)
    expect(hit.armor.y).toBeCloseTo(.06)
    expect(hit.shell.x*x).toBeGreaterThan(.6)
  }
})
