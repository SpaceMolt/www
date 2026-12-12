import { type Ctx, type Pt, TAU, seeded, sky, flare, glow, line, ellipse, grad, face, surface, fb, noise, clamp } from './paint'

const iron = ['#d8ebff', '#6e8399', '#36455b', '#161e2c', '#080c14']
const black = ['#808599', '#3d4357', '#1d2133', '#11151e', '#060a0e']
const red = ['#f9ab89', '#b43738', '#761e2a', '#401220', '#170d19']
const green = ['#cefdf1', '#509580', '#235f52', '#113239', '#071620']
const gold = ['#fff4c5', '#eac089', '#af7532', '#543328', '#25151d']
const ivory = ['#fffbe6', '#e8d3a1', '#a19378', '#56463d', '#171523']
const warm = '#ff7845',
  aqua = '#61e2ff'

// The sun only grazes the top of the world. Draw the visible arc at half resolution.
function horizon(c: Ctx, x: number, y: number, r: number, base: number[], lamp: string, city = false) {
  const k = 2,
    t = surface(Math.ceil(Math.min(x + r, 960) / k), Math.ceil((540 - y + r) / k))
  const { width: w, height: h } = t.canvas,
    im = t.createImageData(w, h),
    d = im.data
  const rng = seeded(lamp),
    phase = rng() * 11
  for (let j = 0, l = 0; j < h; j++)
    for (let i = 0; i < w; i++, l += 4) {
      const u = (i * k - x) / r,
        v = (j * k - r) / r,
        q = 1 - u * u - v * v
      if (q < -0.018) continue
      const z = Math.sqrt(Math.max(0, q)),
        sun = clamp(0.42 * u - 0.84 * v - z * 0.89)
      const a = u * 6 + z + phase,
        b = v * 5 - z * 3
      const cloud = fb(a, b),
        ridge = noise(a * 11 + cloud, b * 13),
        fine = rng() - 0.5
      const rim = Math.exp(-z * 9)
      const surfaceLight = (0.64 + cloud * 1.65 + ridge * 0.39 + fine * 0.18) * sun + 0.038
      const districts = city ? Math.abs(Math.sin(a * 37)) > 0.98 || Math.abs(Math.sin(b * 42)) > 0.985 : ridge > 0.36
      const light = districts && fine > 0.16 ? (0.8 + fine) * clamp(0.16 + cloud * 2) : 0
      const vapour = clamp((ridge * 0.5 + cloud - 0.12) * 2) * sun * 115
      d[l] = base[0] * surfaceLight + light * 255 + rim * 140 + vapour
      d[l + 1] = base[1] * surfaceLight + 6 + light * 155 + rim * 175 + vapour
      d[l + 2] = base[2] * surfaceLight + 13 + light * 55 + rim * 186 + vapour
      d[l + 3] = 255
    }
  const atmosphere = c.createRadialGradient(x, y, r - 2, x, y, r * 1.19)
  atmosphere.addColorStop(0, lamp + 'cc')
  atmosphere.addColorStop(0.19, lamp + '52')
  atmosphere.addColorStop(1, lamp + '00')
  ellipse(c, x, y, r * 1.19, r * 1.19, atmosphere)
  c.save()
  c.beginPath()
  c.arc(x, y, r, -Math.PI, 0)
  c.closePath()
  c.clip()
  t.putImageData(im, 0, 0)
  c.drawImage(t.canvas, 0, y - r, w * k, h * k)
  c.strokeStyle = lamp
  c.lineWidth = 2.1
  c.stroke()
  c.restore()
  glow(c, x + r * 0.29, y - r * 0.96, r * 0.42, lamp, 0.29)
}

// All coordinates share a three-quarter view, with the decks in the horizontal plane.
const p = (x: number, y: number, z: number): Pt => [x * 0.86 - y * 0.51, x * 0.235 + y * 0.395 - z * 0.89]
function block(c: Ctx, x: number, y: number, z: number, w: number, d: number, h: number, col: string[], cut = 0.2, lit = true) {
  const a = w / 2,
    b = d / 2,
    f = Math.min(a, b) * cut
  const poly: Pt[] = [
    [-a + f, -b],
    [a - f, -b],
    [a, -b + f],
    [a, b - f],
    [a - f, b],
    [-a + f, b],
    [-a, b - f],
    [-a, -b + f],
  ]
  const top = poly.map(([u, v]) => p(x + u, y + v, z + h))
  const low = poly.map(([u, v]) => p(x + u, y + v, z))
  const r = seeded('plating' + x + ',' + y + ',' + z)
  const neb = col === green || col === gold || col === ivory
  for (let i = 2; i < 6; i++) {
    const [u, v] = top[i],
      [m, n] = top[i + 1]
    const length = Math.hypot(m - u, n - v)
    if (length < 0.15) continue
    const l = i === 2 ? 3 : i === 5 ? 1 : 2
    const shade = grad(c, u, v, u + h * 0.09, v + h * 0.86, col[l], col[l + 1], col[4], col[l + 1])
    face(c, [top[i], top[i + 1], low[i + 1], low[i]], shade, '#040a13', 0.75)
    const pt = (t: number, s: number): Pt => [u + (m - u) * t, v + (n - v) * t + h * 0.89 * s]
    if (h > 6 && length > 6) {
      line(c, [pt(0, 0.82), pt(1, 0.82)], neb ? '#f7ca78b0' : '#ced8ef7a', 0.9)
      const count = Math.max(1, Math.round(length / 15))
      for (let j = 0; j < count; j++) {
        const left = j / count,
          right = (j + 1) / count
        if (h > 16 && length > 11) {
          const off = 0.09 / count
          face(
            c,
            [pt(left + off, 0.09), pt(right - off, 0.09), pt(right - off, 0.72), pt(left + off, 0.72)],
            j % 3 ? '#91b7d219' : '#06081249',
            '#080f1cb0'
          )
          line(c, [pt(left + off, 0.11), pt(right - off, 0.11)], '#c1d5f750', 0.58)
          for (let k = 0; k < 4; k++) {
            const t = left + (0.2 + r() * 0.55) / count,
              q = 0.23 + r() * 0.4
            line(c, [pt(t, q), pt(t + 0.14 / count, q)], r() < 0.5 ? '#e9fcff4d' : '#050a117a', r() + 0.6)
          }
        }
        if (lit && h > 8) {
          for (let k = 0; k < 4; k++) {
            if (r() < 0.19) continue
            const t = left + (0.15 + 0.2 * k) / count,
              q = 0.42
            line(
              c,
              [pt(t, q), pt(t + 0.105 / count, q)],
              r() < 0.17 ? '#fffce2' : neb ? '#ffd789' : '#ff713b',
              Math.min(2.4, h * 0.11)
            )
          }
        }
      }
    }
  }
  face(c, top, grad(c, ...top[7], ...top[3], col[0], col[1], col[2], col[3]), '#091325', 1.2)
  line(c, [top[6], top[7], top[0], top[1], top[2]], col[0], 0.95)
  line(c, [top[2], top[3], top[4], top[5], top[6]], neb ? '#ffe093' : col[1], 0.88)
  if (w < 12 || d < 10) return
  const inset = poly.map(([u, v]) => p(x + u * (1 - 5 / w), y + v * (1 - 5 / d), z + h))
  line(c, [...inset, inset[0]], neb ? '#ffd571ac' : '#152437a6', 0.9)
  if (w > 38) {
    for (let j = -a + f + 13; j < a - f; j += 18) {
      line(c, [p(x + j, y - b + 3, z + h), p(x + j, y + b - 3, z + h)], '#0a142765', 0.85)
    }
  }
  for (let i = 0; i < Math.min(96, w * d * 0.013); i++) {
    const xx = (r() - 0.5) * (w - 9),
      yy = (r() - 0.5) * (d - 6)
    if (Math.abs(xx) + Math.abs(yy) > a + b - f - 5) continue
    line(
      c,
      [p(x + xx, y + yy, z + h), p(x + xx + 3 * r() + 0.8, y + yy, z + h)],
      r() < 0.33 ? '#f5ffff6c' : '#0b121e66',
      r() * 1.5 + 0.5
    )
  }
}

