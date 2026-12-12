import { type Ctx, type Pt, clamp, TAU, seeded, fb, noise, surface, sky, face, line, glow, grad, ellipse, flare } from './paint'
import { solarian } from './central'
import { quartz, type Branch, type Bud } from './core'

// A shallow view of the parent world. Only shade the visible arc at half resolution.
function horizon(c: Ctx, x: number, y: number, r: number, kind: 'arid' | 'ice' | 'terran', seed: number) {
  const w = Math.min(960, Math.ceil(x + r + 30)),
    top = Math.floor(y - r - 30),
    h = 540 - top
  const tile = surface(Math.ceil(w / 2), Math.ceil(h / 2))
  const im = tile.createImageData(tile.canvas.width, tile.canvas.height),
    d = im.data
  const sea = kind === 'terran',
    dry = kind === 'arid'
  const rim = dry ? [250, 142, 82] : sea ? [87, 164, 255] : [104, 227, 251]
  for (let j = 0, k = 0; j < im.height; j++)
    for (let i = 0; i < im.width; i++, k += 4) {
      const u = (i * 2 - x) / r,
        v = (j * 2 + top - y) / r,
        q = 1 - u * u - v * v
      const edge = Math.exp(-Math.abs(q) * 28)
      if (q < 0) {
        d[k] = rim[0]
        d[k + 1] = rim[1]
        d[k + 2] = rim[2]
        d[k + 3] = 215 * edge
        continue
      }
      const z = Math.sqrt(q),
        sun = clamp(-v * 0.89 - u * 0.39 - z * 0.47)
      const a = fb(u * 8 + seed, v * 6 + z * 4),
        b = fb(v * 29 + z * 11, u * 23 + a * 2)
      const tone = a * 96 + b * 67 + noise(u * 180, v * 88) * 24
      const col = dry
        ? [147 + tone, 78 + tone * 0.8, 44 + tone * 0.65]
        : sea
          ? a > 0.103
            ? [46 + tone * 0.56, 88 + tone * 0.7, 52 + tone * 0.3]
            : [8, 46 + tone * 0.75, 117 + tone]
          : [141 + tone, 189 + tone, 215 + tone * 0.66]
      const cloud = sea ? clamp(3 * (b + noise(z * 51, u * 9) * 0.17 - 0.04)) : 0
      for (let l = 0; l < 3; l++)
        d[k + l] = ((col[l] * (1 - cloud) + 248 * cloud) * 0.94 + rim[l] * ((1 - z) ** 4 * 0.65 + edge * 0.75)) * sun + 4 + l * 5
      d[k + 3] = 255
    }
  tile.putImageData(im, 0, 0)
  c.drawImage(tile.canvas, 0, top, w, h)
}

function dish(c: Ctx, x: number, y: number, r: number, a: number) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.scale(r / 40, r / 40)
  const points: Pt[] = []
  for (let i = -40; i <= 40; i += 2) points.push([i, 20 - (i * i) / 80])
  face(c, points, grad(c, -40, 0, 40, 0, '#ffe3ad', '#7d91aa', '#1d2e42', '#0c1623'), '#adc5d7')
  ellipse(c, 0, 0, 40, 12, '#f1c785')
  ellipse(c, 0, 0, 39, 10.6, grad(c, -33, -10, 22, 10, '#1a2840', '#485870', '#e6ebf2'))
  for (let i = 0; i < 16; i++)
    line(
      c,
      [
        [0, 3],
        [38 * Math.cos((i * TAU) / 16), 10 * Math.sin((i * TAU) / 16)],
      ],
      '#e4ecff6b',
      0.75
    )
  line(
    c,
    [
      [-28, 4],
      [0, -33],
      [28, 4],
    ],
    '#aec1cc',
    1.2
  )
  line(
    c,
    [
      [0, -35],
      [0, 5],
    ],
    '#eccc8f',
    2.6
  )
  ellipse(c, 0, -32, 3, 6, '#d4def6')
  flare(c, 0, -37, 4, '#6dccff')
  c.restore()
}

