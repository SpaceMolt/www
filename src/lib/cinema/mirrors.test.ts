import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { mirrorProbe } from './mirrors'

for (const fail of [false, true]) {
  test(`mirror capture releases only cloned instance buffers on ${fail ? 'error' : 'success'}`, () => {
    const sky = new THREE.Group()
    const belt = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3)
    sky.add(belt)
    let disposed = 0, shared = 0
    belt.geometry.addEventListener('dispose', () => shared++)
    belt.material.addEventListener('dispose', () => shared++)
    belt.addEventListener('dispose', () => shared++)
    const update = THREE.CubeCamera.prototype.update
    try {
      THREE.CubeCamera.prototype.update = function (_, scene) {
        scene.traverse(object => {
          if (object instanceof THREE.InstancedMesh) object.addEventListener('dispose', () => disposed++)
        })
        if (fail) throw new Error('capture failed')
      }
      const capture = () => mirrorProbe({} as THREE.WebGLRenderer, sky)
      if (fail) expect(capture).toThrow('capture failed')
      else capture().dispose()
      expect(disposed).toBe(1)
      expect(shared).toBe(0)
    } finally {
      THREE.CubeCamera.prototype.update = update
      belt.dispose()
      belt.geometry.dispose()
      belt.material.dispose()
    }
  })
}
