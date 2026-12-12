import {
  type Ctx,
  type Pt,
  TAU,
  sky,
  ellipse,
  line,
  grad,
  glow,
  flare,
  face,
  seeded,
  surface,
  clamp,
  ramp,
  fb,
  noise,
} from './paint'
import { array } from './array'

type RGB = [number, number, number]
const rust: RGB = [255, 73, 26],
  rose: RGB = [255, 68, 114],
  cobalt: RGB = [45, 105, 255]
const teal: RGB = [21, 190, 187],
  ice: RGB = [116, 224, 255],
  gold: RGB = [255, 186, 81],
  lilac: RGB = [174, 99, 254]
const smoke: RGB = [138, 146, 170],
  lime: RGB = [188, 226, 97]
const sq = (x: number) => x * x
const peak = (x: number) => 1 / (1 + x * x)
const dist = (x: number, y: number) => Math.sqrt(x * x + y * y)

function colours(id: string, lore: string, gas: boolean, cls: string): [RGB, RGB] {
  if (id === 'hiss_cloud') return [rust, lilac]
  if (id === 'veil_nebula') return [teal, gold]
  if (id === 'the_nursery') return [lilac, rose]
  if (id === 'furnace_vents') return [rust, gold]
  if (cls === 'atmospheric') return /chlorine/.test(lore) ? [teal, lime] : [rust, lilac]
  if (cls === 'dark') return [cobalt, lilac]
  if (cls === 'reflection') return gas ? [teal, lilac] : [cobalt, ice]
  if (cls === 'stellar_nursery') return [cobalt, ice]
  if (cls === 'supernova_remnant') return /grey/.test(lore) ? [smoke, ice] : [teal, rose]
  if (/rose|pink/.test(lore)) return [rose, lilac]
  if (/peach|amber|orange|copper/.test(lore)) return [rust, gold]
  if (/green|chlorine/.test(lore)) return [teal, lime]
  if (/\bred\b|crimson|scarlet/.test(lore)) return [rust, rose]
  if (/violet|purple/.test(lore)) return [lilac, ice]
  if (/blue|cyan/.test(lore)) return [cobalt, ice]
  if (/grey|silver/.test(lore)) return [smoke, ice]
  return gas && cls !== 'emission' ? [teal, cobalt] : [rose, gold]
}