function sirius(c: Ctx) {
  sky(c, [57, 108, 178], -0.6, 11)
  horizon(c, 6, 704, 367, 'terran', 9)
  glow(c, 900, 15, 380, '#badeff', 0.55)
  flare(c, 858, 66, 34, '#a3d9ff')
  const { block, mast, hull, slate, gold, dark, white, project } = solarian(c, 'atlas')
  c.save()
  c.translate(36, 36)
  block(0, 0, -40, 464, 53, 47, slate, 11, true)
  block(0, 0, 7, 456, 37, 7, gold, 6)
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = side * (214 - 56 * i)
      block(x, 0, -66, 45, 64, 90, hull, 8, true)
      block(x, 0, 24, 36, 44, 12, dark, 6)
      block(x, 0, 36, 12, 12, 30, slate, 3)
      dish(c, ...project(x, 0, 68), i ? 23 : 31, -0.61)
    }
  block(0, 0, -97, 122, 104, 122, hull, 21, true)
  block(0, 0, -53, 133, 112, 11, gold, 25)
  block(0, 0, -43, 135, 115, 18, dark, 22, true)
  block(0, 0, 21, 156, 135, 17, white, 30)
  for (const s of [-1, 1]) {
    block(s * 60, 35, 37, 28, 47, 75, hull, 7, true)
    mast(s * 61, 34, 112, 58)
  }
  // Telescope barrel, service collars, baffles and coated objective.
  c.translate(646, 197)
  c.rotate(-0.99)
  const tube = (x: number, length: number, r: number, gold = false) => {
    const fill = gold
      ? ['#855b27', '#ebbc69', '#fff0ab', '#a87128', '#4d3320']
      : ['#141f31', '#536783', '#d0d7df', '#788da8', '#1c2f46', '#0a1829']
    ellipse(c, x + length, 0, r * 0.59, r, '#334965')
    c.fillStyle = grad(c, 0, -r, 0, r, ...fill)
    c.fillRect(x, -r, length, r * 2)
    ellipse(c, x, 0, r * 0.59, r, gold ? '#9b692c' : '#14283d')
    c.beginPath()
    c.ellipse(x, 0, r * 0.59, r, 0, 0, TAU)
    c.strokeStyle = gold ? '#fbdd98' : '#75889f'
    c.lineWidth = 1.3
    c.stroke()
  }
  tube(-210, 277, 47)
  for (const i of [41, 23, 5, -13, -31, -49, -67, -85, -103, -121, -139, -157, -175]) {
    tube(i, 5, 49)
    if (i % 3 === 0) tube(i - 5, 5, 50, true)
  }
  for (const y of [-34, -20, 21, 31]) {
    line(
      c,
      [
        [-180, y],
        [47, y],
      ],
      '#182330',
      6
    )
    line(
      c,
      [
        [-180, y - 1],
        [47, y - 1],
      ],
      '#c7d2d6',
      2.5
    )
  }
  tube(-201, 51, 60)
  tube(-208, 8, 62, true)
  tube(-221, 14, 64)
  ellipse(c, -221, 0, 34, 57, '#0f1727')
  for (let i = 0; i < 3; i++) {
    c.beginPath()
    c.ellipse(-221, 0, 33 - i * 2, 54 - i * 3, 0, 0, TAU)
    c.strokeStyle = '#527298'
    c.lineWidth = 1
    c.stroke()
  }
  const g = c.createRadialGradient(-232, 14, 2, -218, -7, 52)
  ;['#10213f', '#275585', '#51b6d5', '#5f52a4', '#0a1124'].forEach((s, i) => g.addColorStop(i / 4, s))
  ellipse(c, -221, 0, 27, 46, g)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    line(
      c,
      [
        [-221, 0],
        [-221 + Math.cos(a) * 29, Math.sin(a) * 49],
      ],
      '#0c172c',
      2
    )
  }
  ellipse(c, -221, 0, 6, 11, '#142233')
  flare(c, -238, -18, 10, '#8edbff')
  c.restore()
}

