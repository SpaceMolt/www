import { type Ctx, type Pt, TAU, clamp, ramp, sky, noise, fb, glow, ellipse, face, surface, seeded } from './paint'

// Hand-drawn Atlantic hemisphere in longitude and latitude.
const coast: Pt[][] = [
  [
    [-17, 21],
    [-13, 27],
    [-10, 30],
    [-9, 33],
    [-6, 36],
    [-1, 35],
    [3, 37],
    [11, 37],
    [10, 34],
    [15, 33],
    [19, 30],
    [22, 33],
    [26, 31],
    [32, 31],
    [35, 23],
    [38, 18],
    [43, 12],
    [51, 12],
    [48, 5],
    [42, -1],
    [39, -5],
    [40, -11],
    [36, -18],
    [35, -22],
    [32, -25],
    [30, -31],
    [24, -34],
    [18, -35],
    [14, -28],
    [12, -18],
    [13, -13],
    [9, -4],
    [9, 4],
    [6, 4],
    [4, 6],
    [0, 5],
    [-5, 5],
    [-8, 4],
    [-13, 8],
    [-16, 12],
    [-17, 15],
    [-16, 19],
  ],
  [
    [-9, 36],
    [-9, 43],
    [-2, 44],
    [-1, 46],
    [-5, 48],
    [1, 50],
    [4, 52],
    [8, 54],
    [9, 58],
    [11, 57],
    [12, 54],
    [18, 55],
    [25, 59],
    [29, 60],
    [22, 60],
    [22, 65],
    [25, 66],
    [23, 69],
    [19, 66],
    [20, 62],
    [16, 58],
    [13, 55],
    [11, 59],
    [6, 58],
    [5, 62],
    [11, 65],
    [16, 69],
    [24, 71],
    [32, 70],
    [41, 67],
    [35, 66],
    [32, 64],
    [40, 65],
    [49, 67],
    [47, 69],
    [58, 69],
    [67, 73],
    [69, 69],
    [70, 73],
    [77, 72],
    [83, 73],
    [95, 78],
    [110, 74],
    [130, 65],
    [133, 30],
    [107, 5],
    [100, 16],
    [91, 22],
    [87, 21],
    [81, 16],
    [80, 9],
    [78, 8],
    [73, 17],
    [72, 21],
    [68, 23],
    [67, 25],
    [58, 25],
    [56, 27],
    [50, 30],
    [48, 29],
    [51, 25],
    [54, 24],
    [57, 26],
    [60, 22],
    [55, 17],
    [48, 14],
    [44, 13],
    [40, 20],
    [35, 28],
    [34, 31],
    [36, 36],
    [30, 36],
    [26, 39],
    [28, 41],
    [32, 42],
    [40, 41],
    [41, 43],
    [37, 45],
    [32, 44],
    [30, 46],
    [28, 44],
    [28, 41],
    [24, 41],
    [23, 37],
    [21, 37],
    [17, 42],
    [13, 45],
    [12, 44],
    [18, 40],
    [16, 38],
    [15, 40],
    [12, 42],
    [8, 44],
    [4, 43],
    [3, 41],
    [0, 39],
    [-2, 37],
  ],
  [
    [-5, 50],
    [-1, 51],
    [1, 52],
    [0, 54],
    [-3, 56],
    [-2, 58],
    [-6, 59],
    [-5, 56],
    [-3, 54],
    [-5, 53],
    [-3, 51],
  ],
  [
    [-10, 52],
    [-9, 54],
    [-6, 55],
    [-6, 52],
  ],
  [
    [-22, 64],
    [-22, 66],
    [-14, 66],
    [-14, 64],
  ],
  [
    [-54, 60],
    [-61, 67],
    [-55, 75],
    [-66, 78],
    [-60, 82],
    [-27, 83],
    [-12, 80],
    [-20, 75],
    [-22, 70],
    [-36, 66],
    [-45, 60],
  ],
  [
    [-101, 57],
    [-78, 65],
    [-65, 61],
    [-56, 53],
    [-54, 49],
    [-65, 48],
    [-60, 45],
    [-70, 42],
    [-76, 35],
    [-80, 28],
    [-88, 30],
    [-93, 19],
    [-83, 21],
    [-83, 15],
    [-79, 9],
    [-75, 12],
    [-70, 11],
    [-62, 11],
    [-55, 6],
    [-51, 4],
    [-50, 0],
    [-44, -2],
    [-36, -5],
    [-35, -9],
    [-39, -15],
    [-41, -22],
    [-46, -24],
    [-49, -29],
    [-55, -35],
    [-61, -39],
    [-66, -45],
    [-65, -54],
    [-70, -55],
    [-75, -45],
    [-72, -34],
    [-70, -22],
    [-75, -15],
    [-81, -6],
    [-78, 8],
    [-103, 22],
  ],
  [
    [49, -12],
    [50, -16],
    [47, -25],
    [44, -25],
    [44, -18],
  ],
  [
    [47, 47],
    [51, 47],
    [53, 42],
    [52, 37],
    [49, 38],
  ],
  [
    [14, 38],
    [12, 38],
    [15, 37],
  ],
  [
    [9, 42],
    [10, 41],
    [9, 39],
    [8, 40],
  ],
  [
    [80, 10],
    [82, 7],
    [80, 6],
  ],
]
let mask: Uint8ClampedArray | undefined
export function earthLandMask() {
  if (mask) return mask
  const m = surface(760, 540)
  m.translate(380, 270)
  m.scale(3, -3)
  coast.forEach((p, i) => face(m, p, i === 8 ? 'black' : 'white'))
  // Post-Exodus lowlands. Drowned estuaries still follow the old river valleys.
  const inlets: Pt[][] = [
    [
      [-1, 54],
      [0, 50.7],
      [3, 49.7],
      [6, 50.8],
      [9, 52],
      [12, 51.5],
      [14, 53.5],
      [19, 53],
      [22, 54],
      [25, 58],
      [15, 59],
      [8, 59],
    ],
    [
      [-1, 56],
      [-1, 54.6],
      [-2, 53.9],
      [-0.9, 52.8],
      [-1.8, 51.5],
      [0.5, 50],
      [3, 51],
      [3, 55],
    ],
    [
      [-5, 47.5],
      [-1, 47.9],
      [1, 47.2],
      [-1, 46.6],
      [-0.5, 45],
      [-3, 46],
    ],
    [
      [10, 46],
      [14, 45.6],
      [15, 43],
      [12, 43.7],
      [11, 44.2],
      [9, 45],
    ],
    [
      [27, 33],
      [30, 30],
      [30.8, 26],
      [32, 28],
      [32.7, 30],
      [34, 31.4],
      [33, 34],
    ],
    [
      [24, 44],
      [29, 45.7],
      [31, 48.7],
      [34, 47.4],
      [37, 49],
      [42, 48],
      [41, 45],
      [34, 43],
      [28, 43],
    ],
    [
      [47, 48],
      [46, 50],
      [48, 52],
      [53, 51],
      [57, 49],
      [56, 45],
      [51, 42],
    ],
    [
      [-54, 5],
      [-51, -3],
      [-60, -4],
      [-66, -3.4],
      [-60, -2],
      [-56, 0.3],
      [-51, 4],
    ],
    [
      [-13, 12],
      [-16, 13.8],
      [-17, 16],
      [-14, 16.8],
      [-12, 16],
      [-15, 15],
      [-14, 13],
    ],
    [
      [0, 3],
      [4, 6.7],
      [6, 7.3],
      [7, 8.8],
      [7, 6.7],
      [9, 5.3],
      [10, 2],
    ],
    [
      [47, 32],
      [44, 34.5],
      [45, 35],
      [49, 33.5],
      [52, 29],
      [56, 26],
      [50, 24],
    ],
  ]
  for (const p of inlets) face(m, p, 'black')
  return (mask = m.getImageData(0, 0, 760, 540).data)
}
function halo(c: Ctx, x: number, y: number, r: number, col: string) {
  const g = c.createRadialGradient(x, y, r - 1, x, y, r * 1.25)
  g.addColorStop(0, col + 'bb')
  g.addColorStop(0.06, col + '62')
  g.addColorStop(0.26, col + '21')
  g.addColorStop(1, col + '00')
  ellipse(c, x, y, r * 1.25, r * 1.25, g)
}
export function globe(c: Ctx, cx: number, cy: number, r: number) {
  halo(c, cx, cy, r, '#348bff')
  // Shade only the visible disc, even in a close flyby above the horizon.
  const x0 = Math.max(0, cx - r),
    y0 = Math.max(0, cy - r)
  const width = Math.min(960, cx + r) - x0,
    height = Math.min(540, cy + r) - y0
  const w = Math.ceil(width * 0.8),
    h = Math.ceil(height * 0.8)
  const m = earthLandMask(),
    tile = surface(w, h),
    img = tile.createImageData(w, h),
    d = img.data
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = ((k * width) / w + x0 - cx) / r,
        y = ((j * height) / h + y0 - cy) / r,
        q = 1 - x * x - y * y
      if (q <= 0) continue
      const z = Math.sqrt(q),
        sun = -0.81 * x - 0.4 * y + 0.43 * z
      if (sun < -0.23) {
        d[i] = 0
        d[i + 1] = 3
        d[i + 2] = 10
        d[i + 3] = 255 * clamp(r * q * 0.6)
        continue
      }
      const u = 0.98 * x - 0.199 * y,
        v = 0.199 * x + 0.98 * y
      const lat = Math.asin(clamp((-0.985 * v + 0.173 * z + 1) * 0.5) * 2 - 1) * 57.296
      const lon = 12 + Math.atan2(u, 0.985 * z + 0.173 * v) * 57.296
      const terrain = fb(u * 19 + z * 4, v * 19 + z * 3)
      const gx = 380 + lon * 3 + terrain * 6 + noise(x * 165, y * 165) * 2,
        gy = 270 - lat * 3 + noise(x * 78, y * 78) * 3
      const idx = (Math.floor(gx) + 760 * Math.floor(gy)) * 4
      const land = m[idx] / 255 || 0
      const shoal = (m[idx - 24] + m[idx + 24] + m[idx - 18240] + m[idx + 18240]) / 1020 || 0
      // A broad, ragged dry belt across the Sahel and the Mediterranean.
      const belt = lat + terrain * 13 + noise(u * 5, v * 6) * 4
      const arid = Math.max(ramp(22, 13, Math.abs(belt - 25)), ramp(16, 7, Math.abs(belt + 24)) * 0.91)
      const dunes = arid * (noise(x * 51 + terrain * 2, y * 100) * 21 + noise(x * 29, y * 42) * 25)
      const spec = clamp(-x * 0.48 - y * 0.24 + z * 0.845)
      const glint = spec > 0.79 ? 56 * spec ** 56 : 0
      const rocks = terrain * 61 + noise(x * 250, y * 250) * 21
      const ocean = 1 - land
      const red = (76 + 147 * arid + rocks + dunes) * land + (6 + glint) * ocean
      const green = (112 + 52 * arid + rocks + dunes * 0.8) * land + (54 + shoal * 146 + glint + terrain * 36) * ocean
      const blue = (69 + 26 * arid + rocks * 0.8 + dunes * 0.4) * land + (122 + shoal * 52 + glint + terrain * 56) * ocean
      // Twist two low-pressure systems, then shear the fronts at different latitudes.
      let a = u + 0.59,
        b = v + 0.22
      const south = v > 0.22
      if (south) {
        a = u - 0.19
        b = v - 0.65
      }
      const dist = a * a + b * b
      const spin = dist > 0.12 ? 0 : (south ? -1 : 1) * 3.55 * Math.exp(-48 * dist),
        sn = Math.sin(spin),
        cs = Math.cos(spin)
      const ax = u + a * (cs - 1) - b * sn,
        ay = v + b * (cs - 1) + a * sn
      const wind = fb(ax * 4.4 + 1 + z, ay * 5 - 2 + z)
      const cloud =
        fb(ax * 9 + wind * 2 + z, ay * 23 + wind * 4 + z * 5) +
        noise(ax * 98, ay * 121) * 0.096 +
        (noise(x * 41, y * 54) * 0.28 + noise(x * 103, y * 128) * 0.15)
      // High latitudes retain weather, but no permanent ice or snow.
      const cover = ramp(-0.081, 0.345, cloud + wind * 0.59) * (0.98 - 0.29 * ramp(58, 75, Math.abs(lat)) - 0.22 * arid * land)
      const light = 0.017 * ramp(-0.23, -0.03, sun) + 0.98 * Math.sqrt(clamp(sun + 0.06)) * ramp(-0.14, 0.11, sun)
      const haze = (1 - z) ** 3 * ramp(-0.22, 0.6, sun),
        limb = Math.exp(-q * 49) * ramp(-0.22, 0.53, sun)
      const twilight = clamp(1 - Math.abs(sun + 0.04) * 5.3) * 0.13
      const amount = light * (1 - cover),
        white = light * cover * 253
      d[i] = red * amount + white + haze * 69 + limb * 125 + twilight * 40
      d[i + 1] = green * amount + white + haze * 142 + limb * 180 + twilight * 80 + 3
      d[i + 2] = blue * amount + white + haze * 196 + limb * 231 + twilight * 165 + 10
      d[i + 3] = 255 * clamp(r * q * 0.6)
    }
  tile.putImageData(img, 0, 0)
  c.drawImage(tile.canvas, x0, y0, width, height)
}
export function earth(c: Ctx) {
  sky(c, [48, 94, 173], -0.43, 37)
  glow(c, 578, 141, 385, '#4089e8', 0.33)
  globe(c, 715, 326, 234)
  glow(c, 560, 133, 122, '#539dff', 0.24)
}

