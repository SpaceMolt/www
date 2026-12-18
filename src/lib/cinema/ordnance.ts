import * as THREE from 'three'

/** +Y is the flight axis. Bake a soft key and cold edge reflections once so
 * the entire salvo can share one unlit instanced draw per projectile type. */
export function ordnanceGeometry(kind: 'missile' | 'torpedo' | 'mine'): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const steel = 0x94aabd, ceramic = 0xe3edf4, graphite = 0x263346, gold = 0xffb319
  const normal = new THREE.Vector3(), paint = new THREE.Color()
  const add = (part: THREE.BufferGeometry, color: number, emission = 0) => {
    const base = positions.length / 3
    const points = part.getAttribute('position'), normals = part.getAttribute('normal')
    paint.setHex(color)
    for (let i = 0; i < points.count; i++) {
      positions.push(points.getX(i), points.getY(i), points.getZ(i))
      const { x, y, z } = normal.fromBufferAttribute(normals, i)
      const key = Math.max(0, -.76*x + .32*y + .56*z)
      const rim = Math.max(0, .55*x + .22*y - .8*z)
      const light = emission || .23 + .86*key + .48*rim
      const glint = emission ? 0 : .45*key**12 + .29*rim**8
      colors.push(paint.r*light + glint*.68, paint.g*light + glint*.82, paint.b*light + glint)
    }
    const count = part.index?.count ?? points.count
    for (let i = 0; i < count; i++) indices.push(base + (part.index?.getX(i) ?? i))
    part.dispose()
  }
  // Adjacent open sleeves share their boundary radius. The bands and bevels
  // are part of the silhouette, with no overdraw from hidden end plates.
  const sides = kind === 'torpedo' ? 12 : 10
  const sleeve = (a: number, b: number, bottom: number, top: number, color: number, emission = 0) => {
    const skin = new THREE.CylinderGeometry(top, bottom, b-a, sides, 1, true)
    add(skin.translate(0, (a+b)/2, 0), color, emission)
  }

  if (kind === 'mine') {
    // A faceted charge with a striped retaining belt and eight canted
    // contact probes. Stagger the two crowns to keep all eight tips visible head-on.
    add(new THREE.DodecahedronGeometry(.69), graphite)
    sleeve(-.16, -.1, .61, .69, steel)
    sleeve(-.1, .1, .69, .69, gold)
    sleeve(.1, .16, .69, .61, steel)
    for (const pole of [-1, 1]) {
      add(new THREE.CylinderGeometry(.29, .29, .18, 8).translate(0, pole*.59, 0), 0xdc571b)
      add(new THREE.CylinderGeometry(.17, .17, .04, 8).translate(0, pole*.695, 0), 0xff4422, 2.7)
      for (let i = 0; i < 4; i++) {
        const angle = (i + (pole > 0 ? .5 : 0))*Math.PI/2
        const probe = (part: THREE.BufferGeometry, distance: number) =>
          part.translate(0, distance, 0).rotateZ(pole > 0 ? .96 : Math.PI-.96).rotateY(angle)
        add(probe(new THREE.CylinderGeometry(.085, .162, .45, 6, 1, true), .695), steel)
        add(probe(new THREE.CylinderGeometry(.112, .12, .134, 6), .934), 0x973a1b)
        add(probe(new THREE.OctahedronGeometry(.11), 1.01), 0xff5120, 2.6)
        add(new THREE.BoxGeometry(.145, .23, .12).translate(0, 0, .667).rotateY(angle), graphite)
      }
    }
  } else {
    const heavy = kind === 'torpedo'
    const radius = heavy ? .43 : .242
    // The luminous throat sits just inside the flared lip, facing aft.
    const mouth = new THREE.CircleGeometry(radius*.79, sides, Math.PI/2).rotateX(Math.PI/2)
    add(mouth.translate(0, -1.396, 0), 0xff6619, 2.2)
    const core = new THREE.CircleGeometry(radius*.55, sides).rotateX(Math.PI/2)
    add(core.translate(0, -1.399, 0), 0xffebae, 4.6)
    sleeve(-1.4, -1.36, radius*.78, radius*.91, steel)
    sleeve(-1.36, -1.14, radius*.91, radius*.72, graphite)
    sleeve(-1.14, -1.05, radius*.72, radius, steel)
    sleeve(-1.05, -.84, radius, radius, graphite)
    sleeve(-.84, -.765, radius, radius, gold)
    sleeve(-.765, -.69, radius, radius, graphite)

    if (heavy) {
      // A broad armored casing, exposed guide rails and a blunt optical fuse.
      sleeve(-.69, .71, radius, radius, 0x586b80)
      sleeve(.71, .86, radius, radius, 0xe34819)
      sleeve(.86, .93, radius, radius, graphite)
      sleeve(.93, 1.19, radius, .364, steel)
      sleeve(1.19, 1.31, .364, .247, ceramic)
      sleeve(1.31, 1.35, .247, .166, graphite)
      sleeve(1.35, 1.4, .166, 0, 0x42d9ff, 2.2)
      for (let i = 0; i < 4; i++) {
        const angle = i*Math.PI/2
        add(new THREE.BoxGeometry(.244, 1.07, .092).translate(0, .058, .428).rotateY(angle), graphite)
        add(new THREE.BoxGeometry(.18, .91, .075).translate(0, .064, .466).rotateY(angle), steel)
        add(new THREE.BoxGeometry(.115, .175, .021).translate(0, .374, .505).rotateY(angle), gold)
      }
    } else {
      sleeve(-.69, .46, radius, radius, ceramic)
      sleeve(.46, .516, radius, radius, graphite)
      sleeve(.516, .69, radius, radius, 0xf54b24)
      sleeve(.69, .81, radius, radius*.98, steel)
      sleeve(.81, 1.16, radius*.98, .151, ceramic)
      sleeve(1.16, 1.4, .151, 0, graphite)
    }

    // Shear each fin to put its leading edge behind its root. The dark
    // trailing vanes carry a narrow signal stripe at their outer edge.
    const span = heavy ? .686 : .56
    for (let i = 0; i < 4; i++) {
      const angle = (i+.5)*Math.PI/2
      const fin = (inner: number, outer: number, color: number) => {
        const vane = new THREE.BoxGeometry(.058, 1, 1)
        const p = vane.getAttribute('position')
        for (let j = 0; j < p.count; j++) {
          const z = p.getZ(j) < 0 ? inner : outer
          const t = (z-radius*.85)/(span-radius*.85)
          p.setXYZ(j, p.getX(j), -.791 - .426*t + p.getY(j)*(.694-.425*t), z)
        }
        vane.computeVertexNormals()
        add(vane.rotateY(angle), color)
      }
      fin(radius*.85, span-.049, graphite)
      fin(span-.049, span, gold)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  return geometry
}