function centauri(c: Ctx) {
  sky(c, [148, 110, 92], 0.22, 2)
  horizon(c, 3, 770, 459, 'terran', 8)
  flare(c, 372, 112, 22, '#ffc883')
  flare(c, 408, 97, 10, '#ffe7b2')
  c.save()
  c.translate(687, 278)
  c.rotate(-0.27)
  const at = (a: number, r: number, y = 0): Pt => [Math.cos(a) * r, Math.sin(a) * r * 0.49 + y]
  const { block, mast, hull, white, dark, gold } = solarian(c, 'pioneer')
  const rand = seeded('first')
  // Habitation drums on the far and near sides of the historic wheel.
  function arc(front: boolean) {
    for (let j = 0; j < 24; j++) {
      const a = ((j + (front ? 0 : 24)) * TAU) / 48,
        b = a + TAU / 48 - 0.006,
        u = at(a, 216),
        v = at(b, 216)
      const side = front ? 216 : 170
      face(
        c,
        [at(a, side), at(b, side), at(b, side, 43), at(a, side, 43)],
        grad(c, u[0], u[1], u[0], u[1] + 46, '#57738d', '#1a3450', '#0a192f', '#405570'),
        '#101c34'
      )
      for (const t of [5, 34, 40]) line(c, [at(a, side, t), at(b, side, t)], t === 34 ? '#e3b772' : '#92a8b5', 1.3)
      for (let i = 0; i < 6; i++)
        for (const t of [12, 16, 25]) {
          const p = a + ((b - a) * (i + 0.15)) / 6
          if (rand() > 0.16) line(c, [at(p, side, t), at(p + 0.011, side, t)], rand() > 0.55 ? '#a4e5f7' : '#ffe4a8', 1.4)
        }
      face(
        c,
        [u, v, at(b, 170), at(a, 170)],
        grad(c, ...at(a, 170), ...v, '#344563', j % 4 ? '#93a7bc' : '#d6ba83', '#dae0e6'),
        '#263750'
      )
      for (const r of [176, 181, 207, 212]) line(c, [at(a, r), at(b, r)], r === 181 ? '#485f74' : '#e6c785', 1.2)
      face(c, [at(a + 0.02, 189), at(b - 0.02, 189), at(b - 0.02, 201), at(a + 0.02, 201)], '#3b5265')
      if (j % 4 === 0) flare(c, ...u, 6, '#7bd9ff')
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8 + 0.12
    for (const offset of [0, 10, 20]) {
      line(c, [at(a, 32, offset), at(a, 193, offset)], offset === 0 ? '#8395a9' : '#25334e', offset === 0 ? 18 : 14)
      line(c, [at(a, 32, offset), at(a, 193, offset)], offset === 0 ? '#ffe09a' : '#4e6273', 2)
    }
  }
  arc(false)
  c.save()
  c.translate(-646, -274)
  for (const [r, z, h, p] of [
    [110, -129, 57, dark],
    [129, -72, 29, hull],
    [139, -43, 8, gold],
    [130, -35, 48, dark],
    [134, 13, 19, white],
    [90, 32, 49, hull],
    [95, 81, 6, gold],
    [66, 87, 15, dark],
    [60, 102, 9, white],
  ] as const) {
    block(0, 0, z, r, r, h, p, r * 0.28, true)
  }
  for (let i = -1; i <= 1; i++) mast(i * 21, 0, 110, i ? 40 : 82)
  c.restore()
  // Paired volatile storage farms on the opposite edges of the ring.
  for (const side of [-1, 1]) {
    for (let j = -1; j <= 1; j++) {
      const x = side * (167 + j * 27),
        y = j * 2
      c.fillStyle = grad(c, x - 13, 0, x + 13, 0, '#697b8d', '#f6ebda', '#8eabbf', '#273957')
      c.fillRect(x - 13, y - 55, 26, 51)
      ellipse(c, x, y - 55, 13, 8, '#c7d4db')
      ellipse(c, x, y - 55, 8, 5, '#708ca0')
      for (const h of [40, 23, 19])
        line(
          c,
          [
            [x - 13, y - h],
            [x + 13, y - h],
          ],
          '#5f482d',
          2
        )
    }
  }
  arc(true)
  c.translate(0, 119)
  for (const [r, col] of [
    [47, '#314458'],
    [43, '#edcc96'],
    [37, '#965c33'],
    [31, '#171924'],
    [23, '#b99156'],
    [21, '#061029'],
  ] as const) {
    const oct = Array.from({ length: 8 }, (_, i): Pt => [
      Math.cos(((i + 0.5) * TAU) / 8) * r,
      Math.sin(((i + 0.5) * TAU) / 8) * r * 0.87,
    ])
    face(c, oct, col, '#725940')
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    ellipse(c, Math.cos(a) * 35, Math.sin(a) * 30, 1.34, 1.4, '#fff0ad')
  }
  glow(c, 0, 0, 36, '#5294ff', 0.6)
  c.restore()
}

function nova(c: Ctx) {
  sky(c, [38, 129, 163], -0.57, 27)
  horizon(c, -65, 602, 367, 'terran', 39)
  glow(c, 653, 256, 283, '#6499ea', 0.31)
  const { block, mast, hull, white, slate, gold, dark, project, rand } = solarian(c, 'commerce')
  c.save()
  c.translate(21, 18)
  // A double foundry with a transfer gantry beneath each tower.
  block(0, 0, -68, 427, 140, 77, dark, 35, true)
  for (let i = 0; i < 11; i++) {
    const x = i * 36 - 180
    block(x, 47, -132, 32, 56, 94, hull, 5, true)
    block(x, 47, -142, 29, 55, 11, slate, 5)
    for (let j = 0; j < 3; j++) line(c, [project(x - 11 + j * 10, 76, -75), project(x - 11 + j * 10, 76, -122)], '#ffa054', 2)
    glow(c, ...project(x, 76, -100), 31, '#ff4a19', 0.65, 1.7)
  }
  block(0, 0, -46, 436, 158, 39, hull, 24, true)
  block(0, 0, -8, 432, 155, 6, gold, 22)
  block(0, 0, -2, 419, 150, 22, dark, 16, true)
  block(0, 0, 20, 426, 152, 9, white, 18)
  for (const x of [-152, -67, 56, 145]) {
    const z = x === -67 ? 227 : x === 56 ? 192 : 103,
      w = Math.abs(x) > 100 ? 54 : 81
    block(x, 0, 29, w, 116, 23, hull, 13, true)
    for (let i = 0; i < 6; i++) {
      const h = (z - 46) / 6,
        y = 52 + i * h
      block(x, 0, y, w - i * 5, 91 - i * 7, h - 4, i % 3 === 2 ? slate : dark, 10, true)
      block(x, 0, y + h - 4, w - i * 5 + 4, 95 - i * 7, 4, i === 2 ? gold : hull, 10)
    }
    for (let i = -1; i <= 1; i++) mast(x + i * 11, 0, z + 6, i ? 21 : 30)
  }
  for (let i = 0; i < 14; i++) {
    const x = i * 29 - 190
    block(x, 70, 28, 24, 32, 13 + rand() * 32, slate, 5, true)
    block(x, 110, -25, 17, 76, 15, hull, 4)
    flare(c, ...project(x, 149, -12), 4, '#39cfff')
  }
  for (const x of [-115, 115]) {
    const [a, b] = project(x, 87, -121)
    glow(c, a, b, 116, '#ff6423', 0.62)
    flare(c, a, b, 17, '#ff8e3d')
  }
  c.restore()
  // Approach and departure lanes from the trade districts.
  for (let i = 0; i < 17; i++) {
    const k = i / 17,
      x = 161 + 412 * k,
      y = 80 + (i % 2) * 40 + 275 * k * k
    c.save()
    c.translate(x, y)
    c.rotate(0.12 + 0.68 * k)
    c.scale(0.23 + 0.43 * k, 0.23 + 0.43 * k)
    face(
      c,
      [
        [-16, -4],
        [7, -5],
        [16, 0],
        [-10, 4],
        [-16, 2],
      ],
      '#7e98ae'
    )
    line(
      c,
      [
        [-14, -3],
        [9, -4],
      ],
      '#eee8c9',
      2
    )
    glow(c, -14, 0, 11, '#3bccff', 0.8, 0.4)
    c.restore()
  }
}

function procyon(c: Ctx) {
  sky(c, [141, 82, 64], 0.28, 15)
  horizon(c, 185, 828, 422, 'arid', 25)
  const { block, mast, hull, slate, white, gold, dark, project, rand } = solarian(c, 'grants')
  const grit = seeded('tailings')
  function rock(x: number, y: number, r: number) {
    const pts = Array.from({ length: 11 }, (_, i): Pt => {
      const l = r * (0.67 + rand() * 0.35),
        a = (TAU * i) / 11
      return [x + l * Math.cos(a), y + l * Math.sin(a)]
    })
    const p: Pt = [x - r * 0.22, y - r * 0.32]
    for (let i = 0; i < 11; i++) {
      const a = pts[i],
        b = pts[(i + 1) % 11]
      face(c, [a, b, p], grad(c, ...a, ...p, i > 5 ? '#bf9784' : '#211e26', rand() > 0.54 ? '#746156' : '#443735'), '#16162766')
      if (r < 24) continue
      // Break up large facets with mineral patches, pits and fine grit.
      const at = (u: number, v: number): Pt => [
        p[0] + (a[0] - p[0]) * u + (b[0] - p[0]) * v,
        p[1] + (a[1] - p[1]) * u + (b[1] - p[1]) * v,
      ]
      for (let k = 0; k < r * 1.5; k++) {
        const u = grit(),
          v = grit() * (1 - u),
          l = Math.min(grit() ** 6 * 0.22 + 0.021, 1 - u - v)
        face(c, [at(u, v), at(u + l, v), at(u, v + l * 0.76)], grit() > 0.31 ? '#100f2670' : '#f9ccb44d')
      }
    }
  }
  for (let i = 0; i < 73; i++) rock(470 + rand() * 490, 48 + rand() * 60 + i * 5, 2 + rand() ** 5 * 18)
  rock(815, 325, 135)
  rock(888, 372, 58)
  c.save()
  c.translate(19, -12)
  const patch = ['#cb8358', '#b66944', '#5d4133', '#ffd29d']
  for (let i = 0; i < 2; i++) {
    const y = i * 57 - 35
    for (let k = 0; k < 14; k++) {
      const x = -265 + k * 28
      const a = project(x, y, -24),
        b = project(x + 28, y, -24),
        d = project(x + 28, y, 19),
        e = project(x, y, 19)
      line(c, [a, b, d, e, a], '#09101c', 8)
      line(c, [a, b, d, e, a], i ? '#6a7d90' : '#3a5064', 4)
      line(c, [a, d], i ? '#e0ac67' : '#667e9b', 2.6)
      if (k % 2 === 0) line(c, [b, e], '#6a5948', 1.7)
    }
  }
  block(-264, 0, -35, 48, 91, 75, hull, 10, true)
  block(-264, 0, 40, 50, 91, 5, gold, 10)
  mast(-264, 0, 45, 52)
  block(-56, 0, -65, 168, 151, 95, hull, 35, true)
  block(-56, 0, -14, 171, 158, 11, gold, 35)
  block(-56, 0, 30, 115, 96, 34, dark, 13, true)
  block(-56, 0, 64, 120, 101, 10, white, 16)
  block(-43, 0, 74, 66, 71, 17, slate, 11, true)
  mast(-36, 0, 91, 68)
  mast(-67, 0, 77, 38)
  for (let i = 0; i < 4; i++) {
    const y = -124 + i * 64
    block(105, y, -51, 97, 54, 96, i === 1 ? patch : slate, 8, true)
    block(105, y, 45, 101, 58, 9, hull, 9)
    block(105, y, 54, 84, 41, 3, dark, 8)
    for (let k = 0; k < 31; k++) rock(...project(72 + rand() * 63, y - 14 + rand() * 28, 55 + rand() * 5), 2 + rand() * 6)
  }
  block(-56, 96, -62, 131, 162, 13, dark, 8)
  block(-56, 68, -49, 101, 16, 82, dark, 3)
  for (let i = 0; i < 8; i++) line(c, [project(-93, 76, -45 + i * 10), project(-17, 76, -45 + i * 10)], '#567299', 2)
  for (const x of [-89, -23]) {
    line(c, [project(x, 78, -48), project(x, 173, -48)], '#de9851', 2.4)
    for (let y = 80; y < 173; y += 12) line(c, [project(x, y, -47), project(x + 5, y + 5, -47)], '#fbe4aa', 2.5)
  }
  block(-56, 126, -48, 32, 45, 7, slate, 6)
  block(-56, 119, -41, 21, 20, 8, gold, 4, true)
  for (const x of [-109, -2]) {
    block(x, 113, -49, 23, 122, 85, x === -2 ? patch : slate, 5, true)
    block(x, 115, 36, 28, 130, 8, hull, 6)
  }
  block(-56, 114, 44, 128, 119, 11, hull, 11)
  for (let i = 0; i < 4; i++) block(-92 + i * 25, 114, 55, 21, 104, 4, i === 1 ? patch : slate, 4)
  glow(c, ...project(-56, 95, -38), 55, '#4a9cff', 0.7)
  block(125, -80, 58, 23, 29, 88, patch, 6)
  block(99, -80, 145, 177, 23, 17, gold, 5)
  line(c, [project(178, -80, 145), project(178, -80, 46)], '#daceb2', 1.6)
  block(178, -80, 31, 14, 19, 16, slate, 4)
  flare(c, ...project(127, -80, 165), 9, '#ff8c53')
  c.restore()
  rock(904, 485, 62)
}

export const home: Record<string, (c: Ctx) => void> = {
  sirius_observatory_station: sirius,
  alpha_centauri_colonial_station: centauri,
  nova_terra_central: nova,
  procyon_colonial_station: procyon,
  node_alpha_processing_station: alpha,
  node_beta_industrial_station: beta,
  node_gamma_relay_station: gamma,
  synchrony_hub: synchrony,
  the_experiment_research_station: experiment,
  processing_nodes: nodes,
}

function pod(c: Ctx, x: number, y: number, r: number, color = '#3bf2ff', tone = false) {
  const g = c.createRadialGradient(x - r * 0.25, y - r * 0.21, 0, x, y, r)
  ;[color + 'f3', color + 'aa', '#1e396b', '#170e38', '#644285'].forEach((s, i) => g.addColorStop(i / 4, s))
  ellipse(c, x, y, r, r, g)
  c.save()
  c.translate(x, y)
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6)
    c.beginPath()
    c.ellipse(0, 0, r * 0.93, r * 0.93, 0.4, 0, 0.79)
    c.strokeStyle = i % 3 ? '#9986deab' : '#baf7ffcc'
    c.lineWidth = 0.9
    c.stroke()
  }
  glow(c, 0, 0, r * 1.85, color, 0.47)
  ellipse(c, -r * 0.29, -r * 0.44, r * 0.22, r * 0.076, '#edffffc9', -0.49)
  if (tone) {
    const path: Pt[] = []
    for (let i = -20; i <= 20; i++) path.push([(r * i) / 24, r * 0.2 * Math.sin(i * 0.34 + 0.3)])
    line(c, path, '#bcfff9', 1.25)
  }
  c.restore()
}