// Two displaced noise fields. The broad one folds the current, the fine one picks out
// backlit filaments. Only the embedded stars and the foreground need native resolution.
function cloud(c: Ctx, id: string, gas: boolean, cls: string, lore: string) {
  const random = seeded(id),
    offset = random() * 97 + 1,
    slant = (random() - 0.5) * 0.56
  const cx = 689 + random() * 64,
    cy = 228 + random() * 61
  const [a, b] = colours(id, lore, gas, cls)
  const nursery = cls === 'stellar_nursery',
    shell = cls === 'supernova_remnant',
    plume = cls === 'atmospheric'
  const dark = cls === 'dark',
    shine = cls === 'reflection',
    rainbow = shine && gas && /prism|spectrum|colour|color/.test(lore)
  const haze = id === 'drifters_haze'
  sky(c, a, 0.22 + slant, offset)
  const w = 352,
    h = 198,
    t = surface(w, h),
    im = t.createImageData(w, h),
    d = im.data
  const points: Pt[] = []
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const sx = k * (960 / w),
        sy = j * (540 / h),
        x = (sx - cx) / 233,
        y = (sy - cy) / 233
      const u = x + slant * y,
        v = y - slant * x
      const f = fb(1.25 * u + offset, 1.5 * v),
        g = fb(u * 1.71, v * 1.44 + offset)
      const s = u + f * 0.54,
        t = v + g * 0.61
      const n = fb(s * 3.1 + 11, t * 3.1 + offset),
        grain = noise(u * 71, v * 64)
      const fine = fb(t * 8 + n * 1.3, s * 7 + g * 2) + grain * 0.124
      const cloud = 0.54 + n * 0.91 + fine * 0.32
      const fil = peak((n + fine * 0.31 + f * 0.36) * 15)
      const shade = clamp(0.69 + f * 0.77 + g * 0.9 + n * 0.4)
      let main = 0,
        edge = 0,
        white = 0,
        shadow = 0,
        hue = 0
      if (plume) {
        // Fissures feed two turbulent plumes. Light dies off well above the limb.
        const altitude = (421 - sy) / 372
        const column = (sx - 726) / 240 + altitude * 0.24 + altitude * (f * 0.86 + n * 0.41 + fine * 0.16)
        const spread = 0.018 + 0.23 * altitude
        const steam = peak((Math.abs(column) - 0.232) / spread)
        const jets = steam * ramp(-0.09, 0.09, altitude) * ramp(1.18, 0.4, altitude + g * 0.37)
        main = jets * (0.5 + cloud * 1.5)
        edge = jets * (0.55 + fil) * (0.69 + fine)
        white = jets * sq(clamp(1.15 - altitude * 1.48)) * 0.91
      } else if (shell) {
        const radius = dist(u * 0.975 + f * 0.29, v * 1.13 + g * 0.33)
        const r = radius + n * 0.105 + fine * 0.045
        const hot = peak((r - 0.89) * 38),
          veil = peak((r - 0.81) * 11)
        main = veil * (cloud + fil * 0.81) + hot * 0.4
        edge = peak((r - 0.73) * 21) * (0.42 + fil) + hot * shade
        white = hot * fil * shade
        shadow = clamp(1.1 - r * 2) * 0.6
      } else if (nursery) {
        // Three tall pillars. Their sunward edges catch light from the young cluster.
        const X = x - y * 0.36 + f * 0.34 + n * 0.17 + fine * 0.075,
          Y = y + g * 0.35 + n * 0.08
        const p1 = dist(X + 0.48, Math.min(0, Y + 0.26) * 0.88) - 0.143 - Y * 0.12
        const p2 = dist(X - 0.047, Math.min(0, Y + 0.58) * 0.81) - 0.165 - Y * 0.042
        const p3 = dist(X - 0.52, Math.min(0, Y + 0.18)) - 0.088 - Y * 0.16
        const dust = Math.min(p1, p2, p3),
          rim = peak(dust * 35)
        const back = peak((x + 0.1) * 0.98) * peak((y + 0.28) * 1.1)
        main = back * (0.54 + cloud * 0.89)
        edge = rim * (0.64 + cloud) + back * fil * 0.28
        shadow = ramp(0.019, -0.09, dust) * (0.85 - fine * 0.32)
        white = rim * shade * 0.53
      } else if (dark) {
        const seam = x + y * 0.65 + g * 0.64 + f * 0.38 + n * 0.27 + fine * 0.091
        const width = 0.27 + 0.24 * sq(y) + f * 0.33
        const r = Math.abs(seam) - width
        const outer = peak(r * 2.74)
        main = outer * (0.45 + cloud * 0.82)
        edge = peak(r * 16) * (0.87 + fil)
        white = peak(r * 49) * shade * 0.46
        shadow = ramp(0.02, -0.123, r) * 0.995
      } else if (shine && gas) {
        const arch = v - 0.58 * sq(u + 0.37) + 0.34 + g * 0.37 + f * 0.23 + n * 0.15 + fine * 0.05
        const heart = peak(arch * 4) * peak(u * 1.18)
        main = 0.56 * heart + peak((arch + 0.3) * 12) * shade
        edge = heart * (0.41 + fil) + peak((arch - 0.23) * 21) * shade * 0.79
        hue = arch * 14 + u * 1.4 + offset
        white = heart * fil * 0.59
      } else if (gas && cls === 'emission') {
        const A = v + Math.sin(u * 2.6) * 0.27 + n * 0.17 + g * 0.46 + fine * 0.058
        const core = peak(u * 0.79)
        main = core * (peak((A + 0.18) * 8) * (0.7 + cloud) + peak((A - 0.45) * 18) * shade)
        edge = core * peak((A - 0.19) * 8) * (0.52 + fil)
        white = core * peak((A + 0.24) * 29) * shade * 0.47
      } else if (gas) {
        const bank = v + u * 0.29 + f * 0.85 + g * 0.41 + n * 0.26
        const extent = peak(bank * 2.9) * peak(u * 0.95) * (haze ? 0.64 : 1)
        main = extent * (0.62 + cloud * 0.94)
        edge = peak((bank + 0.31) * 5) * peak(u * 0.77) * (0.3 + fil * 0.55)
        white = extent * fil * 0.48
        shadow = ramp(0.18, -0.08, n + fine * 0.21) * 0.55 * extent
      } else if (shine) {
        const wings = Math.abs(s * 0.94 - t * 0.41) - 0.51 * Math.abs(t) + n * 0.33 + fine * 0.15
        const extent = peak(wings * 4) * peak(v * 1.24)
        main = extent * (1 + shade)
        edge = extent * (0.33 + cloud * 0.55) * fil + peak((wings + 0.26) * 10) * shade * 0.54
        white = extent * sq(shade) * 0.52
        shadow = ramp(-0.064, -0.27, wings) * 0.83
      } else {
        const r = dist(s, t) + n * 0.26 + fine * 0.069
        const front = s * Math.cos(6 * r) - t * Math.sin(6 * r)
        const core = peak(r * 2.3)
        main = core * 1.41 + peak((r - 0.63) * 7) * 0.59
        edge = peak(front * 9) * peak(r * 2) * (0.66 + fil)
        white = core * fil * 0.36 + peak(r * 14) * 0.71
        shadow = ramp(0.01, -0.23, front) * 0.62
      }
      const amount = (main + edge) * 0.51
      // Thin dust on the left and a quieter patch behind the battle's centre.
      const focus = 0.14 + 0.86 * ramp(44, 598, sx) * (0.36 + 0.64 * ramp(41, 263, dist(sx - 460, sy - 281)))
      const alpha = clamp((amount * 1.4 + white + shadow) * focus)
      if (alpha < 0.005) continue
      const light = (((1 - clamp(shadow)) * focus) / alpha) * (0.51 + cloud * 0.62 + grain * 0.14)
      const paper = white * 217
      const ar = rainbow ? 140 + 115 * Math.cos(hue) : b[0]
      const ag = rainbow ? 140 + 115 * Math.cos(hue - 2.094) : b[1]
      const ab = rainbow ? 140 + 115 * Math.cos(hue - 4.189) : b[2]
      d[i] = 3 + light * (a[0] * main * 0.71 + ar * edge * 0.77 + paper)
      d[i + 1] = 5 + light * (a[1] * main * 0.71 + ag * edge * 0.77 + paper)
      d[i + 2] = 13 + light * (a[2] * main * 0.71 + ab * edge * 0.77 + paper)
      d[i + 3] = alpha * 255
      if (amount * focus > 0.35 && shadow < 0.2 && random() < 0.005) points.push([sx, sy])
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, 0, 0, 960, 540)
  for (let j = 0; j < points.length; j++) {
    const [x, y] = points[j]
    if (j % 9 === 0) flare(c, x, y, 3 + random() * 6, j % 2 ? '#ffceac' : '#92e6ff')
    else ellipse(c, x, y, random() + 0.37, 0.92, '#ecfbffbf')
  }
  if (nursery || (shine && !gas) || (!gas && cls === 'emission')) {
    for (let i = 0; i < (nursery ? 12 : 4); i++) {
      const x = i ? cx + (random() - 0.5) * 244 : cx,
        y = i ? cy + (random() - 0.5) * 171 - (nursery ? 91 : 0) : cy - (nursery ? 137 : 0)
      const tint = i % 4 === 2 ? '#ffd491' : '#9fd8ff',
        r = i ? random() * 12 + 4 : 21
      glow(c, x, y, r * 5, tint, 0.38)
      flare(c, x, y, r, tint)
      glow(c, x, y, r * 2.8, tint, 0.76, 0.022, Math.PI * 0.5)
    }
  }
  if (/crystal|nebulite|glass/.test(lore)) {
    const large = /massive|crown/.test(lore)
    for (let i = 0; i < Math.min(points.length, 29); i++) {
      const [x, y] = points[Math.floor((i * points.length) / Math.min(points.length, 29))]
      crystal(c, x, y, (large ? 7 : 2) + random() ** 3 * (large ? 17 : 8), random() - 0.5, i % 3)
    }
  }
  if (/bell-jellies/.test(lore))
    for (let i = 0; i < 8; i++) {
      const x = cx - 130 + random() * 268,
        y = cy - 89 + random() * 173,
        r = 5 + random() ** 3 * 31
      glow(c, x, y, r * 2, '#c0ff99', 0.34)
      c.beginPath()
      c.ellipse(x, y, r, r * 0.81, 0, Math.PI, TAU)
      c.ellipse(x, y, r, r * 0.27, 0, 0, Math.PI)
      c.fillStyle = grad(c, x, y - r, x, y, '#ffffdccc', '#ccff9944', '#43707890')
      c.fill()
      c.strokeStyle = '#dfffbead'
      c.lineWidth = 0.86
      c.stroke()
      for (let j = -3; j <= 3; j++) {
        const u = x + j * r * 0.26
        c.beginPath()
        c.moveTo(u, y)
        c.bezierCurveTo(u, y + r * 0.5, u + r * 0.4, y + r * 0.8, u, y + r * 1.39)
        c.lineWidth = 0.65
        c.strokeStyle = '#defab55c'
        c.stroke()
      }
    }
}

