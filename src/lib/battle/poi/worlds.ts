import { type Ctx, TAU, clamp, ramp, sky, noise, fb, glow, ellipse, line, face, flare, surface, seeded, grad } from './paint'
import { earth, saturn } from './planets'

// These worlds keep the size and lighting of their class with a smaller variation in tilt.
const fixedSize = new Set([
  'garden_world',
  'sync_core',
  'rustfield',
  'starfall_landing',
  'the_interloper',
  'gamma_relay',
  'the_quiet',
  'long_water',
  'glass_mantle',
  'tally',
  'stormband',
  'blue_ledger',
])

// Radius, atmospheric tint, inclination and solar elevation.
type Orbit = [number, string, number, number]
const orbit: Record<string, Orbit> = {
  mercury: [164, '#deae76', 0.06, -0.13],
  venus: [209, '#fda74f', -0.27, 0.27],
  mars: [204, '#ee9569', -0.41, 0.39],
  jupiter: [247, '#ffa66a', -0.24, 0.48],
  uranus: [162, '#6cdaba', -1.35, 0.24],
  neptune: [214, '#296edf', -0.47, 0.22],
  krynn_prime: [221, '#d64038', 0.34, 0.06],
  haven_prime: [245, '#fbae54', -0.36, -0.15],
  terran: [218, '#4690ff', -0.35, 0.43],
  super_terran: [256, '#7178ff', 0.33, 0.27],
  arid: [206, '#df7541', -0.31, 0.34],
  scorched: [183, '#de7842', 0.38, 0.13],
  glacial: [162, '#6bb5da', 0.68, 0.37],
  tundra: [206, '#7a9bf6', 0.23, 0.26],
  ice_world: [196, '#6698bf', -0.37, 0.12],
  oceanic: [229, '#32b7de', 0.33, 0.24],
  lava_world: [209, '#ff470d', 0.38, 0.21],
  hothouse: [226, '#f7ad2b', 0.53, 0.47],
  jovian: [271, '#cabbca', 0.33, 0.35],
  ice_giant: [193, '#226cea', -0.46, 0.41],
  moon: [149, '#6d83a2', 0.51, -0.035],
  half_dust: [214, '#b9845e', 0.3, 0.2],
}

// Compress impact basins toward the limb. Height differences cast the short shadows at each rim.
function relief(n: number, seed: number, id: string, pitted: boolean) {
  const rand = seeded(id + ' relief'),
    r = n / 2
  const h = new Float32Array(n * n)
  for (let j = 0, p = 0; j < n; j++)
    for (let i = 0; i < n; i++, p++) {
      const x = i / r - 1,
        y = j / r - 1,
        z = 1 - x * x - y * y
      if (z <= 0) continue
      const u = x + Math.sqrt(z) * 0.26
      h[p] = fb(u * 13 + seed, y * 14) * 4 + fb(u * 49, y * 52 + seed) * 1.72 + noise(i * 0.7, j * 0.7) * 0.51
    }
  if (pitted)
    for (let k = 0; k < 415; k++) {
      const a = rand() * TAU,
        x = Math.cos(a),
        y = Math.sin(a),
        b = Math.sqrt(rand())
      const z = Math.sqrt(1 - b * b),
        cx = r * (1 + b * x),
        cy = r * (1 + b * y)
      const size = k < 6 ? r * (0.09 + rand() * 0.12) : 1.5 + rand() ** 7 * r * 0.08
      const age = 0.36 + 0.72 * rand()
      const bnd = size * 1.4
      for (let j = Math.max(0, Math.floor(cy - bnd)); j < Math.min(n, cy + bnd); j++)
        for (let i = Math.max(0, Math.floor(cx - bnd)); i < Math.min(n, cx + bnd); i++) {
          const u = ((i - cx) * x + (j - cy) * y) / z,
            v = (j - cy) * x - (i - cx) * y
          const t = Math.sqrt(u * u + v * v) / size + noise(i / 5, j / 5) * 0.063
          if (t >= 1.37) continue
          const bowl = -ramp(1, 0.53, t) + 0.39 * ramp(0.182, 0, t)
          const lip = ramp(0.72, 0.97, t) * ramp(1.37, 0.97, t)
          h[j * n + i] += Math.min(size * 0.44, 6) * age * (bowl + lip * 0.68)
        }
    }
  return h
}

