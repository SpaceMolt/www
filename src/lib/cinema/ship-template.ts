import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as THREE from 'three'

/** Flatten one material batch for the shared distant-fleet mesh. The returned
 * geometry is owned by the caller; the source geometry/material stay intact. */
export function bakeShipTemplateGeometry(source: THREE.BufferGeometry, material: Pick<THREE.MeshStandardMaterial, 'color' | 'vertexColors'>, matrixWorld: THREE.Matrix4, alpha?: number): THREE.BufferGeometry {
  let geometry = source.clone()
  if (geometry.index) { const flat = geometry.toNonIndexed(); geometry.dispose(); geometry = flat }
  const components = material.vertexColors ? geometry.getAttribute('color') : undefined
  for (const key of Object.keys(geometry.attributes)) if (key !== 'position' && key !== 'normal') geometry.deleteAttribute(key)
  const stride = alpha === undefined ? 3 : 4
  const colors = new Float32Array(geometry.getAttribute('position').count * stride)
  for (let vertex = 0; vertex < colors.length / stride; vertex++) {
    // Attribute accessors decode normalized byte colors as linear 0..1 values.
    // This matches Three's diffuse material tint multiplied by vertex paint.
    colors[vertex * stride] = material.color.r * (components?.getX(vertex) ?? 1)
    colors[vertex * stride + 1] = material.color.g * (components?.getY(vertex) ?? 1)
    colors[vertex * stride + 2] = material.color.b * (components?.getZ(vertex) ?? 1)
    if (alpha !== undefined) colors[vertex * stride + 3] = alpha
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, stride))
  geometry.applyMatrix4(matrixWorld)
  return geometry
}

/** Consume a distant template and batch all its surfaces into one draw. */
export function createFleetMesh(template: THREE.Group, count: number) {
  template.updateMatrixWorld(true)
  // The crystal and the opaque fittings share a draw. Only crystal designs
  // need a fourth color component. Preserve full alpha on welded scrap.
  const crystal = template.children.some(part => part instanceof THREE.Mesh &&
    (part.name === 'hull' || part.name === 'armor') && part.material.transparent)
  const pieces: THREE.BufferGeometry[] = []
  template.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    if (!object.userData.engine) {
      const alpha = crystal ? (object.name === 'hull' || object.name === 'armor' ? .72 : 1) : undefined
      pieces.push(bakeShipTemplateGeometry(object.geometry, materials[0], object.matrixWorld, alpha))
    }
    object.geometry.dispose()
    for (const material of materials) material.dispose()
  })
  const geometry = mergeGeometries(pieces)!
  for (const piece of pieces) piece.dispose()
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: crystal, metalness: crystal ? .18 : .35, roughness: crystal ? .34 : .6,
  })
  // X controls cloak coverage. Y switches off the glow on disabled hulls.
  geometry.setAttribute('cinemaVisibility', new THREE.InstancedBufferAttribute(new Float32Array(count*2).fill(1),2).setUsage(THREE.DynamicDrawUsage))
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cinemaVisibility; varying vec2 vCinemaVisibility;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCinemaVisibility=cinemaVisibility;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCinemaVisibility;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(vCinemaVisibility.x<.999 && fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>vCinemaVisibility.x) discard;`)
    // At fleet scale a violet core and glancing cyan rim read better than
    // subpixel mineral veins. The alpha mask leaves the metal unlit.
    if (crystal) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (diffuseColor.a < .99) {
        float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
        float rim = edge * edge;
        diffuseColor.a += .16 * rim;
        totalEmissiveRadiance += (vec3(.055,.012,.125) + vec3(.08,.32,.68)*rim)
          * vCinemaVisibility.x * vCinemaVisibility.y;
      }`)
  }
  material.customProgramCacheKey = () => crystal ? 'cinema-fleet-crystal-v1' : 'cinema-fleet-cloak-v2'
  return new THREE.InstancedMesh(geometry,material,count)
}