function crystal(c: Ctx, x: number, y: number, r: number, a: number, tint: number) {
  const color = ['#bb93ff', '#84ffea', '#ffa66f'][tint]
  c.save()
  c.translate(x, y)
  c.rotate(a)
  face(
    c,
    [
      [0, -r],
      [-r * 0.28, 0],
      [0, r * 0.39],
      [r * 0.25, 0],
    ],
    grad(c, 0, -r, 0, r * 0.47, '#ffffff', color, '#16263a'),
    '#edffff',
    0.4
  )
  face(
    c,
    [
      [0, -r],
      [0, r * 0.39],
      [r * 0.25, 0],
    ],
    '#13164b98'
  )
  flare(c, 0, -r, r * 0.34, color)
  c.restore()
}

// Sunlit porous rock shared by Half Dust and the two vent fields.
function crust(c: Ctx, cx: number, cy: number, r: number, hot: boolean) {
  const w = r * 2,
    h = Math.min(w, 540 - cy + r),
    t = surface(w, h),
    im = t.createImageData(w, h),
    d = im.data
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = k / r - 1,
        y = j / r - 1,
        q = 1 - x * x - y * y
      if (q < 0) continue
      const z = Math.sqrt(q),
        rim = 1 - z
      const a = x * 7 + z * 1.8,
        b = y * 8 - z * 4
      const bulge = fb(a, b),
        rift = fb(a * 2 + bulge, b * 2.35 + bulge * 2)
      const sun = clamp(-x * 0.72 - y * 0.61 - z * 0.18 + rift * 0.19)
      const fleck = noise(x * 121, y * 121)
      const light = (hot ? 71 : 133) * (sun + 0.064) * (1 + bulge * 1.4 + rift * 0.91 + fleck * 0.66)
      const lava = hot ? clamp(1 - Math.abs(rift + fleck * 0.046) * 74) * clamp(0.37 + bulge * 3) : 0
      d[i] = light * 1.11 + rim * 69 + lava * 246
      d[i + 1] = light + rim * 52 + lava * 79
      d[i + 2] = light * 0.95 + rim * 35 + 13 + lava * 21
      d[i + 3] = 255
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, cx - r, cy - r)
}

