import * as THREE from 'three'

const aim = new THREE.Vector3(0, .06, 0)

// The merged skin keeps neighboring triangles together. Skip whole runs
// of plates, panels and ribs without building a second copy of the hull.
const run = 12 * 3
export type WeaponSkin = ReturnType<typeof indexSkin>

export function indexSkin(model: THREE.Group, visit?: (vertex: THREE.Vector3) => void) {
  const parts: { geometry: THREE.BufferGeometry; boxes: THREE.Box3[] }[] = []
  const vertex = new THREE.Vector3(), fallback = new THREE.Vector3()
  let best = Infinity
  model.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !['hull','armor','metal','dark'].includes(mesh.name)) return
    const geometry: THREE.BufferGeometry = mesh.geometry
    const position = geometry.getAttribute('position'), mounts = geometry.getAttribute('cinemaMount')
    const count = geometry.index?.count ?? position.count
    const boxes: THREE.Box3[] = []
    for (let start = 0; start < count; start += run) {
      const box = new THREE.Box3()
      for (let i = start; i < Math.min(start + run, count); i++) {
        const v = geometry.index?.getX(i) ?? i
        if (mounts && mounts.getX(v) >= 0) continue
        vertex.fromBufferAttribute(position, v)
        box.expandByPoint(vertex)
        // An open gate or a thin hull can have no skin on the usual aim
        // line. Keep a point on a real plate to aim through in that case.
        const distance = vertex.distanceToSquared(aim)
        if (distance < best) {
          best = distance
          fallback.copy(vertex)
        }
        visit?.(vertex)
      }
      boxes.push(box)
    }
    parts.push({ geometry, boxes })
  })
  return { parts, fallback: best < Infinity ? fallback : undefined }
}

function armorHit({ parts, fallback }: WeaponSkin, axis: THREE.Vector3) {
  const ray = new THREE.Ray(new THREE.Vector3(), axis.clone().negate())
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const hit = new THREE.Vector3(), armor = new THREE.Vector3()
  function cast(point: THREE.Vector3) {
    ray.origin.copy(point).addScaledVector(axis, 2)
    let nearest = Infinity
    for (const { geometry, boxes } of parts) {
      const position = geometry.getAttribute('position'), mounts = geometry.getAttribute('cinemaMount')
      const count = geometry.index?.count ?? position.count
      for (let k = 0; k < boxes.length; k++) {
        if (boxes[k].isEmpty() || !ray.intersectsBox(boxes[k])) continue
        const end = Math.min(count, (k+1)*run)
        for (let i = k*run; i < end; i += 3) {
          const first = geometry.index?.getX(i) ?? i
          if (mounts && mounts.getX(first) >= 0) continue
          a.fromBufferAttribute(position, first)
          b.fromBufferAttribute(position, geometry.index?.getX(i+1) ?? i+1)
          c.fromBufferAttribute(position, geometry.index?.getX(i+2) ?? i+2)
          if (!ray.intersectTriangle(a,b,c,false,hit)) continue
          const distance = ray.origin.distanceToSquared(hit)
          if (distance < nearest) {
            nearest = distance
            armor.copy(hit)
          }
        }
      }
    }
    return nearest < Infinity ? armor : undefined
  }
  return cast(aim) ?? (fallback && (cast(fallback) ?? fallback.clone()))
}

/** Ship-local coordinates in units of one hull length. Trace the shield
 * outward from the armor so both contacts share the incoming line. */
export function weaponContact(incoming: THREE.Vector3, skin: WeaponSkin | undefined, shieldScale: THREE.Vector3, penetration: boolean) {
  const axis = incoming.clone().normalize()
  if (!axis.lengthSq()) axis.set(1, 0, 0)
  const hit = skin && penetration ? armorHit(skin, axis) : undefined
  const ray = new THREE.Ray((hit ?? aim).clone().divide(shieldScale), axis.clone().divide(shieldScale).normalize())
  const field = ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3())!
  const shell = field.clone().multiply(shieldScale)
  const armor = hit ?? aim.clone().lerp(shell, .47)
  return { field, shell, armor, axis }
}
