import * as THREE from 'three'

/** A convex armor slab with planar shoulders and bow, rather than a smoothed
 * box. Four octagonal rings preserve the input envelope and central flat deck.
 * All 60 triangles have face normals; material batching is unchanged. */
export function armorPlateGeometry(length:number,width:number,height:number,shoulder=.22,bow=.12):THREE.BufferGeometry {
  const x=length/2,y=height/2,z=width/2
  const edge=Math.min(length,width,height)*.035
  const shoulderWidth=width*shoulder,shoulderHeight=height*shoulder
  const section:[number,number][]=[
    [y,-z+shoulderWidth],[y,z-shoulderWidth],
    [y-shoulderHeight,z],[-y+edge,z],[-y,z-edge],
    [-y,-z+edge],[-y+edge,-z],[y-shoulderHeight,-z],
  ]
  const rings=[[-x,.96],[-x+edge,1],[x-Math.max(edge,length*bow),1],[x,.86]]
  const vertices=rings.flatMap(([at,scale])=>section.map(([up,across])=>new THREE.Vector3(at,up*scale,across*scale)))
  const positions:number[]=[]
  const face=(ia:number,ib:number,ic:number)=>{
    const a=vertices[ia],b=vertices[ib],c=vertices[ic]
    const outward=b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c))
    for(const v of outward>0?[a,b,c]:[a,c,b])positions.push(v.x,v.y,v.z)
  }
  for(let ring=0;ring<3;ring++)for(let side=0;side<8;side++) {
    const a=ring*8+side,b=ring*8+(side+1)%8
    face(a,b,a+8);face(b,b+8,a+8)
  }
  for(const ring of [0,3])for(let side=1;side<7;side++)face(ring*8,ring*8+side,ring*8+side+1)
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.computeVertexNormals()
  return geometry
}

export type Ring = readonly [x: number, halfWidth: number, halfHeight: number, centerY?: number, centerZ?: number]

/** Faceted octagonal cross sections give the hull actual volume and chamfered edges. */
export function loft(rings: readonly Ring[], chamfer = 1): THREE.BufferGeometry {
  const vertices: number[] = []
  const a = 1 - .34 * chamfer, b = 1 - .5 * chamfer
  const section = [[a, 1], [-a, 1], [-1, b], [-1, -b], [-a, -1], [a, -1], [1, -b], [1, b]]
  for (const [x, w, h, cy = 0, cz = 0] of rings) {
    for (const [z, y] of section) {
      vertices.push(x, cy + y * h, cz + z * w)
    }
  }
  const indices: number[] = []
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < 8; j++) {
      const a = i * 8 + j, b = i * 8 + (j + 1) % 8, c = a + 8, d = b + 8
      indices.push(a, c, b, b, c, d)
    }
  }
  for (let j = 1; j < 7; j++) indices.push(0, j, j + 1)
  const end = (rings.length - 1) * 8
  for (let j = 1; j < 7; j++) indices.push(end, end + j + 1, end + j)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  const flat = geometry.toNonIndexed()
  geometry.dispose()
  flat.computeVertexNormals()
  return flat
}

/** Smooth elliptical sections with independent flat end caps. */
export function roundLoft(rings: readonly Ring[], segments: number, exponent = 1) {
  // Exponents below one give a rectangular pressure hull with rounded corners.
  const shape = (v: number) => exponent === 1 ? v : Math.abs(v) < 1e-8 ? 0 : Math.sign(v) * Math.pow(Math.abs(v), exponent)
  const positions: number[] = [], indices: number[] = []
  for (const [x, width, height, y = 0, z = 0] of rings) {
    for (let j = 0; j < segments; j++) {
      const a = j / segments * Math.PI * 2
      positions.push(x, y + shape(Math.sin(a)) * height, z + shape(Math.cos(a)) * width)
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * segments + j, b = i * segments + (j + 1) % segments
    indices.push(a, a + segments, b, b, a + segments, b + segments)
  }
  // Separate cap vertices keep rounded sides smooth and end plates flat.
  for (const end of [0, rings.length - 1]) {
    const ring = rings[end], base = positions.length / 3
    positions.push(ring[0], ring[3] ?? 0, ring[4] ?? 0)
    for (let j = 0; j < segments; j++) {
      const a = j / segments * Math.PI * 2
      positions.push(ring[0], (ring[3] ?? 0) + shape(Math.sin(a)) * ring[2], (ring[4] ?? 0) + shape(Math.cos(a)) * ring[1])
    }
    for (let j = 0; j < segments; j++) {
      const a = base + 1 + j, b = base + 1 + (j + 1) % segments
      if (end === 0) indices.push(base, a, b)
      else indices.push(base, b, a)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