function hauler(c: Ctx, x: number, y: number, k: number, a: number, hull: string) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.scale(k, k)
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(1, sign)
    face(
      c,
      [
        [-42, 7],
        [-44, 26],
        [-28, 25],
        [25, 4],
      ],
      grad(c, -42, 8, 8, 27, '#8f979e', '#1c2233', hull),
      '#a9bed3',
      0.98
    )
    line(
      c,
      [
        [-41, 20],
        [-27, 21],
        [3, 9],
      ],
      hull,
      3
    )
    flare(c, -43, 20, 7, '#6dc9ff')
    c.restore()
  }
  face(
    c,
    [
      [-48, -7],
      [-22, -11],
      [33, -9],
      [53, 0],
      [37, 9],
      [-41, 11],
    ],
    grad(c, 0, -11, 0, 11, '#f5efdf', '#51657d', '#0b121e', '#262f42'),
    '#e4d6ad'
  )
  face(
    c,
    [
      [6, -10],
      [27, -16],
      [46, -7],
      [52, 0],
      [36, -4],
    ],
    hull,
    '#c6d5d8'
  )
  line(
    c,
    [
      [28, -12],
      [38, -8],
    ],
    '#aefbff',
    2.5
  )
  for (let i = 0; i < 3; i++) {
    const x = -41 + i * 15
    face(
      c,
      [
        [x, -9],
        [x + 13, -9],
        [x + 13, 11],
        [x, 11],
      ],
      grad(c, x, -9, x, 11, '#f3dbc4', hull, '#1a1f2e', '#384051'),
      '#27233c'
    )
    line(
      c,
      [
        [x + 1, -7],
        [x + 12, -7],
      ],
      '#ffda99',
      1.4
    )
  }
  glow(c, -50, 0, 109, '#2996f9', 0.54, 0.082)
  flare(c, -49, 0, 13, '#91e7ff')
  c.restore()
}
function vents(c: Ctx, id: string) {
  const fire = id !== 'ironhearth_thermal_vents'
  crust(c, 726, 698, 308, true)
  for (const x of [670, 782]) {
    const color = fire ? '#ff702e' : '#6dfffc'
    glow(c, x, 412, 120, color, 0.46)
    flare(c, x, 412, 23, color)
    const rand = seeded(id + x)
    for (let j = 0; j < 100; j++) {
      const a = rand() * 3.14,
        r = rand() * 63
      ellipse(c, x + r * Math.cos(a), 411 - r * Math.sin(a), 0.7, 0.9, '#fff3b2a6')
    }
  }
  for (const [x, y, k] of [
    [516, 289, 0.43],
    [469, 309, 0.26],
    [827, 211, 0.35],
  ])
    hauler(c, x, y, k, -0.18, '#951626')
}
function claims(c: Ctx) {
  for (let q = 0; q < 3; q++) {
    const x = 450 + q * 199
    const tint = q % 2 ? '#ffcd74' : '#7dfaf2'
    const pos = (y: number): Pt => [x - y * 0.39, y]
    c.save()
    c.setLineDash([6, 8])
    line(c, [pos(0), pos(540)], tint + '61', 1)
    c.restore()
    for (let j = 0; j < 6; j++) {
      const [u, v] = pos(j * 112 + 20 + q * 19)
      c.save()
      c.translate(u, v)
      c.rotate(0.374)
      const s = 0.4 + v * 0.0013
      c.scale(s, s)
      face(
        c,
        [
          [-6, 0],
          [0, -17],
          [6, 0],
          [0, 14],
        ],
        grad(c, -6, 0, 6, 0, '#fff4bd', '#b98a42', '#112d2d'),
        '#f9deae'
      )
      ellipse(c, 0, 0, 13, 4, '#a2804b')
      ellipse(c, 0, -1, 13, 3, '#255c52')
      line(
        c,
        [
          [0, -11],
          [0, -28],
        ],
        '#ffeaad',
        1
      )
      flare(c, 0, -22, 11, tint)
      c.restore()
    }
  }
  hauler(c, 723, 376, 0.87, -0.37, '#237257')
}
function jovian(c: Ctx) {
  sky(c, [148, 110, 85], -0.1, 21)
  const w = 480,
    h = 270,
    t = surface(w, h),
    im = t.createImageData(w, h),
    d = im.data
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = k / 480,
        y = j / 270
      const alt = y - 0.4 + x * 0.17 - sq(x - 0.62) * 0.42
      if (alt < -0.16) continue
      const z = Math.sqrt(Math.max(0, alt))
      const u = (x - 0.77) * 6.7,
        v = (z - 0.638) * 10.7
      const spin = 3.1 * peak(dist(u, v) * 1.42)
      const a = u * Math.cos(spin) + v * Math.sin(spin),
        b = v * Math.cos(spin) - u * Math.sin(spin)
      const wind = fb(a * 1.88, b * 3.5 + 42),
        foam = fb(a * 5 + wind, b * 18 + wind * 3)
      const belts = Math.cos((b + wind * 0.39 + foam * 0.076) * 7)
      const dark = ramp(0.66, -0.57, belts) * 0.74 + peak(dist(u, v) * 1.32) * 0.57
      const sun = (0.34 + x * 0.78) * (0.68 + wind * 0.6 + foam * 0.34 + noise(a * 85, b * 85) * 0.1)
      const halo = peak(alt * 31),
        air = peak(alt * 128)
      d[i] = sun * (242 - dark * 89) + halo * 135 + air * 195
      d[i + 1] = sun * (196 - dark * 142) + halo * 96 + air * 121
      d[i + 2] = sun * (169 - dark * 122) + halo * 71 + air * 115
      d[i + 3] = alt > 0 ? 255 : 240 * halo
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, 0, 0, 960, 540)
  glow(c, 722, 145, 154, '#ffb57f', 0.44)
  for (const [x, y, k] of [
    [483, 219, 0.43],
    [562, 254, 0.57],
    [716, 287, 1.19],
  ]) {
    for (const sign of [-1, 1]) {
      const v = y + sign * k * 19
      face(
        c,
        [
          [x - 43 * k, v],
          [x - 313 * k, v + 31 * k],
          [x - 313 * k, v + 61 * k],
        ],
        grad(c, x - 313 * k, v, x, v, '#fffac000', '#ffffc986')
      )
    }
    hauler(c, x, y, k, -0.17, '#b3834a')
  }
}
function giant(c: Ctx, x: number, y: number, r: number) {
  glow(c, x, y, r * 1.6, '#ff5513', 0.88)
  const n = Math.min(240, r * 2),
    t = surface(n, n),
    im = t.createImageData(n, n),
    d = im.data
  for (let j = 0, i = 0; j < n; j++)
    for (let k = 0; k < n; k++, i += 4) {
      const u = (k * 2) / n - 1,
        v = (j * 2) / n - 1,
        q = 1 - u * u - v * v
      if (q < 0) continue
      const z = Math.sqrt(q)
      const cells = fb(u * 13, v * 13 + z * 2) + noise(u * 50, v * 50) * 0.32
      const intensity = 0.18 + z * 0.69 + cells * 0.56
      d[i] = 228 + intensity * 63
      d[i + 1] = 204 * intensity + peak(z * 11) * 170
      d[i + 2] = 18 + intensity * intensity * 66
      d[i + 3] = 255
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, x - r, y - r, r * 2, r * 2)
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.lineWidth = 1.8
  c.strokeStyle = '#ffe997'
  c.stroke()
}
function siphon(c: Ctx) {
  sky(c, [155, 48, 73], -0.39, 4)
  giant(c, 922, 261, 197)
  const rand = seeded('siphon')
  for (let j = 0; j < 4; j++) {
    const a = (j - 1.55) * 0.42,
      s = [0.72, 1.19, 0.94, 0.47][j]
    c.save()
    c.translate(922, 261)
    c.rotate(a)
    c.translate(-285 - s * 34, 0)
    for (let i = 0; i < 51; i++) {
      const p = (rand() - 0.5) * 56
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(47, p * 0.17, 82, p * 1.79, 150, p * 2)
      c.strokeStyle = i % 3 ? '#ff76332e' : '#ffeb9435'
      c.lineWidth = rand() * 2 + 0.5
      c.stroke()
    }
    glow(c, 102, 0, 147, '#ff892d', 0.94, 0.35)
    c.scale(s, s)
    for (const sign of [-1, 1]) {
      c.save()
      c.scale(1, sign)
      c.beginPath()
      c.moveTo(-37, 0)
      c.bezierCurveTo(-5, 2, 1, 51, 46, 64)
      c.bezierCurveTo(6, 27, 34, 20, 14, 0)
      c.fillStyle = grad(c, 0, 0, 18, 56, '#d3acf9', '#35205d', '#23143a', '#d371d8')
      c.strokeStyle = '#efafff'
      c.fill()
      c.stroke()
      for (let i = 0; i < 5; i++)
        line(
          c,
          [
            [-14 + i * 5, 2],
            [5 + i * 3, 26],
            [36, 56],
          ],
          '#a264e2af',
          1.1
        )
      c.restore()
    }
    ellipse(c, -12, 0, 37, 9, grad(c, 0, -9, 0, 9, '#dcaffa', '#190d44', '#643d90'))
    flare(c, 24, 0, 13, '#ff99e8')
    c.restore()
  }
}
// Close to the disk, a broad band of turbulent gas crosses in front of the dark centre.
// The far side wraps over it in a thin, bright arch.
function bleeding(c: Ctx) {
  sky(c, [162, 41, 33], 0.12, 22)
  const w = 440,
    h = 249,
    t = surface(w, h),
    im = t.createImageData(w, h),
    d = im.data
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = ((k / w) * 960 - 759) / 155,
        y = ((j / h) * 540 - 222) / 155
      const u = x - y * 0.24,
        v = y + x * 0.24,
        r = dist(u, v)
      const z = v + 0.16 * sq(u) - 0.26
      const layer = dist(u, z * 4.9)
      const a = Math.atan2(z * 5, u)
      const plume = fb(a * 5 + layer * 3, layer * 11) + noise(a * 23, layer * 89) * 0.23
      const spiral = peak((layer - 1.38) * 1.2) * ramp(0.64, 0.93, layer + plume * 0.17)
      const disk = spiral * (0.81 + plume * 0.88 + Math.sin(layer * 24 + a * 5 + plume * 2) * 0.15) * ramp(-0.02, 0.1, z)
      const lens = peak((r - 0.99) * 12) * (0.47 + fb(u * 11, r * 45 + v) * 0.72) + peak((r - 0.87) * 112)
      const dark = r < 0.87 ? 1 : 0
      const light = disk * (u < 0 ? 1.04 : 0.87) + lens * 0.81
      const hot = sq(light)
      d[i] = 340 * light + 87 * peak((r - 1) * 3) * (1 - dark)
      d[i + 1] = 91 * light + 148 * hot
      d[i + 2] = 52 * light + 99 * hot * light
      d[i + 3] = 255 * clamp(light * 4 + dark + peak((r - 1) * 3))
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, 0, 0, 960, 540)
  giant(c, 164, 112, 38)
  glow(c, 606, 284, 246, '#ff6721', 0.48)
  const rand = seeded('fury')
  const stones = [3, 9, 32, 84].map((seed) => stone(80, [254, 122, 79], seed))
  for (let i = 0; i < 161; i++) {
    const x = 386 + rand() * 616,
      y = 489 - (x - 470) * 0.212 + rand() * 61
    const r = rand() ** 3 * 28 + 1
    c.drawImage(stones[i % 4], x - r, y - r, r * 2, r * 2)
    if (i % 6 === 0) crystal(c, x, y - r * 0.27, r * 1.74, 0.5 - rand(), 2)
  }
}

