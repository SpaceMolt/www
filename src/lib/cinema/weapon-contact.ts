import * as THREE from 'three'

/** Positions in ship-local space, in units of one hull length. The field
 * contact and armor contact lie on the same incoming line of fire. */
export function weaponContact(incoming: THREE.Vector3, model: THREE.Group | null, shieldScale: THREE.Vector3, penetration: boolean) {
  const axis = incoming.clone().normalize()
  if (!axis.lengthSq()) axis.set(1, 0, 0)
  const aim = new THREE.Vector3(0, .06, 0)
  const ray = new THREE.Ray(aim.clone().divide(shieldScale), axis.clone().divide(shieldScale).normalize())
  const field = ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3())!
  const shell = field.clone().multiply(shieldScale)
  const armor = aim.clone().lerp(shell, .47)
  if (model && penetration) {
    // The merged skin vertices already use local coordinates. Query them
    // once per shot, independent of the frame when the viewer first seeks here.
    const probe = new THREE.Raycaster(aim.clone().addScaledVector(axis, 2), axis.clone().negate(), 0, 2.25)
    const hits: THREE.Intersection[] = []
    model.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh) || !['hull','armor','metal','dark'].includes(mesh.name)) return
      const skin = new THREE.Mesh(mesh.geometry, mesh.material)
      skin.raycast(probe, hits)
    })
    let nearest = Infinity
    for (const hit of hits) {
      const mount = (hit.object as THREE.Mesh).geometry.getAttribute('cinemaMount')
      if (mount && hit.face && mount.getX(hit.face.a) >= 0) continue
      if (hit.distance < nearest) {
        nearest = hit.distance
        armor.copy(hit.point)
      }
    }
  }
  return { field, shell, armor, axis }
}