// Difference between the two nearest cell distances. Distort coordinates for natural fractures.
function seam(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y)
  let near = 10,
    far = 10
  for (let i = a - 1; i < a + 2; i++)
    for (let j = b - 1; j < b + 2; j++) {
      const dx = x - i - 0.5 - noise(i, j) * 0.84,
        dy = y - j - 0.5 - noise(j + 71, i) * 0.84
      const d = dx * dx + dy * dy
      if (d < near) {
        far = near
        near = d
      } else if (d < far) far = d
    }
  return Math.sqrt(far) - Math.sqrt(near)
}

function ring(c: Ctx, id: string, r: number, tilt: number, back: boolean) {
  c.save()
  c.rotate(tilt)
  c.scale(1, id === 'uranus' ? 0.22 : 0.244)
  const rand = seeded(id)
  for (const d of [1.28, 1.36, 1.42, 1.58, 1.59, 1.71]) {
    for (let i = 0; i < 4; i++) {
      const a = back ? Math.PI : 0
      c.strokeStyle = i ? '#87b5c2' : '#e1f8ff'
      c.lineWidth = i === 0 ? 1.17 : 0.75
      c.globalAlpha = (i === 0 ? 0.72 : 0.31) * (0.64 + 0.35 * rand())
      c.beginPath()
      c.arc(0, 0, r * d + i * 1.24, a + (d > 1.7 && !back ? 0.81 : 0), a + Math.PI)
      c.stroke()
    }
  }
  c.restore()
}