function kerf(c: Ctx) {
  sky(c, [98, 71, 65], -0.48, 51)
  const rand = seeded('half_dust')
  c.save()
  c.translate(653, 259)
  c.rotate(0.22)
  c.save()
  c.beginPath()
  c.rect(0, -223, 225, 446)
  c.clip()
  crust(c, 0, 0, 221, false)
  c.restore()
  // A cut normal to the line of sight would be a circle. Foreshorten only its width.
  const w = 174,
    h = 442,
    t = surface(w, h),
    im = t.createImageData(w, h),
    d = im.data
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = k / 87 - 1,
        y = j / 221 - 1,
        r = dist(x, y)
      if (r > 1) continue
      const m = fb(x * 5, y * 6),
        n = fb(x * 21 + m, y * 24),
        s = r + 0.062 * m + 0.028 * n
      const edge = peak((s - 0.927) * 89) + peak((s - 0.42) * 117)
      const streak = noise(x * 8, y * 430)
      const heat = ramp(0.96, 0.11, s) * (0.88 + n * 0.39 + streak * 0.11)
      const crust = ramp(0.925, 0.979, r) * (0.57 - y * 0.33 + n * 0.35)
      d[i] = 62 + heat * 270 + crust * 133 + edge * 180 + n * 73
      d[i + 1] = 23 + heat * 112 + crust * 142 + edge * 74 + clamp(0.26 - s) * 380 + n * 41
      d[i + 2] = 35 + heat * 32 + crust * 131 + edge * 21 + clamp(0.23 - s) * 335 + n * 40
      d[i + 3] = 255
    }
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, -87, -221)
  glow(c, -4, -8, 201, '#ff5827', 0.55, 0.49, 1.56)
  for (let j = 0; j < 23; j++) {
    const y = (rand() - 0.5) * 431,
      edge = -87 * Math.sqrt(1 - sq(y / 221))
    const spread = rand() * 286
    glow(c, edge - 34, y, spread * 0.86, '#ffbf83', 0.075, 0.06, 0.08)
    for (let i = 0; i < 92; i++) {
      const v = rand() ** 1.74 * spread
      c.fillStyle = i % 3 ? '#d5966236' : '#ebc4ab7c'
      c.fillRect(edge - v, y - v * 0.092 + (rand() - 0.5) * (13 + v * 0.22), rand() ** 3 * 2.6 + 0.48, rand() + 0.36)
    }
  }
  c.restore()
}

