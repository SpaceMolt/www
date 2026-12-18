import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mirrorShader } from './mirrors'
import { buildJumpGate } from './jump-gate'
import { buildMegastructure } from './megastructures'
import { buildStationHull } from './ship-stations'
import { resolveStationAppearance } from './station-appearance'
import type { SpecialHullContext } from './ship-recipes'
import type { CinemaFilm } from './types'

// A landmark has real depth, but needs neither weapon attributes nor a
// separate draw for each alloy. The fourth paint channel carries emission or -1 for mirror glass.
export function buildLandmark({ poi, arena, ships }: Pick<CinemaFilm, 'poi' | 'arena' | 'ships'>) {
  if (arena || !poi) return
  const station = poi.type === 'station' || !!poi.gate_to_system
  if (station && ships.some(s => s.kind === 'station')) return
  if (!station && poi.type !== 'relic') return

  const parts: THREE.BufferGeometry[] = []
  const paint = new THREE.Color()
  let mirrored = false
  function add(source: THREE.BufferGeometry, color: number, light = 0, reflective = false) {
    mirrored ||= reflective
    const g = source.index ? source.toNonIndexed() : source
    if (g !== source) source.dispose()
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
    if (!g.hasAttribute('normal')) g.computeVertexNormals()
    const tint = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 4), 4)
    paint.setHex(color)
    for (let i = 0; i < tint.count; i++) tint.setXYZW(i, paint.r, paint.g, paint.b, reflective ? -1 : light)
    g.setAttribute('paint', tint)
    parts.push(g)
  }

  let tilt = 0, yaw = 0, roll = 0, scale = .56
  if (station) {
    const appearance = resolveStationAppearance(poi.base_id ?? '', poi)
    const { empire, accent, gateOnline } = appearance
    const plating = {
      neutral: 0x8596a1, solarian: 0xb3c1c8, crimson: 0x934339, nebula: 0xe2bf77,
      voidborn: 0x743fb0, outerrim: 0xbba378, pirate: 0x874636,
    }
    const colors = {
      armor: plating[empire], hull: empire === 'nebula' ? 0x122d31 : empire === 'crimson' ? 0x422e35 : appearance.hull, dark: 0x152130, metal: 0x546578,
      glass: empire === 'nebula' ? 0x123739 : accent, windows: empire === 'solarian' ? 0xffe5b2 : empire === 'nebula' ? 0xb4f7ff : accent,
      accent: gateOnline !== undefined ? 0xc88751 : accent,
    }
    const context: Pick<SpecialHullContext, 'hero' | 'add'> = {
      hero: true,
      add(g, material, x = 0, y = 0, z = 0, rotation) {
        if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation))
        add(g.translate(x, y, z), colors[material], material === 'windows' ? 1 : material === 'glass' ? .55 : 0)
      },
    }
    if (gateOnline !== undefined) {
      buildJumpGate(gateOnline, context)
      yaw = .38
      roll = -.21
    } else {
      buildStationHull(appearance, context)
      tilt = .49
      yaw = .41
      roll = .13
      scale = poi.base_type === 'outpost' ? .34 : .49
    }
  } else {
    buildMegastructure(poi.id, add)
    if (!parts.length && poi.class === 'megastructure') buildMegastructure('the_threshold', add)
    if (!parts.length && poi.class === 'alien_artifact') buildMegastructure('the_array', add)
  }
  if (!parts.length) {
    // The remains of a freighter, with a ruptured keel and drifting cargo.
    for (let i = 0; i < 9; i++) {
      const x = i * .104 - .42, y = i > 4 ? -.035 * (i - 4) : 0
      add(new THREE.BoxGeometry(.095, .13, .17).rotateZ(y * 3).translate(x, y, 0), i % 3 ? 0x834838 : 0x62727a)
      add(new THREE.BoxGeometry(.082, .15, .186).rotateZ(y * 3).translate(x, y, 0), 0x383e45)
    }
    for (let i = 0; i < 56; i++) {
      const s = .004 + .02 * (i % 5) / 4
      add(new THREE.BoxGeometry(s * 2, s, s).rotateX(i).rotateZ(i * 7).translate(.37 * Math.sin(i * 3), .25 * Math.sin(i), .21 * Math.cos(i * 5)), 0x928376)
    }
    yaw = .57
    roll = -.36
    scale = .32
  }
  const geometry = mergeGeometries(parts)!
  parts.forEach(g => g.dispose())
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: { MIRRORED: mirrored, POWERED: !!(poi.gate_to_system && poi.gate_online), HABITAT: station && !poi.gate_to_system },
    vertexShader: `
      attribute vec4 paint;
      varying vec4 coat;
      varying vec3 n, view, local;
      void main(){
        coat = paint;
        local = position;
        n = normal;
        vec4 world = modelMatrix * vec4(position, 1.);
        view = (cameraPosition - world.xyz) * mat3(modelMatrix);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec4 coat;
      varying vec3 n, view, local;
      uniform mat4 modelMatrix;
      uniform highp sampler2DShadow sunDepth;
      uniform mat4 sunProjection;
      uniform vec3 light;
      #ifdef MIRRORED
      ${mirrorShader}
      #endif
      float hash(vec3 p){
        p = fract(p*.1031);
        p += dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 V = normalize(view), L = light;
        vec3 shadow = (sunProjection * vec4(local + N*.0013,1.)).xyz*.5+.5;
        shadow.z -= .00024;
        float visibility = texture(sunDepth,shadow);
        float key = max(0., dot(N, L))*visibility;
        float rim = pow(1.-clamp(dot(N,V),0.,1.),3.);
        vec3 R = reflect(-V,N);
        float gleam = pow(max(0.,dot(L,R)),32.);
        float bounce = smoothstep(.15,.56,R.y)*(.3+.7*exp(-abs(R.y-.56)*10.));
        // A few long courses of plating with filtered joints at a distance.
        vec3 cell = local * vec3(25.,69.,29.);
        cell.xz += floor(cell.y)*.43;
        vec3 fw = max(fwidth(cell), vec3(.001));
        vec3 joint = (1.-smoothstep(vec3(0.), fw, abs(fract(cell)-.5))) * (1.-smoothstep(vec3(.15),vec3(.55),fw));
        float panel = hash(floor(cell));
        float fleck = hash(floor(local*275.));
        float metal = (.56+.42*panel+.17*fleck)*(1.-.48*max(max(joint.x,joint.y),joint.z));
        vec3 lit = coat.rgb * metal * (vec3(.025,.037,.072) + vec3(.65,.63,.61)*key + vec3(.065,.12,.23)*bounce);
        lit += vec3(.25,.41,.6)*rim*.085 + vec3(.64,.62,.6)*gleam*metal*visibility;
        lit += vec3(.08,.135,.185)*bounce*metal*(.2+rim);
        #ifdef POWERED
          float r = length(local.xy);
          float inner = max(0.,-dot(N.xy,local.xy)/max(r,.01));
          lit += vec3(.016,.43,.84)*exp(-abs(r-.313)*35.)*(inner+.22);
        #endif
        #ifdef HABITAT
          // Rows of cabins on vertical bulkheads, resolved down to a pixel.
          float deck = local.y*52.;
          float bay = (local.x+local.z)*112.;
          float row = (1.-smoothstep(.03,.17,abs(fract(deck)-.5))) * smoothstep(.01,.12,fwidth(deck));
          float cabin = (1.-smoothstep(.12,.38,abs(fract(bay)-.5)))*(1.-smoothstep(.5,1.,fwidth(bay)));
          float occupied = hash(floor(vec3(bay,deck,0.)));
          lit += vec3(.46,.63,.83)*row*cabin*step(.65,occupied)*step(.38,panel);
        #endif
        vec3 radiance = mix(lit,coat.rgb*1.75,max(0.,coat.a));
        #ifdef MIRRORED
        if (coat.a < 0.) {
          vec3 ray = normalize(mat3(modelMatrix)*R);
          vec3 point = (modelMatrix * vec4(local,1.)).xyz;
          radiance = coat.rgb*mirrorRadiance(ray,point)*(.55+.45*visibility)+lit*.18;
        }
        #endif
        gl_FragColor = vec4(radiance+vec3(.003,.006,.012),1.);
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.set(tilt, yaw, roll, 'ZXY')
  mesh.scale.setScalar(scale)
  mesh.name = poi.id
  return mesh
}

// Static scenery only needs one depth pass. Keep the light in object space
// so the atlas stays valid through camera cuts, seeking and quality changes.
export function bakeLandmarkShadow(renderer: THREE.WebGLRenderer, mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) {
  const size = 1024
  const depth = new THREE.DepthTexture(size, size)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat })
  const camera = new THREE.OrthographicCamera(-.74, .74, .74, -.74, .1, 2)
  const light = new THREE.Vector3(-.82, .55, .24).applyQuaternion(mesh.quaternion.clone().invert()).normalize()
  camera.position.copy(light)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const caster = new THREE.Mesh(mesh.geometry, new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }))
  const previous = renderer.getRenderTarget()
  mesh.material.addEventListener('dispose', () => target.dispose())
  try {
    renderer.setRenderTarget(target)
    renderer.render(caster, camera)
  } finally {
    renderer.setRenderTarget(previous)
    caster.material.dispose()
  }
  mesh.material.uniforms.light = { value: light }
  mesh.material.uniforms.sunDepth = { value: depth }
  mesh.material.uniforms.sunProjection = { value: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse) }
}

// A flared, animated ion sheath hugs both faces of a powered aperture.
// The center stays open. Additive light never writes over a passing ship.
export function gateField(clock: THREE.IUniform<number>) {
  const profile = [[.165, -.136], [.26, -.094], [.318, -.103], [.354, -.12], [.426, -.119]]
  const geometry = new THREE.LatheGeometry([...profile, ...profile.map(([r,z]) => [r,-z]).reverse()]
    .map(([r,z]) => new THREE.Vector2(r,z)), 96).rotateX(Math.PI/2)
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    uniforms: { clock },
    vertexShader: `
      varying vec3 p;
      void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      uniform float clock;
      varying vec3 p;
      void main(){
        float r = length(p.xy);
        float a = atan(p.y,p.x);
        float phase = a*6.-clock*.71;
        float pulse = pow(.5+.5*cos(phase),8.);
        float corona = exp(-abs(r-.306)*30.);
        float coil = .272 + .008*sin(phase*3.)+.008*cos(phase*5.-clock);
        float arc = exp(-abs(r-coil)*460.);
        float filament = pow(.5+.5*cos(a*72.+r*53.+clock),6.);
        float energy = corona*(.19 + pulse*.32 + filament*.08) + arc*(.15+pulse);
        gl_FragColor = vec4(vec3(.042,.62,1.)*energy, smoothstep(.166,.22,r)*(1.-smoothstep(.35,.426,r)));
      }`,
  })
  return new THREE.Mesh(geometry, material)
}