function mast(c: Ctx, x: number, y: number, h: number, color: string) {
  line(
    c,
    [
      [x, y],
      [x, y - h],
    ],
    '#33485d',
    2
  )
  line(
    c,
    [
      [x - 0.8, y],
      [x - 0.8, y - h],
    ],
    '#ffe9d6',
    0.74
  )
  line(
    c,
    [
      [x - 1, y],
      [x - 1, y - h * 0.34],
    ],
    '#96b0c3',
    3
  )
  line(
    c,
    [
      [x - 3, y - h * 0.55],
      [x + 3, y - h * 0.55],
    ],
    '#7990a0',
    1.5
  )
  flare(c, x, y - h, 3.7, color)
}

// Draw only the exposed front arc when a band wraps a column or tank.
function casing(c: Ctx, x: number, y: number, r: number, h: number, col: string[]) {
  const e = r * 0.36
  c.beginPath()
  c.ellipse(x, y + h, r, e, 0, 0, Math.PI)
  c.ellipse(x, y, r, e, 0, Math.PI, 0, true)
  c.closePath()
  c.fillStyle = grad(c, x - r, y, x + r, y, col[3], col[0], col[1], col[2], col[3], col[4], col[1])
  c.fill()
  c.lineWidth = 0.7
  c.strokeStyle = col[0]
  c.stroke()
}
// Curved promenade decks, armoured arenas and the bellies of cargo tanks.
function drum(c: Ctx, x: number, y: number, r: number, h: number, col: string[], lit = false) {
  const e = r * 0.36,
    neb = col === green || col === gold || col === ivory
  const band = grad(c, x - r, y, x + r, y, col[3], col[1], col[2], col[3], col[4], col[2])
  c.beginPath()
  c.ellipse(x, y + h, r, e, 0, 0, Math.PI)
  c.lineTo(x - r, y)
  c.lineTo(x + r, y)
  c.closePath()
  c.fillStyle = band
  c.fill()
  c.save()
  c.clip()
  const pos = (a: number, b: number): Pt => [x + r * Math.cos(a), y + e * Math.sin(a) + b]
  function arc(offset: number, color: string, width: number) {
    c.beginPath()
    c.ellipse(x, y + offset, r, e, 0, 0, Math.PI)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  if (h > 4) {
    arc(h - 1, neb ? '#bd925c' : '#465068', 1.8)
    const bays = Math.floor(r * 0.24) + 3
    for (let i = 0; i < bays; i++) {
      const a = (i * Math.PI) / bays
      line(c, [pos(a, 1), pos(a, h - 1)], '#05182198', 0.84)
      if (h > 14) line(c, [pos(a + 0.008, 1), pos(a + 0.008, h - 2)], '#f4f3d358', 1)
    }
    if (lit) {
      const levels = Math.ceil(h / 29),
        height = h / levels
      const n = Math.round(r * 0.63)
      for (let j = 0; j < levels; j++) {
        const mid = (j + 0.49) * height
        arc(mid, '#070b1a', height * 0.54)
        for (let i = 0; i < n; i++) {
          const a = (i * Math.PI) / n
          if ((i + j * 3) % 9 === 0) continue
          const tint = i % 7 === 0 ? '#fff9cd' : neb ? (i % 5 === 0 ? '#85f5f4' : '#ffd17d') : i % 4 ? '#ed4535' : '#ffb056'
          line(c, [pos(a, mid - 1), pos(a + 2.06 / r, mid - 1)], tint, height * 0.15)
          if (i % 3) line(c, [pos(a, mid + height * 0.13), pos(a + 1.9 / r, mid + height * 0.13)], tint, 1.2)
        }
        arc(mid, neb ? '#ffb63b36' : '#ff4a2644', height * 0.56)
      }
    }
  }
  c.restore()
  ellipse(c, x, y, r, e, grad(c, x - r * 0.65, y - e, x + r * 0.8, y + e, col[0], col[1], col[2], col[3]))
  arc(0.5, neb ? '#f5de94' : '#b89786', 1.1)
  if (r > 20) {
    for (let i = 0; i < 20; i++) {
      const a = (i * TAU) / 20
      line(c, [pos(a, 0), [x + r * Math.cos(a) * 0.7, y + e * Math.sin(a) * 0.7]], '#182d3a75', 0.78)
    }
    ellipse(c, x, y, r * 0.88, e * 0.88, grad(c, x - r, y, x + r, y, col[1], col[2], col[3], col[2]))
  }
}

function dome(c: Ctx, x: number, y: number, r: number, h: number, coral = false) {
  const g = c.createRadialGradient(x - r * 0.32, y - h * 0.54, 0, x, y - h * 0.25, r * 1.12)
  const colors = coral ? ['#fff8c4', '#ff9571', '#903239', '#321528'] : ['#edffff', '#80e6e2', '#287977', '#0e2b42']
  colors.forEach((v, i) => g.addColorStop(i / 3, v))
  c.beginPath()
  c.ellipse(x, y, r, h, 0, Math.PI, TAU)
  c.ellipse(x, y, r, r * 0.29, 0, 0, Math.PI)
  c.fillStyle = g
  c.fill()
  c.strokeStyle = '#ffdc99'
  c.lineWidth = 1.25
  c.stroke()
  c.save()
  c.clip()
  for (let i = -3; i <= 3; i++) {
    c.beginPath()
    c.moveTo(x, y - h)
    c.quadraticCurveTo(x + i * r * 0.35, y - h * 0.8, x + i * r * 0.27, y + r * 0.35)
    c.strokeStyle = '#183d51ab'
    c.lineWidth = 1.2
    c.stroke()
  }
  for (let j = 1; j < 4; j++) {
    c.beginPath()
    c.ellipse(x, y - h * j * 0.23, r * Math.sqrt(1 - (j * 0.23) ** 2), r * 0.28, 0, 0, Math.PI)
    c.strokeStyle = '#fffbce88'
    c.lineWidth = 0.81
    c.stroke()
  }
  ellipse(c, x - r * 0.42, y - h * 0.53, r * 0.24, r * 0.056, '#ffffffa7', -0.47)
  c.restore()
}

function transit(c: Ctx, x: number, y: number, size: number, rot: number, neb: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(size, size)
  const col = neb ? green : red
  face(
    c,
    [
      [-15, -5],
      [5, -5],
      [15, -1],
      [13, 3],
      [-15, 5],
    ],
    grad(c, 0, -5, 0, 5, col[1], col[2], col[4]),
    '#eae6bb',
    0.56
  )
  face(
    c,
    [
      [-13, -5],
      [6, -5],
      [14, -1],
      [8, -1],
      [-14, -1],
    ],
    neb ? '#ffdc81' : '#bd3336'
  )
  for (let i = -11; i <= 1; i += 4) {
    line(
      c,
      [
        [i, -5],
        [i + 0.6, 3],
      ],
      '#101b28',
      1
    )
    line(
      c,
      [
        [i + 0.7, -5],
        [i + 1.3, 3],
      ],
      col[0],
      0.35
    )
  }
  if (size > 1.4) {
    face(
      c,
      [
        [4, -5],
        [4, -7],
        [8, -7],
        [12, -4],
        [9, -3],
      ],
      col[1],
      '#b2d3da',
      0.34
    )
    line(
      c,
      [
        [7, -6],
        [9, -5],
      ],
      aqua,
      0.73
    )
    if (neb) liner(c, -13, 3, 20, 2)
    for (let j = 0; j < 4; j++)
      line(
        c,
        [
          [6 + j, 0.33],
          [6.5 + j, 0.33],
        ],
        '#ffcb7d',
        0.44
      )
  }
  glow(c, -16, 0, 11, '#5dd7ff', 0.8, 0.38)
  line(
    c,
    [
      [-49, 0],
      [-15, 0],
    ],
    grad(c, -49, 0, -15, 0, '#68dfff00', '#8fedff'),
    2
  )
  c.restore()
}

function rock(c: Ctx, x: number, y: number, r: number, seed: number) {
  const rand = seeded('ore' + seed)
  const circle = (n: number) =>
    Array.from({ length: n }, (_, i): Pt => {
      const a = (TAU * i) / n,
        s = r * (0.81 + rand() * 0.3)
      return [x + Math.cos(a) * s, y + Math.sin(a) * s * 0.84]
    })
  const hull = circle(r > 80 ? 38 : 10)
  face(
    c,
    hull,
    grad(c, x - r * 0.5, y - r * 0.8, x + r * 0.43, y + r * 0.58, '#eec997', '#81645e', '#463744', '#151423', '#0b1018')
  )
  c.save()
  c.clip()
  const n = Math.min(530, Math.round(6 + r * r * 0.04))
  for (let i = 0; i < n; i++) {
    const u = x + (rand() - 0.5) * r * 2,
      v = y + (rand() - 0.5) * r * 2,
      s = rand() ** 2 * r * 0.17
    face(
      c,
      [
        [u - s, v],
        [u, v - s * 0.52],
        [u + s, v - s * 0.33],
        [u + s * 0.42, v + s * 0.69],
      ],
      rand() < 0.43 ? '#cfafa42f' : '#02071664'
    )
    line(
      c,
      [
        [u - s, v],
        [u, v - s * 0.52],
        [u + s, v - s * 0.33],
      ],
      '#ffce9e3c',
      Math.max(0.4, s * 0.092)
    )
  }
  c.restore()
}

function shield(c: Ctx, x: number, y: number, z: number, w: number, h: number, col = iron) {
  // Bevelled armour with a recessed bank of orange cooling fins.
  block(c, x, y, z, w, 41, h, col, 0.59, false)
  const pt = (u: number, v: number) => p(x + w * u, y + 21, z + v * h)
  face(c, [pt(-0.29, 0.8), pt(0.34, 0.8), pt(0.23, 0.23), pt(-0.34, 0.23)], '#0b101a', '#c3b1ad')
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.103
    line(c, [pt(a - 0.036, 0.32), pt(a + 0.041, 0.72)], i === -2 ? '#ffc490' : '#eb5529', w * 0.039)
  }
  glow(c, ...pt(0, 0.48), w * 0.42, '#ff5127', 0.36, 0.38, 0.25)
  line(c, [pt(-0.33, 0.12), pt(0.23, 0.12), pt(0.33, 0.43)], '#d83532', 2.3)
}
function bridge(c: Ctx, x: number, y: number, z: number, h: number) {
  block(c, x, y, z, 60, 52, h, black, 0.57)
  for (const i of [-1, 1]) block(c, x + i * 22, y + 16, z, 10, 23, h * 0.92, red)
  block(c, x, y, z + h - 22, 72, 52, 13, red, 0.41)
  block(c, x, y, z + h - 9, 88, 54, 15, iron, 0.4)
  block(c, x - 3, y, z + h + 6, 49, 36, 13, black, 0.4)
  mast(c, ...p(x - 8, y, z + h + 19), 34, warm)
  mast(c, ...p(x + 5, y, z + h + 18), 17, aqua)
}
function crimson(c: Ctx, seed: number, x: number, y: number, tilt: number) {
  sky(c, [173, 67, 53], -0.33, seed)
  if (seed === 38) horizon(c, 56, 755, 491, [201, 115, 97], '#ed8057', true)
  if (seed === 45) horizon(c, 18, 666, 293, [228, 159, 94], '#ed9757')
  if (seed === 42) horizon(c, 57, 742, 457, [99, 170, 203], '#71bdff', true)
  if (seed === 23) horizon(c, 25, 662, 326, [181, 208, 220], '#80b7db')
  if (seed === 17) horizon(c, 5, 591, 242, [179, 137, 82], '#dfa469')
  glow(c, x, y, 330, '#b24032', 0.24)
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
}