// Reuse small lit fragments along the sorted bands, with the same sun on every face.
function stone(size: number, tone: RGB, seed: number) {
  const t = surface(size, size),
    im = t.createImageData(size, size),
    d = im.data
  for (let j = 0, i = 0; j < size; j++)
    for (let k = 0; k < size; k++, i += 4) {
      const x = (k * 2) / size - 1,
        y = (j * 2) / size - 1
      const f = fb(2 * x + seed, y * 2),
        q = 0.69 - x * x - y * y + f * 0.52
      if (q <= 0) continue
      const z = Math.sqrt(q)
      const a = x * 7 + z * 2 + seed,
        b = y * 8 + z * 4
      const n = fb(a, b),
        grain = noise(a * 14, b * 13)
      const light = clamp(-x * 0.51 - y * 0.86 + f * 0.68 + n * 0.53 + grain * 0.22)
      const rock = (0.94 + f * 0.74 + n * 1.3 + grain * 0.48) * light
      const rim = (1 - ramp(0, 0.065, q)) * clamp(-y + 0.3) * 0.62
      d[i] = 7 + tone[0] * (rock + rim)
      d[i + 1] = 11 + tone[1] * (rock + rim)
      d[i + 2] = 21 + tone[2] * (rock + rim)
      d[i + 3] = 255
    }
  t.putImageData(im, 0, 0)
  return t.canvas
}
function sorting(c: Ctx) {
  sky(c, [112, 107, 94], -0.53, 27)
  const rand = seeded('sorting_ground')
  flare(c, 211, 93, 28, '#ffcb78')
  glow(c, 211, 93, 155, '#ff9c4e', 0.27)
  const colors: RGB[] = [
    [250, 205, 139],
    [173, 213, 231],
    [221, 128, 92],
  ]
  c.save()
  c.translate(714, 288)
  c.rotate(-0.59)
  for (let j = 0; j < 3; j++) {
    const radius = [4, 11, 29][j],
      y = [-123, -43, 86][j]
    const chips = Array.from({ length: 6 }, (_, i) => stone(radius * 3, colors[j], i * 65 + j * 4))
    glow(c, 0, y, 560, ['#ffbf62', '#99bdff', '#d57632'][j], 0.21, 0.077)
    const n = [940, 286, 59][j]
    for (let i = 0; i < n; i++) {
      const x = rand() * 1020 - 614,
        w = radius * (0.92 + rand() * 0.19)
      const dy = (rand() - 0.5) * (radius * 2.4 + 19)
      c.drawImage(chips[i % chips.length], x - w, y + dy - w, w * 2, w * 2)
    }
  }
  c.restore()
}
function cache(c: Ctx) {
  sky(c, [50, 100, 115], 0.21, 62)
  const rand = seeded('archive')
  const rocks = [2, 7, 19].map((seed) => stone(89, [158, 141, 130], seed))
  for (let j = 0; j < 48; j++) {
    const x = rand() * 853 + 170,
      r = 1 + rand() ** 3 * 22
    c.drawImage(rocks[j % 3], x, 187 + x * 0.22 + (rand() - 0.5) * 340, r, r)
  }
  c.drawImage(stone(328, [167, 145, 132], 31), 415, 119, 621, 583)
  c.save()
  c.translate(712, 252)
  c.rotate(-0.245)
  glow(c, 0, -51, 227, '#37ecca', 0.38)
  const lens = (w: number, h: number, col: string | CanvasGradient) => {
    c.beginPath()
    c.moveTo(-w, 0)
    c.bezierCurveTo(-w * 0.61, -h * 1.53, w * 0.82, -h * 1.19, w, 0)
    c.bezierCurveTo(w * 0.7, h * 1.24, -w * 0.59, h * 1.51, -w, 0)
    c.fillStyle = col
    c.fill()
    c.strokeStyle = '#b2dad8'
    c.lineWidth = 1.35
    c.stroke()
  }
  lens(148, 88, grad(c, 0, -92, 0, 89, '#efffff', '#55758a', '#181d29', '#961', '#101426'))
  lens(137, 78, grad(c, 0, -86, 0, 81, '#9bfadf', '#225862', '#173345'))
  c.save()
  c.clip()
  for (let i = -23; i < 23; i++) {
    for (const q of [-1, 1])
      line(
        c,
        [
          [i * 9 + q * 78, -81],
          [i * 9 - q * 78, 81],
        ],
        '#83ffdc91',
        1
      )
  }
  c.restore()
  lens(119, 63, grad(c, -89, -51, 29, 59, '#e7c797', '#43777e', '#183643', '#11232e', '#477a7f'))
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(sign, 1)
    for (let j = 0; j < 8; j++) {
      const g = grad(c, 15, -21, 118, 6, '#477d8a', '#b7ecda', '#4d788e', '#182332', '#8ba8aa')
      face(
        c,
        [
          [17, -49 + 6 * j],
          [95 - 6 * j, -32 + j * 7],
          [109 - j * 8, -27 + j * 9],
          [51 - j * 5, -31 + j * 11],
        ],
        g,
        '#1c2734'
      )
    }
    c.restore()
  }
  for (const [r, color] of [
    [39, '#172e3a'],
    [34, '#cdcdac'],
    [31, '#0e252d'],
    [26, '#5aabac'],
    [22, '#070f20'],
  ] as const)
    ellipse(c, 0, 0, r * 0.82, r, color)
  for (let j = 0; j < 30; j++) {
    const a = (j * TAU) / 30
    line(
      c,
      [
        [Math.cos(a) * 22, Math.sin(a) * 27],
        [Math.cos(a) * 26, Math.sin(a) * 32],
      ],
      '#78ffe5',
      1
    )
  }
  flare(c, 0, 0, 17, '#6affee')
  for (let i = 0; i < 4; i++) {
    c.beginPath()
    c.ellipse(0, 0, 50 + i * 19, 67 + i * 25, -0.2, 3.66, 5.62)
    c.strokeStyle = '#76ffea57'
    c.lineWidth = 1.4
    c.stroke()
  }
  glow(c, 0, -41, 94, '#41fce4', 0.21)
  for (let i = 0; i < 92; i++) {
    const x = rand() * 354 - 177,
      r = rand() * 70 + 11
    c.drawImage(rocks[i % 3], x - r * 0.5, 19 + rand() * 72, r, r)
  }
  c.restore()
}
function smelt(c: Ctx) {
  sky(c, [131, 76, 68], 0.36, 67)
  flare(c, 288, 130, 23, '#ffc475')
  glow(c, 288, 130, 171, '#ffa34a', 0.26)
  // Uniform globules seen almost end on. Keep the pitch constant in bead diameters.
  const rand = seeded('slag')
  for (let i = 0; i < 37; i++) {
    const u = 1.085 * Math.pow(0.895, 36 - i)
    const x = 367 + u * 558,
      y = 172 + u * 133 + u * u * 133
    const r = u * 31.2,
      heat = ramp(0.14, 1.04, u)
    const colour = (red: number, green: number, blue: number) =>
      'rgb(' + Math.round(red) + ' ' + Math.round(green) + ' ' + Math.round(blue) + ')'
    for (let j = -2; j <= 2; j++) {
      const a = x - j * r * 1.26,
        b = y + j * r * 1.8
      const g = c.createRadialGradient(a - r * 0.31, b - r * 0.54, 0, a, b, r)
      g.addColorStop(0, '#ffe6b2')
      g.addColorStop(0.14, colour(102 + heat * 133, 89 + heat * 9, 85 - heat * 32))
      g.addColorStop(0.41, colour(20 + heat * 156, 20 + heat * 22, 28 - heat * 3))
      g.addColorStop(0.82, colour(6 + heat * 112, 10 + heat * 6, 19 + heat * 8))
      g.addColorStop(0.98, colour(94 + heat * 158, 69 + heat * 22, 59 - heat * 23))
      ellipse(c, a, b, r, r, g)
      if (heat) {
        glow(c, a, b, r * 2.61, '#ff3613', heat * 0.21)
        for (let k = 0; k < r * 0.77; k++) {
          const p = rand() * TAU,
            s = rand() * r * 0.78
          ellipse(c, a + s * Math.cos(p), b + s * Math.sin(p), r * 0.07, 0.58, '#ffc55e59', p)
        }
      }
    }
  }
}

export const artifacts = {
  the_array: array,
  shielded_data_cache: cache,
  the_kerf: kerf,
  sorting_ground: sorting,
  smelt_line: smelt,
}

export function mist(c: Ctx, id: string, type: string, cls: string, lore: string): void {
  if (id === 'jovian_extraction_zone') return jovian(c)
  if (id === 'stellar_siphon') return siphon(c)
  if (id === 'the_bleeding_ring') return bleeding(c)
  cloud(c, id, type === 'gas_cloud', cls, lore.toLowerCase())
  if (cls === 'atmospheric') vents(c, id)
  if (id === 'trade_winds') claims(c)
  if (id === 'drifters_haze') {
    hauler(c, 712, 263, 1.17, -0.19, '#be601f')
    line(
      c,
      [
        [696, 273],
        [655, 323],
        [585, 339],
      ],
      '#bbccc1',
      1.2
    )
    ellipse(c, 585, 339, 11, 6, '#694533')
    flare(c, 577, 339, 5, '#ff9058')
    glow(c, 570, 349, 98, '#55ffd4', 0.4, 0.18, -0.44)
  }
}