function pulse(c: Ctx, p: Pt[], color = '#59e6ff') {
  for (const [a, w] of [
    ['20', 7],
    ['57', 2.4],
    ['da', 0.85],
  ] as const)
    line(c, p, color + a, w)
}
function colony(c: Ctx, seed: number, angle: number, grow: (b: Branch) => void, pre?: () => void, post?: () => void) {
  sky(c, [83, 53, 169], 0.45 * Math.cos(seed), seed)
  if (seed === 21) horizon(c, 10, 811, 422, 'ice', seed)
  if (seed === 22) horizon(c, -78, 793, 462, 'arid', seed)
  if (seed === 23) horizon(c, 25, 662, 329, 'ice', seed)
  if (seed === 24) horizon(c, -34, 760, 414, 'terran', seed)
  if (seed === 25) horizon(c, 106, 837, 428, 'terran', seed)
  c.save()
  c.translate(692, 269)
  c.rotate(angle)
  glow(c, 0, 0, 330, '#6835ba', 0.56, 1.27)
  glow(c, -65, 24, 250, '#257ec0', 0.42)
  pre?.()
  quartz(c, grow)
  post?.()
  c.restore()
}

// Three shells and a fine bridge, with a live seed of the backup network between them.
function alpha(c: Ctx) {
  colony(
    c,
    21,
    0.27,
    (b) => {
      for (const s of [-1, 1]) {
        b(27, 1, [s * 15, 124, 23], [s * 90, 99, 39], [s * 113, 27, 49], [s * 90, -63, 34], [s * 134, -159, 8])
        b(68, 2, [s * 143, -208, 2], [s * 115, -133, 15], [s * 77, -62, 20], [s * 95, -5, 15], [s * 65, 67, 9], [s * 79, 92, 2])
        b(84, 2, [s * 171, -146, 1], [s * 142, -107, 10], [s * 130, -20, 21], [s * 173, 77, 13], [s * 131, 115, 3])
        b(75, 2, [s * 183, -78, 1], [s * 146, -38, 9], [s * 128, 8, 15], [s * 141, 58, 14], [s * 112, 95, 8], [s * 122, 146, 1])
        b(90, 2, [s * 164, -112, 2], [s * 123, -69, 7], [s * 94, -23, 11], [s * 75, -3, 1])
        b(70, 2, [s * 55, -113, 1], [s * 65, -75, 9], [s * 86, -26, 12], [s * 127, 72, 13], [s * 79, 140, 21], [s * 97, 191, 2])
        b(79, 2, [s * 34, -5, 1], [s * 66, 35, 10], [s * 50, 79, 16], [s * 19, 101, 11], [s * 42, 149, 3])
        b(89, 2, [s * 149, 43, 1], [s * 83, 75, 8], [s * 59, 115, 17], [s * 12, 143, 8], [s * 6, 217, 1])
        b(96, 2, [s * 130, 128, 1], [s * 91, 111, 10], [s * 22, 117, 11], [0, 136, 4])
        b(69, 2, [s * 35, -143, 2], [s * 22, -101, 9], [s * 44, -49, 8], [s * 5, -18, 3])
      }
      b(34, 1, [0, -132, 6], [0, -106, 22], [0, -25, 17], [0, 0, 1])
      b(64, 2, [0, -170, 2], [-17, -117, 9], [21, -36, 11], [0, -13, 1])
    },
    () => {
      for (let i = -2; i <= 2; i++) {
        const path: Pt[] = []
        for (let j = -20; j <= 20; j++) path.push([6 * j, Math.sin(j * 0.32 + i) * 14 + i * 25 - 34])
        pulse(c, path, i === 0 ? '#fb8fff' : '#45d6ff')
      }
    },
    () => {
      for (const x of [-104, 104]) pod(c, x, 10, 21)
      pod(c, 0, -66, 19, '#ab85ff')
      flare(c, 0, -66, 8, '#b596ff')
    }
  )
}