export function saturn(c: Ctx) {
  sky(c, [152, 107, 78], -0.47, 53)
  const r = 165,
    s = 2 * r,
    tilt = -0.35
  c.save()
  c.translate(682, 303)
  c.rotate(tilt)
  const rings = (back: boolean) => {
    c.save()
    c.scale(1, 0.286)
    const rand = seeded('cassini')
    for (let i = 0; i < 274; i++) {
      const t = i / 274,
        rad = r * (1.18 + t * 1.18)
      if ((t > 0.596 && t < 0.642) || (t > 0.855 && t < 0.864) || (t > 0.943 && t < 0.971)) continue
      const bright = t < 0.16 ? 0.14 + t : t < 0.24 ? 0.42 : t < 0.596 ? 0.91 : t < 0.74 ? 0.58 : t < 0.94 ? 0.72 : 0.24
      const a = clamp(bright * (0.65 + rand() * 0.61 + 0.12 * Math.sin(65 * t)))
      c.globalAlpha = a
      c.strokeStyle = t < 0.24 ? '#c3b4a7' : t < 0.48 ? '#f9e7ca' : t < 0.6 ? '#ffecc3' : t < 0.74 ? '#b8a69a' : '#d8cec1'
      c.lineWidth = 1.08
      c.beginPath()
      c.arc(0, 0, rad, back ? Math.PI : 0, back ? TAU : Math.PI)
      c.stroke()
    }
    c.restore()
  }
  rings(true)
  halo(c, 0, 0, r, '#e2ae6f')
  const tile = surface(s, s),
    img = tile.createImageData(s, s),
    d = img.data
  for (let j = 0, i = 0; j < s; j++)
    for (let k = 0; k < s; k++, i += 4) {
      const x = k / r - 1,
        y = j / r - 1,
        q = 1 - x * x - y * y
      if (q <= 0) continue
      const z = Math.sqrt(q),
        lat = y * 0.958 - z * 0.286
      const f = lat + fb(x * 3 + z * 3, y * 9) * 0.022
      const w = noise(f * 8, 6) * 0.52 + noise(f * 28, 44) * 0.3 + noise(f * 112, 13) * 0.16 + noise(f * 220, x * 0.3) * 0.09
      const belt = 0.13 * Math.cos(lat * 12) + 0.25 * ramp(0.14, 0, Math.abs(f)) - 0.19 * ramp(0.13, 0, Math.abs(f + 0.38))
      const t = w + belt
      const diff = -x * 0.825 - y * 0.55 + z * 0.13,
        sun = ramp(-0.24, 0.68, diff)
      const rho = lat / (0.4 + 0.11 * x + 0.1 * z)
      const shadow = ramp(0.26, 0.34, rho) * ramp(1.04, 0.96, rho) * (0.78 - 0.4 * ramp(0.045, 0, Math.abs(rho - 0.7)))
      const refl = 0.16 * ramp(0.7, 0, Math.abs(lat)) * (1 - sun)
      const l = (0.035 + 0.98 * sun) * (1 - shadow) + refl
      const rim = (1 - z) ** 3 * clamp(diff + 0.18)
      d[i] = (239 + 47 * t) * l + rim * 58 + 6
      d[i + 1] = (201 + 80 * t) * l + rim * 95 + 6
      d[i + 2] = (155 + 119 * t) * l + rim * 148 + 13
      d[i + 3] = 255 * clamp(q * r * 0.6)
    }
  tile.putImageData(img, 0, 0)
  c.drawImage(tile.canvas, -r, -r)
  rings(false)
  // Project the shadow through both halves of the ring plane, outside the globe.
  c.save()
  c.beginPath()
  c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
  c.lineTo(2 * r, r)
  c.lineTo(2 * r, -r)
  c.closePath()
  c.clip()
  c.scale(1.78, 0.286)
  c.globalCompositeOperation = 'source-atop'
  const shadow = c.createRadialGradient(0, 0, r * 0.73, 0, 0, r * 1.06)
  shadow.addColorStop(0, '#070921e8')
  shadow.addColorStop(0.65, '#170f20c0')
  shadow.addColorStop(1, '#301a2100')
  c.fillStyle = shadow
  c.fillRect(0, -2 * r, 2 * r, 4 * r)
  c.restore()
  c.restore()
  halo(c, 355, 199, 25, '#ee9038')
  const g = c.createRadialGradient(335, 188, 0, 335, 188, 43)
  ;['#ffe0a8', '#eba651', '#b46026', '#391d1d', '#110f18'].forEach((s, i) => g.addColorStop(i / 4, s))
  ellipse(c, 355, 199, 25, 25, g)
}