function citadel(c: Ctx) {
  crimson(c, 38, 673, 297, -0.13)
  block(c, 0, 0, -127, 100, 100, 50, black, 0.62)
  block(c, 0, 0, -90, 251, 141, 45, red, 0.6)
  block(c, 0, 0, -66, 398, 205, 66, iron, 0.62)
  for (const x of [-135, -45, 45, 135]) {
    block(c, x, 77, -77, 79, 56, 91, black, 0.4)
    shield(c, x, 104, -54, 86, 68, x === 45 || x === -45 ? iron : red)
  }
  block(c, 0, -12, 0, 327, 130, 34, black, 0.68)
  for (const x of [-116, 116]) {
    bridge(c, x, -28, 34, 52)
    block(c, x, 27, 25, 93, 56, 21, iron, 0.58)
  }
  block(c, 0, 0, 31, 146, 119, 49, red, 0.71)
  block(c, 0, 0, 80, 112, 90, 39, iron, 0.51)
  bridge(c, 0, -9, 119, 92)
  for (const side of [-1, 1]) {
    block(c, side * 54, 43, 34, 23, 28, 62, black)
    mast(c, ...p(side * 54, 43, 96), 27, warm)
  }
  block(c, 0, 62, -4, 55, 29, 108, black, 0.34, false)
  face(c, [p(-20, 77, 96), p(20, 77, 96), p(0, 77, 37)], '#b21824', '#ef9d7c', 1.1)
  line(c, [p(-10, 77, 86), p(0, 77, 67), p(10, 77, 86)], '#ffd8be', 3)
  for (const x of [-210, 210]) {
    shield(c, x, 29, -38, 74, 51)
    flare(c, ...p(x, 44, 14), 5, warm)
  }
  c.restore()
  transit(c, 379, 219, 0.73, 0.14, false)
  transit(c, 444, 241, 0.45, 0.14, false)
}
function arena(c: Ctx) {
  crimson(c, 55, 664, 257, 0.14)
  drum(c, 0, 84, 103, 36, black, true)
  drum(c, 0, 47, 160, 29, red, true)
  drum(c, 0, 5, 201, 44, iron, true)
  drum(c, 0, -6, 209, 15, red)
  const ring = (r: number, y: number, color: string, w: number) => {
    c.beginPath()
    c.ellipse(0, y, r, 0.36 * r, 0, 0, TAU)
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  ellipse(c, 0, -6, 183, 65, '#080911')
  for (let i = 0; i < 9; i++) {
    const r = 177 - i * 9
    ring(r, -6, i % 3 ? '#453141' : '#91433e', 2.3)
    c.setLineDash([1, 2, 4, 2, 1, 4])
    ring(r, -7, i % 2 ? '#f8996f' : '#db6758', 1.3)
    c.setLineDash([])
  }
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    line(
      c,
      [
        [Math.cos(a) * 94, -6 + Math.sin(a) * 34],
        [Math.cos(a) * 182, -6 + Math.sin(a) * 66],
      ],
      '#10101b',
      5
    )
  }
  ring(94, -6, '#fb4843', 4)
  ring(89, -6, '#ffc381', 1)
  glow(c, 0, -6, 154, '#ff3e21', 0.83, 0.37)
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12,
      x = Math.cos(a) * 200,
      y = Math.sin(a) * 73
    if (i % 3 === 0 || y < 0) {
      drum(c, x, y - 34, 13, y > 0 ? 94 : 41, black, true)
      mast(c, x, y - 34, 23, warm)
      flare(c, x, y - 31, 12, '#ffc5b1')
    }
  }
  const veil = c.createRadialGradient(0, 0, 32, 0, 0, 155)
  veil.addColorStop(0, '#f70e230b')
  veil.addColorStop(0.88, '#f30b2838')
  veil.addColorStop(1, '#ff746786')
  c.beginPath()
  c.arc(0, -6, 154, Math.PI, TAU)
  c.ellipse(0, -6, 154, 55, 0, 0, Math.PI)
  c.fillStyle = veil
  c.fill()
  c.strokeStyle = '#ff7c6478'
  c.lineWidth = 1.2
  c.stroke()
  for (let i = -2; i <= 2; i++) {
    c.beginPath()
    c.moveTo(0, -160)
    c.bezierCurveTo(i * 53, -160, i * 65, -61, i * 61, 49 - i * i * 6)
    c.strokeStyle = '#ff94734a'
    c.stroke()
  }
  for (const x of [-143, 143]) {
    shield(c, x, 103, -28, 70, 72, red)
    flare(c, ...p(x, 103, 44), 9, warm)
  }
  c.restore()
}
function forge(c: Ctx) {
  crimson(c, 45, 682, 301, 0.09)
  block(c, 0, 0, -128, 198, 89, 92, black, 0.61)
  block(c, 0, 0, -64, 406, 143, 64, iron, 0.41)
  for (const x of [-174, 174]) bridge(c, x, -15, 0, 59)
  for (let i = -2; i <= 2; i++) {
    const h = i % 2 ? 120 : 166,
      x = i * 58
    const [u, v] = p(x, -16, h)
    drum(c, u, v, 22, h * 0.89, black)
    for (let j = 0; j < 4; j++) casing(c, u, v + j * 17, 24, 6, j % 3 ? iron : red)
    drum(c, u, v - 7, 26, 12, red)
    ellipse(c, u, v - 8, 21, 7.7, '#fc8122')
    ellipse(c, u, v - 9, 16, 5, '#fffbc5')
    glow(c, u, v - 14, 69, '#ff5524', 0.92)
    glow(c, u, v - 22, 77, '#fa7233', 0.72, 0.18, Math.PI * 0.5)
    for (let j = 0; j < 5; j++) {
      line(c, [p(x - 15 + j * 7, 25, 2), p(x - 15 + j * 7, 66, 2)], '#ff9c4b', 3)
    }
    glow(c, ...p(x, 42, 2), 46, warm, 0.93)
    shield(c, x, 76, -76, 55, 68, i % 2 ? red : black)
  }
  c.restore()
  transit(c, 377, 172, 0.92, 0.31, false)
}
function mine(c: Ctx) {
  crimson(c, 12, 696, 260, -0.23)
  const r = seeded('conveyor')
  for (let i = 0; i < 56; i++) rock(c, r() * 720 - 398, r() * 456 - 228, 2 + r() ** 3 * 24, i)
  rock(c, 34, -10, 181, 17)
  block(c, -51, 32, 10, 280, 101, 39, black)
  for (const x of [-149, -42, 65]) {
    block(c, x, 99, -61, 32, 81, 112, red)
    shield(c, x, 137, -32, 95, 69)
  }
  bridge(c, -31, 21, 49, 101)
  for (const [x, dir] of [
    [-143, -1],
    [58, 1],
  ]) {
    block(c, x, 38, 49, 16, 23, 61, iron)
    block(c, x + dir * 48, 38, 110, 139, 22, 9, red)
    line(c, [p(x, 38, 153), p(x + dir * 106, 38, 119)], '#f4bc86', 1)
    mast(c, ...p(x, 38, 119), 31, warm)
    line(c, [p(x + dir * 101, 38, 110), p(x + dir * 101, 38, 53)], '#c4cccd', 1)
    block(c, x + dir * 101, 38, 39, 19, 19, 14, iron)
  }
  for (let i = 0; i < 3; i++) transit(c, -281 + i * 52, 145 + i * 14, 0.78 - i * 0.12, 3.43, false)
  c.restore()
}
function hearth(c: Ctx) {
  crimson(c, 42, 662, 291, 0.045)
  drum(c, 0, 93, 50, 40, black, true)
  drum(c, 0, 47, 96, 45, iron, true)
  drum(c, 0, 4, 165, 44, red, true)
  for (const x of [-97, 0, 97]) {
    const y = x === 0 ? -27 : -9
    for (let j = 0; j < (x === 0 ? 6 : 4); j++) drum(c, x, y - j * 25, 40, 25, j % 3 ? iron : red, true)
    dome(c, x, y - (x === 0 ? 126 : 76), 37, 32, true)
  }
  for (const x of [-145, -56, 56, 145]) {
    const y = Math.abs(x) > 90 ? 23 : 51
    drum(c, x, y - 37, 28, 93, black, true)
    drum(c, x, y - 43, 31, 17, iron, true)
    dome(c, x, y - 44, 26, 25)
    glow(c, x, y - 59, 36, aqua, 0.24)
  }
  shield(c, 90, 146, -30, 74, 66, red)
  c.restore()
  transit(c, 373, 329, 0.74, -0.24, false)
}
function arsenal(c: Ctx) {
  crimson(c, 23, 683, 283, -0.16)
  for (let i = 0; i < 5; i++) block(c, 0, 0, -130 + i * 22, 171 + i * 35, 130 + i * 10, 22, i % 2 ? iron : black, 0.58)
  block(c, 0, 0, -20, 415, 126, 31, iron)
  for (const x of [-142, 142]) for (let j = 0; j < 5; j++) block(c, x, 0, 11 + j * 8, 79, 79, 7, j === 4 ? red : black)
  for (const x of [-68, 68]) block(c, x, -48, 11, 31, 42, 149, red)
  block(c, 0, 0, 10, 168, 82, 14, black)
  for (let i = 0; i < 6; i++) block(c, 0, 0, 24 + i * 4, 85, 73, 4, red)
  line(c, [p(-37, 39, 44), p(37, 39, 44)], '#ffeb81', 6)
  glow(c, ...p(0, 39, 44), 115, warm, 0.95, 0.51)
  block(c, 0, 0, 79, 97, 86, 22, black)
  block(c, 0, 0, 101, 66, 54, 49, iron)
  block(c, 0, 0, 150, 258, 133, 40, black, 0.5)
  for (const x of [-83, 0, 83]) shield(c, x, 54, 146, 76, 41, x === 0 ? red : iron)
  mast(c, ...p(-73, 6, 190), 39, warm)
  c.restore()
}
function trials(c: Ctx) {
  crimson(c, 9, 657, 272, -0.59)
  for (const y of [-118, 118]) {
    block(c, 0, y, -41, 391, 62, 52, iron)
    for (const x of [-136, -56, 24, 104, 184]) {
      block(c, x, y, 10, 53, 82, 31, red, 0.48)
      if (y > 0) shield(c, x, y + 30, -46, 64, 55, black)
      flare(c, ...p(x, y - 28, 41), 5, warm)
    }
    if (y < 0) bridge(c, -79, y, 41, 65)
    if (y < 0) {
      block(c, -154, 0, -34, 68, 207, 66, black)
      for (const k of [-1, 1]) {
        c.save()
        c.translate(...p(42, k * 31, 18))
        c.rotate(0.266)
        face(
          c,
          [
            [-126, -14],
            [-65, -24],
            [110, 0],
            [43, 19],
            [-91, 13],
          ],
          '#2a1b2f',
          '#be7e6d'
        )
        face(
          c,
          [
            [-97, -12],
            [-65, -24],
            [110, 0],
            [21, 4],
          ],
          grad(c, -47, -18, 12, 8, '#f7957a', '#b12838', '#470f20')
        )
        face(
          c,
          [
            [-85, -8],
            [27, -2],
            [-8, 9],
            [-117, 12],
          ],
          '#851725',
          '#dda998'
        )
        line(
          c,
          [
            [-86, -6],
            [-31, -8],
            [35, -3],
          ],
          '#ffd0a7',
          1
        )
        for (const x of [-87, -64, -41]) {
          line(
            c,
            [
              [x, -16],
              [x + 15, -2],
              [x + 7, 8],
            ],
            '#21132f',
            2.1
          )
          line(
            c,
            [
              [x + 2, -15],
              [x + 17, -2],
              [x + 9, 8],
            ],
            '#ffbeb76f',
            1
          )
        }
        face(
          c,
          [
            [-20, -12],
            [5, -14],
            [31, -6],
            [-24, -6],
          ],
          '#111c2b',
          '#d68670'
        )
        line(
          c,
          [
            [2, -12],
            [20, -8],
          ],
          aqua,
          1
        )
        for (const s of [-1, 1]) flare(c, -104, s * 8, 10, aqua)
        c.restore()
      }
    }
  }
  c.restore()
}
function rampart(c: Ctx) {
  crimson(c, 17, 668, 283, 0.095)
  block(c, 0, 0, -106, 352, 117, 43, black)
  for (const x of [-121, 121]) {
    block(c, x, 0, -147, 98, 127, 290, iron, 0.52)
    block(c, x, 0, -117, 121, 136, 203, black, 0.55)
    for (let i = -2; i <= 2; i++) {
      shield(c, x, 62, i * 48 - 38, 114, 43, i % 2 ? iron : red)
      block(c, x + Math.sign(x) * 64, 0, i * 48 - 32, 29, 97, 36, black, 0.26)
    }
    mast(c, ...p(x, 0, 143), 40, warm)
    for (const z of [-55, 103]) flare(c, ...p(x * 0.59, 25, z), 7, warm)
  }
  transit(c, -8, -16, 1.82, -0.58, true)
  c.restore()
}

