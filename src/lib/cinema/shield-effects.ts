import * as THREE from 'three'
import type { RepeaterHull } from '../battle/shipGlyphs'

// Cross sections in hull units. Reuse the exact triangles for beam contacts.
// UVs hold two barycentric coordinates for antialiased, luminous facet seams.
export function repeaterField(body: RepeaterHull) {
  type Section = [x: number, height: number, width: number, twist?: number]
  let sections: Section[], sides = 4
  let rotation: THREE.Euler | undefined
  switch (body) {
    case 'sliver':
      sections = [[-.64,0,0],[-.34,.127,.19],[.34,.127,.19],[.64,0,0]]
      break
    case 'pane':
      sides = 8
      sections = [[-.12,0,0],[-.085,.485,.485],[0,.54,.54],[.085,.485,.485],[.12,0,0]]
      rotation = new THREE.Euler(.75,Math.PI/4,Math.PI/2)
      break
    case 'spire':
      sections = [[-.62,0,0], ...Array.from({length:9},(_,i): Section =>
        [(i-4)*.133,.17,.17,i*Math.PI/8]), [.62,0,0]]
      rotation = new THREE.Euler(0,0,1.2)
      break
    case 'monolith':
      sections = [[-.575,0,0],[-.55,.49,.44],[-.46,.58,.53],[.46,.58,.53],[.55,.49,.44],[.575,0,0]]
      break
    case 'slab':
      sides = 6
      sections = [[-.64,0,0],[-.46,.245,.21],[.46,.245,.21],[.64,0,0]]
      break
    case 'spool':
      sides = 8
      sections = [[-.62,0,0],[-.55,.255,.255],[-.38,.3,.3],[0,.17,.17],[.38,.3,.3],[.55,.255,.255],[.62,0,0]]
  }
  const vertices: number[] = [], uv: number[] = []
  const rings = sections.map(([x,h,w,twist = 0]) => Array.from({length:sides},(_,i) => {
    let angle = i*2*Math.PI/sides + twist
    if (body === 'monolith') angle += Math.PI/4
    // Align the clipped corners with the Pane's four mirror tiles.
    if (body === 'pane') angle += Math.PI/8
    return [x,h*Math.cos(angle),w*Math.sin(angle)]
  }))
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < sides; j++) {
    const k = (j+1)%sides, left = rings[i-1], right = rings[i]
    if (i > 1) vertices.push(...left[j],...left[k],...right[j])
    if (i < rings.length-1) vertices.push(...right[j],...left[k],...right[k])
  }
  for (let i=0; i<vertices.length; i+=9) uv.push(0,0,1,0,0,1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  if (rotation) geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(rotation))
  geometry.computeVertexNormals()
  return geometry
}

/** Unit sphere before the ship's ellipsoid scale. A zero impact energizes the
 * whole field, as on capture or knockout. The scene owns the envelope. */