export function world(c: Ctx, id: string, cls: string) {
  if (id === 'earth') return earth(c)
  if (id === 'saturn') return saturn(c)
  const rand = seeded(id),
    seed = rand() * 185
  const custom = Object.hasOwn(orbit, id)
  const [baseRadius, col, incl, slope] = custom ? orbit[id] : Object.hasOwn(orbit, cls) ? orbit[cls] : orbit.terran
  const generic = !custom && !fixedSize.has(id)
  const r = generic ? Math.round(baseRadius * (0.84 + 0.23 * rand())) : baseRadius
  const [R, G, B] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16))
  const tilt = incl + (custom ? 0 : (rand() - 0.5) * (generic ? 1.02 : 0.2))
  const sunElevation = slope + (generic ? (rand() - 0.6) * 0.73 : 0)
  const tint = generic ? (rand() - 0.5) * 0.44 : 0
  const ca = Math.cos(tilt),
    sa = Math.sin(tilt)
  const split = id === 'half_dust',
    haven = id === 'haven_prime',
    krynn = id === 'krynn_prime',
    mars = id === 'mars'
  const sync = id === 'sync_core',
    relay = id === 'gamma_relay',
    glass = cls === 'lava_world'
  const moon = cls === 'moon',
    pitted = moon || cls === 'scorched' || cls === 'glacial'
  const rock = pitted || cls === 'arid' || cls === 'tundra' || cls === 'ice_world' || krynn || mars
  const giant = cls === 'jovian',
    ice = cls === 'ice_giant',
    hot = cls === 'hothouse',
    ocean = cls === 'oceanic'
  const neptune = id === 'neptune',
    uranus = id === 'uranus',
    jupiter = id === 'jupiter',
    venus = id === 'venus'
  const rings = ice && !neptune
  const cx = split ? 709 : rings ? 685 : 713 + Math.round(rand() * 39),
    cy = split ? 280 : rings ? 279 : 294 + Math.round(rand() * 33)
  sky(c, [R * 0.45, G * 0.49, B * 0.56], -0.5 + rand(), seed)
  if (id === 'mercury' || glass) glow(c, -15, -21, 578, '#ff9933', 0.5)
  if (moon) glow(c, 238, 425, 330, '#578aff', 0.21)
  c.save()
  c.translate(cx, cy)
  if (!split) glow(c, -r * 0.51, -r * 0.44, r * 1.54, col, 0.43)
  else glow(c, 89, -6, 218, '#cb774e', 0.4, 0.68, -tilt)
  if (rings) ring(c, id, r, tilt, true)

  // Include the small scattering layer in this pass to keep the night limb dark.
  const n = Math.round(r * (rock ? 0.84 : 0.8)) * 2,
    rad = n / 2,
    w = n + 32
  const tile = surface(w, w),
    im = tile.createImageData(w, w),
    d = im.data
  const h = rock ? relief(n, seed, id, pitted) : null
  const haze = pitted || split ? 0.025 : glass ? 0.47 : rock ? 0.48 : 0.85
  const sunX = -0.832,
    sunY = -0.413
  for (let j = -16, p = 0; j < n + 16; j++)
    for (let i = -16; i < n + 16; i++, p += 4) {
      const x = (i + 0.5) / rad - 1,
        y = (j + 0.5) / rad - 1,
        q = 1 - x * x - y * y
      const u = x * ca + y * sa,
        v = y * ca - x * sa
      const faceR = split ? Math.sqrt((u * u) / 0.204 + v * v) : 2
      if (split && u > 0 && faceR > 1) continue
      const direct = x * sunX + y * sunY
      if (q <= 0) {
        if (q < -0.21 || direct < -0.13) continue
        d[p] = R
        d[p + 1] = G
        d[p + 2] = B
        d[p + 3] = haze * ramp(-0.13, 0.88, direct) * 203 * Math.exp(q * 23)
        continue
      }
      const z = Math.sqrt(q),
        sun = direct + z * sunElevation
      if (
        sun < -0.21 &&
        !split &&
        !glass &&
        !sync &&
        !relay &&
        !mars &&
        !haven &&
        !krynn &&
        id !== 'mercury' &&
        id !== 'rustfield'
      ) {
        d[p] = 2
        d[p + 1] = 4
        d[p + 2] = 9
        d[p + 3] = 255 * clamp(q * r * 0.67)
        continue
      }
      const a = u * (1.27 - z * 0.32),
        b = v * (1.19 - z * 0.24)
      const grain = noise(i * 0.85, j * 0.85)
      const t = fb(seed + a * 3.14, b * 3.35),
        rough = noise(i * 0.23 + seed, j * 0.26)
      let red = 0,
        green = 0,
        blue = 0,
        emR = 0,
        emG = 0,
        emB = 0,
        cover = 0
      let shade = 1
      const night = ramp(0.17, -0.18, sun)
      if (split && faceR < 1) {
        const m = fb(u * 19, v * 11)
        const k = faceR + noise(a * 38, b * 36) * 0.014 + m * 0.068
        const plume = fb(u * 18 + m * 3, v * 8 + 3 * t) * 0.39 + 0.18 * rough
        const heat = ramp(0.86, 0.32, k) + ramp(0.981, 1, faceR) * 0.63 + 0.52 * ramp(0.26, 0.245, k)
        const eddy = plume * ramp(0.98, 0.54, k)
        const vein = 22 * noise(k * 99, 21) + 11 * Math.sin(33 * k) + 37 * rough
        d[p] = 56 + vein + heat * 236 + eddy * 518
        d[p + 1] = 17 + vein * 0.38 + heat * 136 + eddy * 421
        d[p + 2] = 17 + vein * 0.32 + heat ** 4 * 29 + eddy * 193
        d[p + 3] = 255
        continue
      }
      if (giant || ice || hot) {
        // Wind shear rolls the latitudinal bands around the vortex and its wake.
        const lat = v * 0.963 - z * 0.236
        const xx = u + (neptune ? 0.07 : 0.255),
          yy = (lat - (neptune ? -0.44 : 0.121)) * 1.8
        const dist = Math.sqrt(xx * xx + yy * yy)
        const spin = dist < 0.51 ? 3.17 * Math.exp(-dist * dist * 19) : 0
        const sn = Math.sin(spin),
          cs = Math.cos(spin)
        const wx = u + xx * (cs - 1) - yy * sn,
          wy = lat + (yy * (cs - 1) + xx * sn) / 1.8
        const shear = fb(wx * 4 + z + seed, wy * 10 + t * 2) + 0.25 * noise(wx * 65, wy * 105)
        const f = wy + (hot ? 0.13 : 0.037) * shear + 0.008 * rough
        const belt = noise(f * 6, seed) * 0.67 + noise(f * 18, 2) * 0.33 + noise(f * 75, 22) * 0.19 + 0.095 * noise(f * 166, 36)
        const streak = fb(wx * 5 + seed + shear * 2, f * 52 + shear * 1.5) * 55 + grain * 9
        if (hot) {
          const bands = fb(a * 3 + shear, b * 6 + t * 3 + seed) + 0.18 * Math.sin(f * 17 + shear * 4) + 0.37 * belt
          const l = streak * 0.83 + bands * 169
          red = 238 + l * 0.36
          green = (venus ? 183 : 190) + l * 0.86
          blue = (venus ? 114 : 42) + l * 1.17
        } else if (ice) {
          const ledge = !neptune && !uranus ? ramp(0.064, 0.012, Math.abs(f)) : 0
          const cloud = ledge * 0.72 + ramp(0.28, 0.48, belt + 0.29 * shear + streak * 0.005) * 0.6
          const shade = uranus ? 0.72 + 0.24 * f + 0.18 * belt : 0.9 + 0.48 * belt - 0.72 * Math.abs(f)
          const w = streak * 0.37 + 239 * cloud
          red = (uranus ? 166 : 26) * shade + w
          green = (uranus ? 255 : neptune ? 103 : 150) * shade + w
          blue = (uranus ? 260 : 290) * shade + w
          if (neptune) {
            const wisps =
              ramp(0.16, 0.39, noise(f * 67, wx * 2) + 0.078 * streak) *
              ramp(0.07, 0.2, Math.abs(f + 0.46)) *
              ramp(0.48, 0.19, Math.abs(f + 0.46))
            red += wisps * 72
            green += wisps * 69
            blue += wisps * 59
            const dark = ramp(0.15, 0.084, dist + shear * 0.042) * 0.76
            red *= 1 - dark
            green *= 1 - dark
            blue *= 1 - dark
          }
        } else {
          const t = ramp(-0.37, 0.34, belt + Math.cos(f * 21) * 0.24) + shear * 0.19
          const l = streak + rough * 18
          red = (jupiter ? 151 : 62) + t * (jupiter ? 106 : 190) + l
          green = (jupiter ? 68 : 85) + t * (jupiter ? 161 : 141) + l
          blue = (jupiter ? 32 : 111) + t * (jupiter ? 165 : 85) + l
          if (jupiter) {
            const spot = ramp(0.224, 0.17, dist + shear * 0.03)
            const swirls = 23 * Math.sin(dist * 101 + shear * 6 + Math.atan2(yy, xx) * 2) + streak + rough * 41
            red += (244 + swirls - red) * spot
            green += (87 + swirls - green) * spot
            blue += (29 + swirls - blue) * spot
          }
        }
      } else if (glass || cls === 'ice_world' || sync) {
        const warp = sync ? 0 : t * 0.86 + 0.046 * rough
        const k = seam(a * 5.3 + seed + warp, b * 5.3 + warp * 1.8)
        const edge = ramp(0.071, 0, k),
          fine = ramp(0.041, 0, seam(a * 13 + seed + warp * 2, b * 13 - warp))
        const l = t * 124 + rough * 23 + grain * 17
        if (glass) {
          const lake =
            id === 'glass_mantle'
              ? 0
              : id === '55_cancri_e'
                ? ramp(-0.06, 0.26, sun + t * 0.38)
                : ramp(0.12, 0.29, t + rough * 0.07)
          const heat =
            (0.39 + 0.59 * ramp(-0.28, 0.18, t)) *
            (1.2 * edge + 0.67 * fine + 0.68 * ramp(0.24, 0, k) + lake) *
            (1 - night * 0.71)
          const glint = clamp(-x * 0.55 - y * 0.283 + z * 0.783) ** 71 * 102 * (grain + 0.6)
          red = 46 + l + glint
          green = 37 + l * 0.72 + glint
          blue = 47 + l * 0.65 + glint
          emR = heat * 424
          emG = heat ** 2 * 100
          emB = heat ** 4 * 27
        } else if (sync) {
          const pulse = (edge + 0.45 * fine) * (1 + grain) * (0.66 + ramp(-0.23, 0.35, t))
          red = 65 + l
          green = 52 + l * 0.4
          blue = 121 + l
          emR = 141 * pulse
          emG = 173 * pulse
          emB = 310 * pulse + 0.54 * night * red
        } else {
          const l2 = l - 87 * edge - 47 * fine - 25 * ramp(0.17, 0, k)
          red = 171 + l2
          green = 202 + l2 * 0.91
          blue = 223 + l2 * 0.59
        }
      } else if (haven || krynn) {
        const px = Math.atan2(u, z) * 67,
          py = Math.asin(v) * 64
        const cell = noise(Math.floor(px), Math.floor(py)) + 0.5
        const grid = Math.min(Math.abs(Math.sin(px * 0.68)), Math.abs(Math.sin(py * 0.87)))
        const ridge = ramp(0.038, 0.002, Math.abs(t + rough * 0.06))
        const city = ramp(-0.21, 0.24, fb(px * 0.13, py * 0.13) + grain * 0.29)
        const lights =
          (krynn ? ridge * (0.71 + grain) + city * ramp(0.63, 1, cell) * 0.82 : cell * city * 1.33 + ramp(0.19, 0, grid) * 0.73) *
          (0.16 + night)
        const l = 46 * cell + grain * 34 + t * 103
        red = 108 + l
        green = (krynn ? 48 : 93) + l * 0.78
        blue = 54 + l * 0.62
        emR = lights * 293
        emG = lights * (krynn ? 42 : 166)
        emB = lights * (krynn ? 18 : 62)
        if (krynn) cover = ramp(0.061, 0.42, fb(a * 6, b * 17 + t * 6)) * 0.51
      } else if (rock) {
        const k = i + j * n
        const elev = h![k] || 0
        const slope = (elev - h![k - 1]) * 0.74 + (elev - h![k - n]) * 0.43
        shade = Math.max(0.13, Math.min(1.89, 1 + (slope || 0) * (pitted ? 0.56 : 0.32)))
        const g = grain * 32 + rough * 18 + elev * 7 + t * 87
        if (mars) {
          const canyon = Math.abs(v + 0.058 * Math.sin(u * 9) + t * 0.19 + 0.039 * rough)
          const greenbelt = Math.max(ramp(0.047 + 0.048 * t, 0.009, canyon), ramp(-0.12, -0.23, t))
          const sea = ramp(-0.27, -0.305, t)
          const cut = ramp(0.019, 0, canyon)
          red = 206 + g - 129 * greenbelt - 38 * sea - 24 * cut
          green = 102 + g * 0.77 + 34 * greenbelt - 12 * sea - 31 * cut
          blue = 54 + g * 0.42 + 69 * sea
          cover =
            ramp(0.085, 0.46, fb(a * 4 + seed, b * 14 + rough * 0.59)) * 0.68 + ramp(0.87, 0.96, Math.abs(v) + 0.06 * t) * 0.93
        } else if (cls === 'arid' && !split) {
          const l = Math.sin(v * 145 + t * 49 + rough) * 11 + g + noise(a * 4, t * 6) * 69
          const dune = ramp(-0.12, 0.21, t + rough * 0.07)
          red = 167 + l + dune * 37
          green = 68 + l * 0.78 + dune * 58
          blue = 37 + l * 0.61 + dune * 41
        } else if (cls === 'glacial' || cls === 'tundra') {
          const frost = ramp(0.16, 0.49, Math.abs(v) + t) * 0.55
          const w = (cls === 'glacial' ? 119 : 68) + g + 124 * frost
          red = w
          green = w + 38
          blue = w + 69
          if (relay) {
            const dist = Math.acos(Math.min(1, -0.43 * x - 0.21 * y + 0.878 * z))
            const line = ramp(0.22, 0.01, Math.abs(Math.sin(dist * 24)))
            const dots = ramp(0.34, 0.03, Math.abs(Math.sin(Math.atan2(y + 0.21, x + 0.43) * 36)))
            const signal = line * (0.81 + dots * 0.91)
            emR = signal * 95
            emG = signal * 198
            emB = signal * 292
          }
        } else {
          const basin = ramp(0.04, -0.14, t + rough * 0.06)
          const w = (split ? 178 : moon ? 149 : 164) + g - basin * (split ? 51 : moon ? 47 : 29)
          const rays =
            pitted && x < 0.25
              ? ramp(0.17, 0.03, Math.abs(noise(Math.atan2(y + 0.28, x + 0.57) * 47, seed))) *
                ramp(0.31, 0, Math.hypot(x + 0.57, y + 0.28))
              : 0
          red = w + 13 + rays * 42
          green = w + 2 + rays * 39
          blue = moon ? w + 4 + rays * 33 : w - 13 + rays * 34
        }
        if (mars || id === 'rustfield' || id === 'mercury') {
          const patch = ramp(0.21, 0.41, fb(a * 15, b * 22 + seed))
          const city = night * patch * ramp(mars ? -0.27 : 0.31, 0.48, grain)
          emR = city * 360
          emG = city * 174
          emB = city * 56
        }
      } else {
        const terrain = t + 0.25 * fb(a * 17, b * 16) + rough * 0.06
        const level = ocean ? 0.31 : -0.03
        const shallows = ramp(level - 0.079, level, terrain)
        const land = ramp(level, level + 0.023, terrain)
        const spec = clamp(-x * 0.49 - y * 0.244 + z * 0.836)
        const sunlit = 113 * spec ** 42
        const g = grain * 19 + rough * 54 + terrain * 96
        const field = noise(Math.floor(a * 87), Math.floor(b * 96)) * 37
        red = (ocean ? 16 : 7) + sunlit + land * (53 + field + g)
        green = (ocean ? 81 : 47) + sunlit + shallows * 60 + land * (13 + field + g)
        blue = (ocean ? 100 : 117) + sunlit + shallows * 24 - land * (96 - g * 0.23)
        const dx = u + 0.41,
          dy = v + 0.14,
          angle = 4.7 * Math.exp(-19 * (dx * dx + dy * dy))
        const ax = u + dx * (Math.cos(angle) - 1) - dy * Math.sin(angle)
        const ay = v + dy * (Math.cos(angle) - 1) + dx * Math.sin(angle)
        const wind = fb(ax * 5 + seed, ay * 7 + z)
        cover = ramp(ocean ? -0.16 : -0.052, 0.35, fb(ax * 10 + wind * 2, ay * 23 + wind * 4) + wind * 0.64 + rough * 0.14)
        shade = 1 - 0.24 * ramp(0.19, 0.36, wind + rough * 0.24)
      }
      const lit = 0.016 + 0.984 * ramp(-0.085, 0.092, sun) * Math.sqrt(clamp(sun + 0.04))
      const limb = haze * (ramp(0.58, 0, z) * 0.74 + Math.exp(-q * 53) * 0.92) * ramp(-0.21, 0.69, sun)
      const dusk = haze * ramp(0.17, 0, Math.abs(sun)) * 0.18
      const light = shade * lit * (1 - cover),
        white = lit * cover * 252
      d[p] = red * light * (1 + tint) + white + emR + (limb + dusk) * R + limb * 79
      d[p + 1] = green * light + white + emG + (limb + dusk) * G + limb * 93 + 2
      d[p + 2] = blue * light * (1 - tint) + white + emB + (limb + dusk) * B + limb * 107 + 7
      d[p + 3] = 255 * clamp(q * r * 0.67)
    }
  tile.putImageData(im, 0, 0)
  const size = (r * w) / n
  c.drawImage(tile.canvas, -size, -size, size * 2, size * 2)
  if (rings) ring(c, id, r, tilt, false)
  details(c, id, r, tilt)
  c.restore()
}

