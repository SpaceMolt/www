import * as THREE from 'three'

// All positions come from replay time. No particle history or per-effect draw calls.
function batch(scene: THREE.Scene, count: number, vertex: string, fragment: string) {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  const attribute = (name: string) => {
    const data = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    geometry.setAttribute(name, data.setUsage(THREE.DynamicDrawUsage))
    return data
  }
  const origin = attribute('origin'), params = attribute('params'), ink = attribute('ink')
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    uniforms: { pixel: { value: 0 } },
    vertexShader: `
      attribute vec4 origin, params, ink;
      varying vec2 p;
      varying vec4 tint;
      varying vec4 data;
      uniform float pixel;
      void main(){
        p = position.xy; tint = ink; data = params;
        vec4 a = viewMatrix * vec4(origin.xyz, 1.);
        ${vertex}
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec4 tint;
      varying vec4 data;
      ${fragment}`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  return {
    geometry, origin, params, ink, material,
    flush() {
      mesh.visible = geometry.instanceCount > 0
      if (mesh.visible) origin.needsUpdate = params.needsUpdate = ink.needsUpdate = true
    },
  }
}

const billboard = `
  a.xy += position.xy * origin.w * .5;
  gl_Position = projectionMatrix * a;
`

export function createCombatEffects(scene: THREE.Scene) {
  // Extrude perpendicular to the projected segment. Work in view space so long
  // misses can cross the near plane without flipping the ribbon inside out.
  const lines = batch(scene, 512, `
    vec4 b = viewMatrix * vec4(params.xyz, 1.);
    vec2 d = a.xy * b.z - b.xy * a.z;
    vec2 normal = vec2(-d.y, d.x) / max(.000001, length(d));
    float t = p.y * .5 + .5;
    vec4 v = mix(a, b, t);
    float radius = max(origin.w, -v.z * pixel / projectionMatrix[1][1]);
    // Interpolate signed distance, not UV, across the tapered trapezoid.
    data.x = mix(1., mix(.07, 1., t), params.w);
    p.x *= data.x;
    v.xy += normal * p.x * radius * 5.;
    gl_Position = projectionMatrix * v;
  `, `
    void main(){
      float d = abs(p.x) / data.x;
      float core = 1. - smoothstep(.028, .19, d);
      float glow = exp2(-6.5*d) * (1. - d);
      float taper = mix(1., smoothstep(-1., .65, p.y), data.w);
      gl_FragColor = vec4(tint.rgb * (glow*1.95 + core*1.8) + vec3(core*.85), tint.a*taper);
    }`)
  const lights = batch(scene, 256, billboard, `
    void main(){
      float d = length(p);
      float hot = exp2(-95.*d*d);
      float haze = exp2(-6.5*d) * (1.-smoothstep(.6,1.,d));
      float flare = exp2(-66.*abs(p.y)) * pow(max(0.,1.-abs(p.x)), 2.) * data.x;
      gl_FragColor = vec4(tint.rgb*(1.5*haze + hot + flare) + vec3(hot*.65), tint.a);
    }`)

  // Advect several scales of noise across a spherical shock front. The outer
  // lobes cool first, leaving incandescent pockets as the fireball breaks up.
  const blasts = batch(scene, 36, billboard, `
    float hash(vec3 p){
      p = fract(p * vec3(.1031, .1030, .0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x+p.y)*p.z);
    }
    float noise(vec3 p){
      vec3 i = floor(p), f = fract(p);
      f = f*f*(3.-2.*f);
      vec3 x = vec3(1,0,0), y = x.zxy, z = x.yzx;
      vec4 a = vec4(hash(i), hash(i+y), hash(i+z), hash(i+y+z));
      vec4 b = vec4(hash(i+x), hash(i+x+y), hash(i+x+z), hash(i+x+y+z));
      vec4 c = mix(a,b,f.x);
      return mix(mix(c.x,c.y,f.y), mix(c.z,c.w,f.y), f.z);
    }
    void main(){
      float r = dot(p,p);
      if(r>=1.) discard;
      float age = data.x;
      vec3 q = vec3(p, sqrt(1.-r)) * (3.5 + age*1.5) + data.y;
      q.z -= age*2.;
      float n = noise(q);
      n += .48*noise(q*2.35 + n*1.8) + .22*noise(q*5.4 + n*3.);
      float heat = max(0., n*.95 + .44 - r*1.32 - age*1.24);
      float edge = smoothstep(0., .3, heat) * (1.-smoothstep(.48,1.,r));
      vec3 fire = tint.rgb * heat*heat*3. + vec3(1.,.83,.58)*smoothstep(.85,1.6,heat)*1.6;
      gl_FragColor = vec4(fire, edge * tint.a * (1.-age));
    }`)
  const color = new THREE.Color()
  let lineBudget = 0, lightBudget = 0, blastBudget = 0, debris = 0
  function line(a: THREE.Vector3, b: THREE.Vector3, width: number, hex: number, opacity = 1, taper = 0, spark = false) {
    // Leave room for the next volley even when a capital ship breaks up.
    if (lines.geometry.instanceCount >= lineBudget || width <= 0 || opacity <= 0) return
    if (spark && debris++ >= lineBudget * .5) return
    const i = lines.geometry.instanceCount++
    lines.origin.setXYZW(i, a.x, a.y, a.z, width)
    lines.params.setXYZW(i, b.x, b.y, b.z, taper)
    color.setHex(hex)
    lines.ink.setXYZW(i, color.r, color.g, color.b, opacity)
  }
  function flash(at: THREE.Vector3, diameter: number, hex: number, opacity: number, flare = 0) {
    if (lights.geometry.instanceCount >= lightBudget || diameter <= 0 || opacity <= 0) return
    const i = lights.geometry.instanceCount++
    lights.origin.setXYZW(i, at.x, at.y, at.z, diameter)
    lights.params.setX(i, flare)
    color.setHex(hex)
    lights.ink.setXYZW(i, color.r, color.g, color.b, opacity)
  }
  function blast(at: THREE.Vector3, diameter: number, hex: number, progress: number, seed: number) {
    if (blasts.geometry.instanceCount >= blastBudget || progress < 0 || progress >= 1) return
    const i = blasts.geometry.instanceCount++
    blasts.origin.setXYZW(i, at.x, at.y, at.z, diameter * (.18 + .82 * Math.sqrt(progress)))
    blasts.params.setXY(i, progress, seed % 257)
    color.setHex(hex)
    blasts.ink.setXYZW(i, color.r, color.g, color.b, 1)
  }
  return {
    line, flash, blast,
    begin(height: number, low: boolean, reduced: boolean) {
      lines.material.uniforms.pixel.value = 1.4 / height
      lineBudget = low ? 128 : 512
      lightBudget = low ? 80 : 256
      blastBudget = reduced ? 0 : low ? 4 : 36
      lines.geometry.instanceCount = lights.geometry.instanceCount = blasts.geometry.instanceCount = debris = 0
    },
    flush() {
      lines.flush()
      lights.flush()
      blasts.flush()
    },
  }
}

/** A soft wake and a thin leading edge. Only the annulus incurs overdraw,
 * even when a capital ship's blast expands beyond the screen. */
export function shockFront() {
  const geometry = new THREE.RingGeometry(.72, 1.04, 96)
  const uv = geometry.attributes.uv
  for (let i=0; i<uv.count; i++) uv.setXY(i, i < 97 ? 0 : 1, .5)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 1
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0,0,256,0)
  for (const [x, alpha] of [[0,0],[.47,.05],[.56,.22],[.61,.06],[.81,.39],[.865,.98],[.9,.24],[1,0]]) {
    gradient.addColorStop(x, `rgba(255,255,255,${alpha})`)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,256,1)
  return { geometry, map: new THREE.CanvasTexture(canvas) }
}