function nebula(c: Ctx, seed: number, x: number, y: number, tilt: number) {
  sky(c, [39, 116, 133], -0.44, seed)
  if (seed === 78 || seed === 3) horizon(c, 74, 732, 441, [58, 137, 204], '#6fbde7', true)
  if (seed === 14) horizon(c, 35, 673, 368, [56, 191, 205], '#58edef')
  if (seed === 109 || seed === 25) horizon(c, 8, 603, 263, [206, 131, 101], '#db9a74')
  glow(c, x + 58, y - 71, 270, '#278986', 0.36)
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
}
// Gold-beaded rims and sea-green enamel echo the Federation's long-haul traders.
function turret(c: Ctx, x: number, y: number, r: number, h: number, roof = false) {
  const n = Math.ceil(h / 28)
  for (let i = 1; i <= n; i++) {
    const yy = y - (h * i) / n
    drum(c, x, yy, r * (1 - i * 0.047), h / n + 2, i % 4 === 1 ? ivory : green, true)
    drum(c, x, yy - 3, r * (1.04 - i * 0.047), 4, gold)
  }
  if (roof) {
    dome(c, x, y - h - 3, r * 0.74, r * 0.77)
    mast(c, x, y - h - r * 0.76, r * 0.89, '#eaffff')
  }
}
function liner(c: Ctx, x: number, y: number, w: number, r: number) {
  // Long cylindrical tanks in screen space with separate cast brass clamping bands.
  const g = grad(c, 0, y - r, 0, y + r, '#feefb4', '#91c5ab', '#448e77', '#154a4b', '#082633', '#071322', '#42696c')
  c.beginPath()
  c.roundRect(x, y - r, w, r * 2, r)
  c.fillStyle = g
  c.fill()
  c.strokeStyle = '#d5b679'
  c.lineWidth = 0.89
  c.stroke()
  for (let k = 0; k < 5; k++) {
    const u = x + r + ((w - r * 2) * k) / 4
    c.beginPath()
    c.ellipse(u, y, r * 0.28, r, 0, Math.PI / 2, Math.PI * 1.5)
    c.lineWidth = r * 0.24
    c.strokeStyle = grad(c, 0, y - r, 0, y + r, '#fff9c9', '#d1aa65', '#4f3121', '#aa8145')
    c.stroke()
  }
  line(
    c,
    [
      [x + r * 0.38, y - r * 0.5],
      [x + w - r * 0.69, y - r * 0.5],
    ],
    '#f9ffef70',
    0.9
  )
}
function exchange(c: Ctx) {
  nebula(c, 78, 673, 281, -0.086)
  drum(c, 0, 114, 38, 47, gold, true)
  drum(c, 0, 77, 103, 40, green, true)
  for (let i = 0; i < 3; i++) {
    const y = 51 - i * 34,
      r = 138 + i * 25
    drum(c, 0, y, r, 30, green, true)
    drum(c, 0, y - 5, r + 7, 6, gold)
    if (i === 2) drum(c, 0, y - 9, r - 18, 7, ivory)
  }
  for (const x of [-107, 107]) {
    turret(c, x, -28, 31, 65, true)
    glow(c, x, -103, 61, '#75fff8', 0.22)
  }
  turret(c, 0, -29, 61, 85, true)
  for (const x of [-63, 63]) turret(c, x, 7, 24, 78, true)
  for (const x of [-146, 146]) {
    turret(c, x, 69, 19, 70)
    dome(c, x, -4, 15, 17, true)
  }
  for (const x of [-80, 0, 80]) {
    const y = x === 0 ? 72 : 62
    glow(c, x, y, 85, '#fba74d', 0.34, 0.62)
    flare(c, x, y, 8, '#ffc471')
  }
  c.restore()
  for (let i = 0; i < 7; i++) {
    const x = 211 + i * 42
    transit(c, x, 296 - 13 * i + i * i * 0.8, 1.14 - i * 0.075 - (i % 2) * 0.32, -0.25 + i * 0.019, i % 3 !== 1)
  }
}
function auction(c: Ctx) {
  nebula(c, 28, 666, 273, -0.19)
  const a = (i: number, r: number): Pt => [Math.cos((i * TAU) / 24) * r, Math.sin((i * TAU) / 24) * r * 0.92 - 31]
  for (const [r, w] of [
    [190, 3],
    [176, 17],
    [163, 3],
  ]) {
    c.beginPath()
    c.ellipse(0, -31, r, r * 0.92, 0, 0, TAU)
    c.strokeStyle = grad(c, -140, -205, 160, 121, '#f9ffcb', '#c88d45', '#704530', '#ffe697', '#9a6d37')
    c.lineWidth = w
    c.stroke()
  }
  for (let i = 0; i < 24; i++) {
    line(c, [a(i - 0.4, 176), a(i + 0.4, 176)], '#164345', 10)
    line(c, [a(i, 190), a(i, i % 3 ? 161 : 147)], '#ffefa9', i % 3 ? 1.2 : 3)
    if (i % 3 === 0) flare(c, ...a(i, 175), 6, aqua)
  }
  for (const x of [-115, 115]) {
    drum(c, x, 14, 15, 60, green, true)
    drum(c, x, 6, 21, 15, gold, true)
  }
  drum(c, 0, 17, 165, 35, green, true)
  drum(c, 0, 9, 167, 9, gold)
  drum(c, 0, -5, 111, 17, ivory, true)
  drum(c, 0, -23, 78, 19, green, true)
  dome(c, 0, -25, 72, 59)
  mast(c, 0, -84, 38, aqua)
  for (const x of [-128, -67, 27, 88]) {
    block(c, x, 110, -38, 22, 133, 27, green)
    block(c, x, 110, -11, 14, 129, 3, gold)
    flare(c, ...p(x, 165, -8), 6, aqua)
  }
  for (const x of [-97, 58]) {
    const [u, v] = p(x, 124, -13)
    c.save()
    c.translate(u, v)
    c.rotate(-0.673)
    liner(c, -73, -9, 112, 7)
    liner(c, -68, 7, 109, 8)
    c.restore()
  }
  c.restore()
  transit(c, 409, 407, 1.07, -0.69, true)
}
function customs(c: Ctx) {
  nebula(c, 109, 676, 273, 0.075)
  block(c, 0, 0, -122, 373, 81, 32, green)
  block(c, 0, -8, -92, 340, 46, 9, gold)
  const bay = [p(-110, 0, 112), p(110, 0, 112), p(110, 0, -83), p(-110, 0, -83)]
  face(c, bay, grad(c, 0, -109, 0, 81, '#01d9ff9a', '#0ca6ff30', '#06ffe755'))
  for (let i = -105; i <= 105; i += 15) line(c, [p(i, 0, 112), p(i, 0, -83)], '#56fff958', 1)
  for (let j = -81; j < 112; j += 14) line(c, [p(-110, 0, j), p(110, 0, j)], '#56fff958', 1)
  transit(c, 0, 3, 3, -0.666, true)
  line(c, [p(-110, 0, 0), p(110, 0, 0)], '#9ceaff', 2)
  glow(c, 0, 0, 151, '#00eeff', 0.67, 0.08, 0.268)
  for (const x of [-145, 145]) {
    const [u, v] = p(x, 0, -121)
    turret(c, u, v, 38, 248, true)
    for (const z of [-46, 70]) {
      block(c, x, 0, z, 97, 85, 37, green, 0.64)
      block(c, x, 0, z + 37, 99, 86, 8, gold, 0.64)
      flare(c, ...p(x, 43, z + 18), 9, z < 0 ? '#ff4827' : '#81ffad')
    }
    flare(c, ...p(x * 0.76, 0, 0), 11, aqua)
  }
  block(c, 0, 0, 116, 258, 45, 20, green)
  block(c, 0, 0, 136, 260, 47, 5, ivory)
  block(c, 0, 0, 141, 96, 32, 24, gold)
  c.restore()
}
function resort(c: Ctx) {
  nebula(c, 14, 678, 291, -0.092)
  drum(c, 0, 61, 70, 56, gold, true)
  drum(c, 0, 28, 130, 36, green, true)
  drum(c, 0, 17, 153, 15, ivory, true)
  drum(c, 0, -3, 122, 19, green, true)
  dome(c, 0, -6, 114, 81)
  for (const x of [-126, 126]) {
    turret(c, x, 50, 32, 173, true)
    glow(c, x, -140, 67, aqua, 0.4)
  }
  turret(c, 0, 86, 41, 144)
  dome(c, 0, -63, 34, 45, true)
  for (const x of [-72, 72]) {
    turret(c, x, 76, 29, 55)
    dome(c, x, 19, 26, 31, true)
  }
  for (const x of [-179, 179]) {
    drum(c, x, 15, 32, 15, gold, true)
    drum(c, x, 12, 27, 4, green)
    flare(c, x, 15, 8, '#ba87ff')
  }
  const pearl = grad(c, -159, 0, 166, 0, '#ffdc8a', '#8f9dba', '#de6eff', '#ffe5c6')
  for (const q of [27, 67]) {
    c.beginPath()
    c.moveTo(-127, -116)
    c.quadraticCurveTo(0, q, 127, -116)
    c.lineWidth = 2
    c.strokeStyle = pearl
    c.stroke()
  }
  glow(c, 0, -79, 119, '#e86aff', 0.34, 0.62)
  c.restore()
  transit(c, 450, 246, 0.92, -0.08, true)
}
function freight(c: Ctx) {
  nebula(c, 25, 665, 269, -0.49)
  block(c, 0, 0, -81, 482, 92, 45, green)
  for (const x of [-132, 0, 132]) {
    block(c, x, 0, -63, 88, 371, 63, green, 0.21)
    block(c, x, 0, -6, 95, 378, 6, ivory)
    for (let i = -4; i <= 4; i++) {
      const y = i * 39
      for (const sign of [-1, 1]) {
        const h = 14 * (1 + Math.abs((x / 132 + i + sign) % 3))
        for (let z = 0; z < h; z += 14) {
          const col = [green, ivory, black, red, gold][Math.abs((x / 132 + i + sign + z) % 5)]
          block(c, x + sign * 20, y, z, 34, 29, 13, col, 0.09, false)
        }
      }
    }
    for (const y of [-196, 196]) flare(c, ...p(x, y, -3), 5, '#ffcf69')
  }
  for (const y of [-62, 56]) {
    for (const x of [-191, 191]) block(c, x, y, -37, 10, 18, 113, ivory)
    block(c, 0, y, 76, 415, 20, 14, gold)
    block(c, 63, y, 90, 58, 34, 28, green)
    mast(c, ...p(65, y, 118), 24, warm)
  }
  c.restore()
  transit(c, 340, 200, 1.08, 0.21, true)
  transit(c, 416, 212, 0.62, 0.21, true)
}
function factory(c: Ctx) {
  nebula(c, 18, 678, 278, 0.005)
  block(c, 0, 0, -91, 377, 188, 53, green, 0.51)
  for (let i = -2; i <= 2; i++) {
    const x = i * 74
    block(c, x, 0, -49, 66, 223, 75, green)
    block(c, x, 0, 26, 68, 229, 7, gold)
    const [u, v] = p(x, -61, 33)
    turret(c, u, v, 24, i % 2 ? 126 : 81)
    for (let j = 0; j < 6; j++) block(c, x, 3 + j * 18, 33, 56, 12, 9, j % 3 ? green : ivory)
    const [s, t] = p(x, 109, 37)
    line(
      c,
      [
        [s - 15, t - 4],
        [s + 15, t + 4],
      ],
      '#ffb456',
      4
    )
    glow(c, s, t, 51, warm, 0.81, 0.6)
  }
  for (const z of [-34, -10]) {
    const [u, v] = p(-174, 138, z)
    c.save()
    c.translate(u, v)
    c.rotate(0.266)
    liner(c, 0, 0, 306, 10)
    c.restore()
  }
  c.restore()
}
function extraction(c: Ctx) {
  nebula(c, 11, 664, 256, 0.116)
  const rand = seeded('goldrun')
  for (let i = 0; i < 46; i++) {
    const x = 614 * rand() - 314
    rock(c, x, x * -0.57 + 145 * rand() - 64, 4 + rand() ** 3 * 35, i)
  }
  for (const x of [-136, 136]) {
    block(c, x, 0, -54, 118, 87, 62, green)
    const [u, v] = p(x, 0, 0)
    turret(c, u, v, 43, 103)
    dome(c, u, v - 4 - 103, 37, 34)
  }
  block(c, 0, 0, -33, 442, 60, 38, gold)
  block(c, 0, 0, 5, 430, 54, 14, green)
  for (const x of [-48, 0, 48]) {
    drum(c, x, 10, 24, 141, green)
    for (const v of [26, 71, 113, 137]) casing(c, x, v, 27, 8, gold)
    drum(c, x, 144, 17, 21, green, true)
  }
  drum(c, 0, -4, 99, 30, ivory, true)
  drum(c, 0, -12, 103, 10, gold)
  for (const x of [-48, 0, 48]) {
    const y = x === 0 ? -127 : -81
    drum(c, x, y, 24, -y - 5, green, true)
    for (const v of [y, y + 17, -23]) casing(c, x, v, 27, 8, gold)
    dome(c, x, y, 23, 24, x !== 0)
  }
  for (const x of [-55, 55]) mast(c, x, -23, 62, '#ffcb85')
  c.restore()
  rock(c, 364, 465, 62, 49)
  transit(c, 446, 402, 0.96, -0.39, true)
}
function cache(c: Ctx) {
  nebula(c, 7, 683, 268, -0.185)
  block(c, 0, 0, -58, 376, 138, 60, green, 0.61)
  block(c, 0, 0, 2, 382, 144, 10, gold, 0.57)
  for (const x of [-119, 0, 119]) {
    const [u, v] = p(x, 0, 12)
    drum(c, u, v - 102, 51, 101, green)
    for (const j of [0, 56, 91]) casing(c, u, v - 102 + j, 52, 7, gold)
    dome(c, u, v - 104, 48, 39)
  }
  for (const x of [-132, 132]) {
    block(c, x, 94, -88, 49, 167, 114, green)
    block(c, x, 94, 26, 49, 167, 11, ivory)
    mast(c, ...p(x, 135, 37), 45, warm)
  }
  block(c, 0, 103, -89, 251, 123, 12, green)
  glow(c, ...p(0, 91, -33), 76, '#7182ff', 0.41)
  transit(c, ...p(0, 120, -39), 2.04, 2.47, false)
  block(c, 0, 90, 2, 242, 50, 17, green)
  for (const x of [-119, 0, 119]) {
    const [u, v] = p(x, 0, 12)
    line(
      c,
      [
        [u, v - 74],
        [u - 24, v - 54],
        [u - 24, v - 5],
      ],
      '#5c3e31',
      9
    )
    line(
      c,
      [
        [u, v - 76],
        [u - 26, v - 56],
        [u - 26, v - 5],
      ],
      '#e5bd79',
      4
    )
  }
  c.restore()
}
function wreck(c: Ctx) {
  nebula(c, 3, 642, 265, -0.34)
  const rand = seeded('founders')
  for (let i = 0; i < 138; i++) {
    const x = rand() * 441 - 230,
      y = (rand() - 0.5) * 327
    if (Math.abs(y) > 32 && Math.abs(x) > 114) continue
    const w = rand() ** 2 * 11
    line(
      c,
      [
        [x, y],
        [x + w, y + w * (rand() - 0.5) * 1.9],
      ],
      i % 2 ? '#b59763' : '#4c7474',
      0.6 + rand() ** 3 * 4
    )
  }
  for (const side of [-1, 1]) {
    c.save()
    if (side === 1) {
      c.translate(16, -21)
      c.rotate(0.123)
    }
    c.save()
    c.beginPath()
    c.moveTo(side * 257, -153)
    c.lineTo(0, -148)
    for (let i = -11; i <= 11; i++) c.lineTo((i % 2 ? 25 : -3) * side + rand() * 19, i * 10)
    c.lineTo(side * 270, 151)
    c.closePath()
    c.clip()
    liner(c, -191, -40, 357, 27)
    c.save()
    c.rotate(-0.266)
    block(c, 0, 0, -39, 474, 101, 76, green, 0.8, false)
    block(c, 0, 0, 37, 473, 107, 7, ivory, 0.8, false)
    for (let i = -2; i <= 2; i++) {
      block(c, i * 67, 0, 44, 63, 78, 29, i % 2 === 0 ? green : black, 0.29, false)
      block(c, i * 67 + 27, 0, 73, 9, 81, 4, gold, 0.2, false)
    }
    block(c, -205, 0, 42, 45, 64, 66, green, 0.42, false)
    block(c, -205, 0, 108, 48, 64, 9, ivory, 0.42, false)
    c.restore()
    liner(c, -188, 27, 345, 23)
    liner(c, -124, 58, 234, 11)
    for (let i = 0; i < 850; i++) {
      const x = (12 + rand() ** 1.55 * 169) * side,
        y = rand() * 129 - 68
      line(
        c,
        [
          [x, y],
          [x + rand() * 9, y + rand() * 2],
        ],
        i % 4 ? '#24142355' : '#f0d9a859',
        rand() ** 2 * 4 + 0.4
      )
    }
    const dark = c.createLinearGradient(0, 0, side * 177, 0)
    dark.addColorStop(0, '#100a16ef')
    dark.addColorStop(1, '#18203522')
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = dark
    c.fillRect(-213, -84, 425, 153)
    c.restore()
    for (let j = -5; j <= 5; j++) {
      const x = side * (22 + rand() * 19),
        y = j * 10
      line(
        c,
        [
          [x, y],
          [x * 0.59, y - 3],
          [x * 0.35, y + rand() * 9],
        ],
        j % 3 ? '#925e47' : '#dfcba5',
        rand() * 3
      )
    }
    c.restore()
  }
  for (let i = 0; i < 14; i++) {
    const a = (i * TAU) / 14
    const x = Math.cos(a) * 268,
      y = Math.sin(a) * 138
    ellipse(c, x, y, 2, 4, '#c4b383')
    flare(c, x, y, 7, '#77d8ff')
  }
  c.restore()
}

export const markets: Record<string, (c: Ctx) => void> = {
  war_citadel: citadel,
  blood_arena: arena,
  blood_forge_smelting_works: forge,
  iron_reach_mining_colony: mine,
  ironhearth_station: hearth,
  the_anvil_arsenal: arsenal,
  the_crucible_garrison: trials,
  the_rampart_checkpoint: rampart,
  grand_exchange: exchange,
  market_prime_exchange: auction,
  the_levy_customs_station: customs,
  traders_rest_resort_station: resort,
  cargo_lanes_freight_depot: freight,
  factory_belt_manufacturing_hub: factory,
  gold_run_extraction_hub: extraction,
  treasure_cache_trading_post: cache,
  founders_wreck: wreck,
}