// Orbiting and near-surface details specific to the named worlds.
function details(c: Ctx, id: string, r: number, tilt: number) {
  const rand = seeded(id + ' details')
  if (id === 'half_dust') {
    c.save()
    c.rotate(tilt)
    glow(c, 0, 0, 200, '#f64a19', 0.28, 0.52, Math.PI / 2)
    for (let i = 0; i < 23; i++) {
      const y = rand() * 2 - 1,
        x = 0.45 * Math.sqrt(1 - y * y)
      glow(c, x * r + 44, y * r, 118, '#dda375', 0.12, 0.084 + rand() * 0.17, 0.13 * Math.sin(y * 23))
    }
    for (let i = 0; i < 2710; i++) {
      const y = rand() * 2 - 1
      const x = 0.45 * Math.sqrt(1 - y * y)
      const l = rand() ** 2 * 0.91
      const delta = l * (0.43 + 0.22 * Math.sin(y * 17)) * (rand() - 0.47)
      const size = 0.47 + rand() ** 5 * 2.83
      c.globalAlpha = (1 - l) * (0.16 + rand() * 0.74)
      c.fillStyle = i % 4 ? '#dbb699' : '#845648'
      c.fillRect(r * (x + l), r * (y + delta), size, size * 0.83)
    }
    c.restore()
  }
  if (id === 'jupiter' || id === 'haven_prime') {
    c.save()
    c.rotate(tilt)
    for (let i = 0; i < 96; i++) {
      const a = (i * TAU) / 96
      const x = Math.cos(a) * r * 1.32,
        y = Math.sin(a) * r * 0.26 - r * 0.08
      if (y < 0 && x * x + y * y < r * r) continue
      const w = rand() * 3 + 0.7
      line(
        c,
        [
          [x - w, y],
          [x + w, y],
        ],
        '#251e27',
        2.7
      )
      line(
        c,
        [
          [x - w, y - 1.1],
          [x + w, y - 1.1],
        ],
        '#f4e6be',
        0.88
      )
      flare(c, x, y, rand() * 3 + 0.9, i % 3 ? '#ffbd5e' : '#83c6ff')
    }
    c.restore()
  }
  if (id === 'venus' || id === 'krynn_prime') {
    const venus = id === 'venus',
      count = venus ? 5 : 10
    for (let i = 0; i < count; i++) {
      c.save()
      c.rotate(-1.42 + (venus ? 0.27 : 0.174) * i)
      c.translate(0, -r - 16)
      if (venus) {
        glow(c, 0, 19, 27, '#ffbc47', 0.73)
        face(
          c,
          [
            [-8, 0],
            [9, 0],
            [2, 11],
            [-2, 11],
          ],
          grad(c, -8, 0, 8, 0, '#edd399', '#4b3b43', '#282436')
        )
        line(
          c,
          [
            [0, 11],
            [0, 31],
          ],
          grad(c, 0, 11, 0, 31, '#513328', '#ffc95055'),
          2
        )
        ellipse(c, 0, 0, 14, 5, '#302633')
        ellipse(c, 0, -2, 14, 5, grad(c, 0, -7, 0, 3, '#fff5d7', '#ddb271', '#664334'))
        ellipse(c, 0, -2, 9, 3, '#3d3431')
        ellipse(c, 0, -3, 3, 1.5, '#ffaa55')
        flare(c, -10, -2, 3, '#b4fff6')
      } else {
        face(
          c,
          [
            [-9, -2],
            [4, -5],
            [9, -1],
            [5, 3],
            [-3, 4],
          ],
          '#261c2e',
          '#dc6251'
        )
        line(
          c,
          [
            [-6, -2],
            [5, -2],
          ],
          '#ffcbb1',
          1.25
        )
        flare(c, 0, 0, 5, '#ff3a28')
      }
      c.restore()
    }
  }
  if (id === 'stormband') {
    for (let i = 0; i < 9; i++) {
      const x = rand() * 211 - 53,
        y = 85 + rand() * 92
      if (x * x + y * y < r * r * 0.87) glow(c, x, y, 21 + rand() * 14, '#7a9eff', 0.62, 0.41, 0.3)
    }
  }
  if (id === 'starfall_landing') {
    for (let i = 0; i < 11; i++) {
      const a = rand() * 2.9 + 2.22
      const d = (rand() * 0.5 + 0.36) * r
      flare(c, d * Math.cos(a), d * Math.sin(a), rand() * 5 + 1, '#f4ebde')
    }
  }
  if (id === 'gamma_relay') flare(c, -0.43 * r, -0.21 * r, 15, '#67fcff')
}
