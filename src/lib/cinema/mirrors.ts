import * as THREE from 'three'

// Reflections sample the actual sky and stationary scenery. Capture once from
// the battlefield, never from each facet, ship or frame. The largest current
// flash is projected separately, so impacts can glint even on a paused seek.
export const mirrorShader = `
  uniform samplerCube cinemaReflection;
  uniform vec4 reflectedFlash;
  uniform vec3 flashTint;
  vec3 mirrorRadiance(vec3 r, vec3 world) {
    vec3 sky = textureCube(cinemaReflection,r).rgb;
    // A narrow band of starlight keeps mirrors legible facing deep space.
    float horizon = r.y + .23*r.x;
    float edge = exp(-abs(horizon+.08)*34.);
    float sun = max(0.,dot(r,normalize(vec3(-400.,260.,170.))));
    vec3 light = sky*2.45 + vec3(.041,.068,.113)*smoothstep(-.08,-.074,horizon)
                 + vec3(.36,.59,.92)*edge + vec3(.76,.73,.7)*(pow(sun,14.)*.52+pow(sun,180.)*4.);
    vec3 toFlash = reflectedFlash.xyz-world;
    float t = max(0.,dot(r,toFlash));
    vec3 miss = toFlash-r*t;
    float spread = reflectedFlash.w*reflectedFlash.w;
    return light + flashTint * (spread / (spread + 30.*dot(miss,miss) + .001));
  }
`

export function mirrorProbe(renderer: THREE.WebGLRenderer, sky: THREE.Group, landmark?: THREE.Mesh) {
  const target = new THREE.WebGLCubeRenderTarget(256, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  })
  const capture = new THREE.Scene()
  const stars = sky.clone()
  stars.position.setScalar(0)
  capture.add(stars, new THREE.HemisphereLight(0xddecff, 0x433d37, 1.6))
  if (landmark) capture.add(landmark.clone())
  const camera = new THREE.CubeCamera(1, 14000 * stars.scale.x, target)
  try {
    camera.update(renderer, capture)
  } catch (error) {
    target.dispose()
    throw error
  } finally {
    // Clones own their instance buffers but share geometry and materials with the scene.
    capture.traverse(object => {
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
  }
  return target
}

export function applyMirror(material: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>, instanced = false) {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + (instanced ? '|mirror-fleet' : '|mirror')
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n'+mirrorShader)
      .replace('#include <opaque_fragment>', `
        vec3 eyeRay = reflect(-normalize(vViewPosition), normal);
        vec3 reflectedRay = inverseTransformDirection(eyeRay, viewMatrix);
        vec3 worldPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
        // Only silver plates reflect. The instanced template retains its ore
        // and dark backing in the same draw, distinguished by the base paint.
        float mirrorWeight = ${instanced ? 'step(.19,vColor.r)' : '1.'};
        vec3 silver = mirrorRadiance(reflectedRay,worldPoint) * diffuseColor.rgb;
        outgoingLight = mix(outgoingLight, silver + outgoingLight*.24, mirrorWeight);
        #include <opaque_fragment>`)
  }
}