// An assembly throat connects a feedstock mouth to the smaller extrusion end.
function beta(c: Ctx) {
  colony(
    c,
    22,
    -1.14,
    (b) => {
      for (const s of [-1, 1]) {
        b(27, 1, [s * 113, -183, 4], [s * 85, -97, 36], [s * 84, -16, 57], [s * 60, 96, 39], [s * 46, 169, 10])
        b(68, 2, [s * 176, -147, 1], [s * 130, -77, 11], [s * 117, 6, 16], [s * 85, 91, 14], [s * 58, 195, 2])
        b(58, 2, [s * 95, -206, 2], [s * 57, -140, 20], [s * 93, -110, 18], [s * 71, -60, 6], [s * 34, -35, 1])
        b(63, 2, [s * 150, -166, 2], [s * 109, -147, 10], [s * 78, -95, 14], [s * 30, -92, 1])
        b(88, 2, [s * 149, -56, 3], [s * 74, -73, 14], [s * 63, -27, 11], [s * 42, 31, 13], [s * 56, 114, 18], [s * 32, 174, 2])
        for (let i = 0; i < 5; i++) {
          const y = -72 + i * 41,
            w = 126 - 9 * i
          b(
            94 + i,
            2,
            [s * (w + 37), y - 22, 1],
            [s * w, y - 2, 16],
            [s * (w * 0.68), y + 15, 8],
            [s * 30, y + 6, 10],
            [s * 12, y + 15, 1]
          )
          b(78, 2, [s * (w + 28), y + 7, 2], [s * w, y + 26, 6], [s * (w * 0.51), y + 29, 3])
        }
      }
    },
    () => {
      for (let i = -3; i <= 3; i++)
        pulse(
          c,
          [
            [i * 8, -146],
            [i * 4, -6],
            [i * 4, 181],
          ],
          '#ff7d4f'
        )
      for (let i = -3; i <= 3; i++) pod(c, 0, i * 36, 31, '#fe6638')
      for (let i = 0; i < 4; i++) {
        const y = 168 + i * 23
        face(
          c,
          [
            [-9, y],
            [0, y - 9],
            [11, y + 1],
            [0, y + 9],
          ],
          grad(c, -9, y, 11, y, '#e5afff', '#584886', '#173158'),
          '#d6e3ff'
        )
        face(
          c,
          [
            [-8, y],
            [0, y - 9],
            [9, y],
            [0, y - 1],
          ],
          '#8edffd'
        )
        line(
          c,
          [
            [0, y - 1],
            [0, y + 6],
          ],
          '#dfffff'
        )
        glow(c, 0, y - 3, 12, '#53cce6', 0.35)
      }
      const r = seeded('smelt')
      for (let i = 0; i < 79; i++) {
        const x = (r() - 0.5) * 153,
          y = -149 - r() * 96,
          s = r() ** 3 * 9 + 0.5
        face(
          c,
          [
            [x - s, y],
            [x, y - s],
            [x + s, y + s * 0.4],
            [x - s * 0.5, y + s],
          ],
          '#413446',
          '#866c74',
          0.48
        )
        face(
          c,
          [
            [x - s, y],
            [x, y - s],
            [x + s, y + s * 0.4],
            [x - s * 0.25, y - s * 0.2],
          ],
          '#bb9484'
        )
      }
    },
    () => {
      for (let i = -2; i <= 2; i++) glow(c, 0, i * 42, 64, '#fa522c', 0.7)
      flare(c, 0, 107, 14, '#ffba47')
    }
  )
}

