import * as THREE from 'three'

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
      reduced,
    },
    vertexShader: `
      varying vec3 localPoint, viewNormal, toEye;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        localPoint = position;
        viewNormal = normalMatrix * normal;
        toEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec3 localPoint, viewNormal, toEye;
      uniform float opacity, time, reduced;
      uniform vec3 color, impact;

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
