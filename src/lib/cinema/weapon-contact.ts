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

const shieldRay = new THREE.Ray()
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), surface = new THREE.Vector3()
const unitSphere = new THREE.Sphere(new THREE.Vector3(), 1)

function shieldIntersection(start: THREE.Vector3, axis: THREE.Vector3, shieldScale: THREE.Vector3, field: THREE.Vector3, shell: THREE.Vector3, facets?: THREE.BufferGeometry) {
  shieldRay.origin.copy(start).divide(shieldScale)
  shieldRay.direction.copy(axis).divide(shieldScale).normalize()
  if (facets) {
    // Start outside and take the nearest face. The Spool's waist is concave.
    shieldRay.origin.addScaledVector(shieldRay.direction, 2)
    shieldRay.direction.negate()
    const vertices = facets.getAttribute('position')
    let nearest = Infinity
    for (let i = 0; i < vertices.count; i += 3) {
      v0.fromBufferAttribute(vertices,i)
      v1.fromBufferAttribute(vertices,i+1)
      v2.fromBufferAttribute(vertices,i+2)
      if (!shieldRay.intersectTriangle(v0,v1,v2,false,surface)) continue
      const distance = shieldRay.origin.distanceToSquared(surface)
      if (distance < nearest) {
        nearest = distance
        field.copy(surface)
      }
    }
    if (!Number.isFinite(nearest)) field.copy(start)
  } else shieldRay.intersectSphere(unitSphere, field)
  return shell.copy(field).multiply(shieldScale)
}

/** Ship-local coordinates in units of one hull length. Trace the shield
 * outward from the armor so both contacts share the incoming line. */
export function weaponContact(incoming: THREE.Vector3, skin: WeaponSkin | undefined, shieldScale: THREE.Vector3, penetration: boolean, facets?: THREE.BufferGeometry) {
  const axis = incoming.clone().normalize()
  if (!axis.lengthSq()) axis.set(1, 0, 0)
  const hit = skin && penetration ? armorHit(skin, axis) : undefined
  const field = new THREE.Vector3(), shell = new THREE.Vector3()
  shieldIntersection(hit ?? aim, axis, shieldScale, field, shell, facets)
  const armor = hit ?? aim.clone().lerp(shell, .47)
  return { field, shell, armor, axis }
}

// The muzzle can cross the target during a sustained beam. Keep the armor
// strike fixed, but move the hot spot to the near side of the field.
export function trackShieldBeam(contact: ReturnType<typeof weaponContact>, muzzle: THREE.Vector3, shieldScale: THREE.Vector3, facets?: THREE.BufferGeometry) {
  const { armor, axis, field, shell } = contact
  axis.subVectors(muzzle, armor).normalize()
  if (!axis.lengthSq()) axis.set(1, 0, 0)
  return shieldIntersection(armor, axis, shieldScale, field, shell, facets)
}