function gamma(c: Ctx) {
  colony(
    c,
    23,
    -0.45,
    (b) => {
      b(35, 1, [-196, -162, 2], [-133, -86, 30], [-61, -42, 48], [0, -11, 48], [69, -40, 41], [128, -93, 29], [179, -155, 2])
      b(30, 1, [0, -22, 38], [12, 35, 21], [-14, 118, 27], [9, 189, 1])
      for (const s of [-1, 1]) {
        b(69, 2, [s * 217, -146, 2], [s * 169, -119, 13], [s * 113, -50, 20], [s * 46, -26, 13], [s * 26, 53, 4])
        b(80, 2, [s * 103, -162, 2], [s * 124, -119, 10], [s * 86, -86, 12], [s * 23, -65, 19], [s * 18, 1, 2])
        b(79, 2, [s * 157, -184, 1], [s * 172, -129, 10], [s * 101, -60, 8], [s * 22, -49, 1])
        b(85, 2, [s * 186, -69, 2], [s * 105, -23, 12], [s * 35, 12, 10], [s * 8, 57, 13], [s * 59, 87, 1])
        b(86, 2, [s * 65, -46, 4], [s * 18, 4, 15], [s * 22, 42, 13], [s * 91, 102, 19], [s * 73, 161, 6], [s * 26, 183, 2])
        b(79, 2, [s * 115, 58, 1], [s * 106, 96, 13], [s * 74, 144, 11], [s * 16, 183, 13], [0, 236, 2])
        b(98, 2, [s * 36, 57, 1], [s * 69, 88, 5], [s * 85, 119, 9], [s * 48, 162, 6], [s * 11, 162, 1])
      }
      b(83, 2, [0, -166, 1], [-9, -90, 10], [0, -61, 18], [14, -32, 2])
      // A small hull takes shape in a cradle below the receiver.
      b(78, 1, [-67, 131, 3], [-16, 111, 21], [14, 109, 22], [53, 112, 4])
      b(102, 2, [-67, 133, 1], [-23, 90, 8], [28, 97, 6], [66, 127, 1])
      b(106, 2, [-58, 143, 1], [-5, 123, 7], [31, 126, 6], [58, 116, 1])
    },
    () => {
      for (let i = 0; i < 7; i++) {
        c.beginPath()
        c.ellipse(0, -163 - i * 15, 174 - i * 10, 76 - i * 5, 0, 0, Math.PI)
        c.strokeStyle = 'rgba(121,217,248,' + (0.54 - i * 0.06) + ')'
        c.lineWidth = 1.4
        c.stroke()
      }
    },
    () => {
      flare(c, 0, -165, 12, '#9ff4ff')
      pod(c, 0, -24, 20)
      glow(c, -13, 97, 56, '#32cff7', 0.41)
      glow(c, 0, -143, 110, '#6fa2ff', 0.43)
    }
  )
}