export function createShieldMaterial(reduced: THREE.IUniform<number>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: {
      opacity: { value: 0 },
      time: { value: 0 },
      color: { value: new THREE.Color(0x66dcff) },
      impact: { value: new THREE.Vector3() },
      faceted: { value: false },
      reduced,
    },
    vertexShader: `
      varying vec3 localPoint, viewNormal, toEye, bary;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        localPoint = position;
        bary = vec3(uv, 1.-uv.x-uv.y);
        viewNormal = normalMatrix * normal;
        toEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec3 localPoint, viewNormal, toEye, bary;
      uniform float opacity, time, reduced;
      uniform vec3 color, impact;
      uniform bool faceted;

      // Nearest center of two interleaved rectangular grids. Return distance
      // to its hexagon edge and a stable per-cell discharge delay.
      vec2 cell(vec2 uv) {
        const vec2 pitch = vec2(1., 1.7320508);
        vec2 a = mod(uv + .5*pitch, pitch) - .5*pitch;
        vec2 b = mod(uv, pitch) - .5*pitch;
        vec2 q = dot(a,a) < dot(b,b) ? a : b;
        vec2 id = fract(floor((uv - q)*2./pitch + .5) * vec2(.1431, .1753));
        id += dot(id, id.yx + 19.19);
        q = abs(q);
        return vec2(.5 - max(q.x, dot(q,vec2(.5,.8660254))), fract(id.x * id.y));
      }

      void main() {
        vec3 p = normalize(localPoint);
        float fresnel = 1. - abs(dot(normalize(viewNormal), normalize(toEye)));
        float rim = fresnel*fresnel;
        if (faceted) {
          // A prismatic discharge travels across the plates and leaves a
          // second, violet edge behind the white-hot leading front.
          vec3 pixels = bary / max(fwidth(bary),vec3(.0001));
          float seam = 1.-smoothstep(.35,1.6,min(pixels.x,min(pixels.y,pixels.z)));
          float d = length(localPoint-impact);
          float t = mix(time,.15,reduced);
          float front = d-.018-t*(1.85-.65*t);
          float width = min(.04,fwidth(front));
          float arc = 1.-smoothstep(.002,.012+width,abs(front));
          float echo = 1.-smoothstep(.001,.009+width,abs(front+.083));
          float heat = exp2(-48.*d*d-6.*t);
          float wake = exp2(-12.*abs(front+.03));
          float facet = abs(dot(normalize(viewNormal),vec3(.56,.78,.28)));
          vec3 prism = mix(vec3(.48,.37,1.),vec3(.18,.94,1.),facet);
          vec3 light = prism*((.045+.12*rim+.42*wake)*(.4+facet) + seam*(.54+1.2*wake))
            + vec3(.85,1.,1.)*(1.9*heat+.83*arc) + vec3(.74,.39,1.)*.64*echo;
          gl_FragColor = vec4(light,opacity*(gl_FrontFacing ? 1. : .24));
          return;
        }
        bool global = dot(impact,impact) < .5;
        vec3 axis = global ? vec3(0.,1.,0.) : impact;

        // Lambert equal-area projection around the hit. Unlike sphere UVs,
        // the cells cannot split at the longitude seam. Retire them before
        // they pinch at the pole on the far side.
        vec3 up = abs(axis.y) < .99 ? vec3(0.,1.,0.) : vec3(0.,0.,1.);
        vec3 right = normalize(cross(up, axis));
        float facing = dot(p, axis);
        vec2 uv = vec2(dot(p,right), dot(p,cross(axis,right))) * inversesqrt(max(.06,.5+.5*facing));
        uv *= 7.5;
        vec2 hex = cell(uv);
        float pixel = max(.008, max(length(dFdx(uv)),length(dFdy(uv))));
        float detail = (1.-smoothstep(.22,.67,pixel)) * smoothstep(-.88,-.48,facing);
        float grid = (1.-smoothstep(.015,.034+.68*pixel,hex.x)) * detail;
        float charge = mix(.5,hex.y,detail);

        // The wavefront passes each cell before its stored charge bleeds out.
        // Chord length avoids an acos and keeps the flash centered at t = 0.
        float radius = length(p-axis);
        float age = mix(time,.13,reduced);
        float wave = radius - (.045+age*(2.38-.69*age));
        float contact = exp2(-35.*radius*radius - age*9.);
        float field = 1. - smoothstep(.13,1.52,radius);
        float energy = field * (.18 + .82*exp2(-2.8*age));
        if (global) {
          wave = abs(p.y) - .88*sin(min(age,1.3)*1.21);
          contact = 0.;
          energy = .39;
          field = .74;
        }
        float aa = min(.075,fwidth(wave));
        float crest = 1. - smoothstep(.003,.014+aa,abs(wave));
        float echo = 1. - smoothstep(.002,.012+aa,abs(wave+.142));
        float halo = exp2(-57.*wave*wave);
        float wake = 1. - smoothstep(.03,.32,abs(wave+.16*charge));
        float lit = (energy + wake*(.24+.68*charge)) * (.52+.78*charge);
        float discharge = wake * smoothstep(.68,.96,charge) * (1.-reduced);

        // White ionization at the leading edge, a cooler displaced afterglow
        // and a quiet rim that still outlines the ship at fleet distance.
        float lines = grid * lit;
        float surface = .075*lit + .24*halo + .32*discharge + .95*lines;
        float fringe = rim * (.32+.47*field+.49*halo);
        float heat = 2.6*contact + (1.-reduced)*(.96*crest + .53*lines*halo);
        vec3 radiance = color*(surface+fringe) + mix(color,vec3(1.),.72)*heat
                      + mix(color,vec3(.5,.35,1.),.5)*(.39*echo*(1.-reduced)+.10*halo);
        // Preserve a saturated core when compositing directly to an LDR target.
        float peak = max(1., max(radiance.r,max(radiance.g,radiance.b)));
        gl_FragColor = vec4(radiance/peak, opacity * peak * (gl_FrontFacing ? 1. : .29));
      }
    `,
  })
}