function synchrony(c: Ctx) {
  const centers: Pt[] = []
  colony(
    c,
    24,
    0.05,
    (b) => {
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5 - 0.24,
          x = Math.cos(a),
          y = Math.sin(a)
        const p = (u: number, v: number, r: number): Bud => [x * u - y * v, x * v + y * u, r]
        centers.push([108 * x, 108 * y])
        b(34, 1, p(0, -27, 21), p(43, -31, 37), p(103, -8, 50), p(134, 38, 32), p(136, 93, 13), p(97, 116, 2))
        b(78, 2, p(59, -11, 1), p(88, -39, 11), p(134, -43, 14), p(168, -10, 12), p(165, 64, 14), p(123, 103, 1))
        b(88, 2, p(173, -72, 1), p(152, -57, 9), p(150, 3, 13), p(124, 42, 17), p(89, 62, 6), p(68, 105, 1))
        b(74, 2, p(202, -13, 2), p(181, 43, 9), p(141, 115, 8), p(67, 144, 1))
        b(86, 2, p(28, 71, 4), p(67, 43, 14), p(82, 14, 10), p(71, -36, 10), p(24, -68, 12), p(29, -116, 2))
        b(94, 2, p(115, 85, 1), p(72, 63, 10), p(44, 19, 12), p(44, -23, 8), p(68, -44, 1))
      }
    },
    undefined,
    () => {
      for (const [x, y] of centers) {
        pulse(
          c,
          [
            [0, 0],
            [x, y],
          ],
          '#73ffe4'
        )
        pod(c, x, y, 29, '#0dd8c3', true)
      }
      pod(c, 0, 0, 26, '#4dfff9', true)
      glow(c, 0, 0, 83, '#37f6f7', 0.55)
    }
  )
}

function experiment(c: Ctx) {
  colony(
    c,
    25,
    0.39,
    (b) => {
      b(35, 1, [-25, 196, 1], [-85, 99, 32], [-102, 8, 59], [-65, -86, 42], [6, -129, 34], [54, -187, 2])
      b(26, 1, [-62, 87, 25], [30, 121, 41], [100, 42, 48], [117, -59, 31], [62, -123, 6])
      for (const s of [-1, 1]) {
        b(70, 2, [s * 90, -203, 1], [s * 74, -131, 8], [s * 110, -65, 17], [s * 147, 17, 17], [s * 125, 97, 12], [s * 26, 158, 1])
        b(78, 2, [s * 168, -131, 1], [s * 155, -52, 14], [s * 141, -2, 21], [s * 96, 95, 15], [s * 38, 130, 11], [s * 54, 221, 2])
        b(83, 2, [s * 155, 113, 1], [s * 99, 118, 10], [s * 37, 93, 19], [s * 14, 135, 14], [s * 8, 240, 1])
        b(92, 2, [s * 112, 154, 2], [s * 104, 70, 14], [s * 80, -7, 20], [s * 92, -51, 11], [s * 45, -104, 3])
      }
      b(92, 2, [92, -195, 1], [42, -143, 16], [-55, -99, 20], [-98, -28, 11], [-109, 61, 3])
      b(78, 2, [-69, -218, 1], [-51, -166, 10], [11, -126, 14], [90, -101, 15], [111, -15, 1])
      b(84, 2, [32, -236, 1], [14, -161, 15], [-14, -123, 19], [22, -91, 11], [66, -27, 1])
    },
    () => {
      c.save()
      c.translate(-346, 12)
      c.rotate(-0.34)
      for (let i = 0; i < 3; i++) {
        const r = 39 + i * 8
        pulse(
          c,
          [
            [0, -r],
            [r * 0.86, r * 0.5],
            [-r * 0.86, r * 0.5],
            [0, -r],
          ],
          '#67dfad'
        )
      }
      glow(c, 0, 0, 109, '#5dffc6', 0.22)
      c.restore()
      for (let i = 0; i < 4; i++) {
        const x = -186 - 29 * i,
          y = 8 + 8 * Math.cos(i)
        pod(c, x, y, 13 - i * 2, '#3dfdb4')
      }
    },
    () => {
      pod(c, 0, -1, 68, '#673ef5')
      ellipse(c, 5, 1, 62, 62, '#070617')
      glow(c, -56, -28, 52, '#8170ff', 0.52)
      flare(c, -58, -25, 11, '#a8baff')
      for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) pod(c, s * (77 - k * k * 4), k * 28, 5, '#86ffa9')
    }
  )
}

// A chain of suspended compute banks. Build the lattice once, then stamp it at depth.
function nodes(c: Ctx) {
  sky(c, [103, 45, 171], -0.35, 26)
  const r = seeded('processing')
  const q = surface(454, 528)
  q.translate(227, 264)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 28,
        y = Math.abs(i - 4) * 18
      const far = 202 - y
      face(
        q,
        [
          [x - 14, s * 43],
          [x - 12, s * far],
          [x, s * (far + 18)],
          [x + 12, s * far],
          [x + 14, s * 43],
        ],
        grad(q, x - 14, 0, x + 14, 0, '#5d3eb0', '#8bc1fe', '#302662', '#14142b', '#100a1d', '#ac7bf6'),
        '#8962b6',
        1
      )
      for (let y = 45; y < far; y += 5) {
        for (let j = -2; j <= 2; j++) {
          q.fillStyle = r() < 0.7 ? '#9991ff75' : r() > 0.5 ? '#76faff' : '#eeafff'
          q.fillRect(x + j * 4, s * y, 2, 2)
        }
      }
      glow(q, x, s * far, 34, '#64aaea', 0.37)
    }
  }
  quartz(q, (b) => {
    b(25, 1, [-187, 0, 2], [-110, -2, 39], [0, 0, 62], [110, 0, 40], [188, -1, 2])
    for (const s of [-1, 1]) {
      b(
        76,
        2,
        [-184, s * 85, 1],
        [-118, s * 56, 10],
        [-52, s * 43, 14],
        [0, s * 60, 13],
        [73, s * 47, 16],
        [118, s * 62, 9],
        [189, s * 116, 2]
      )
      b(82, 2, [-208, s * 28, 1], [-96, s * 36, 13], [-32, s * 18, 12], [46, s * 28, 15], [96, s * 32, 12], [198, s * 15, 1])
      b(78, 2, [s * 197, -138, 1], [s * 136, -71, 9], [s * 128, 11, 18], [s * 137, 69, 9], [s * 193, 130, 1])
      b(86, 2, [s * 32, -242, 1], [s * 8, -91, 7], [s * 31, -12, 11], [s * 12, 75, 9], [s * 11, 223, 1])
    }
  })
  pod(q, 0, 0, 23)
  glow(c, 332, 380, 395, '#7443aa', 0.38)
  c.save()
  c.translate(726, 259)
  c.rotate(0.32)
  for (let i = 0; i < 12; i++) {
    const t = i - 6
    pulse(
      c,
      [
        [-700, 453 + t * 4],
        [-313, 202 + t * 8],
        [0, t * 18],
        [292, -178 + t * 25],
      ],
      i % 3 ? '#5f73d2' : '#6acafa'
    )
  }
  for (const [x, y, k] of [
    [-605, 379, 0.16],
    [-505, 329, 0.23],
    [-392, 249, 0.34],
    [-244, 154, 0.54],
    [0, 0, 1],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(k, k)
    c.transform(0.88, -0.32, 0.08, 0.96, 0, 0)
    c.drawImage(q.canvas, -227, -264)
    flare(c, 0, 0, 14, '#79fffb')
    c.restore()
  }
  c.restore()
}
