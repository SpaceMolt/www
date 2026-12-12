import { type Ctx, type Pt, sky, glow, flare, face, line, grad, seeded, ellipse } from './paint'
import { globe } from './planets'

export function solarian(c: Ctx, seed = 'command') {
  const rand = seeded(seed)
  const project = (x: number, y: number, z: number): Pt => [
    646 + x * 0.84 - y * 0.54 + z * 0.075,
    274 + x * 0.264 + y * 0.505 - z * 0.858,
  ]
  const gold = ['#d8ac69', '#966b41', '#4d3529', '#ffedbe']
  const hull = ['#839ab3', '#425b75', '#1f2e43', '#f1ebda']
  const slate = ['#5d738e', '#283a57', '#11192e', '#9fb9da']
  const dark = ['#2e415b', '#12243e', '#080e1f', '#7698b7']
  const glass = ['#77dbaa', '#237c68', '#143e44', '#ceffe4']
  const white = ['#acb9bf', '#637989', '#314157', '#fff5d9']
  const marks = seeded('drum')
  // Extrude a chamfered deck in the same orthographic projection as the docks.
  function block(x: number, y: number, z: number, w: number, d: number, h: number, p: string[], cut = 0, lights = false) {
    const a = w / 2,
      b = d / 2,
      k = Math.min(a * 0.95, b * 0.95, cut)
    const outline: Pt[] = [
      [-a + k, -b],
      [a - k, -b],
      [a, -b + k],
      [a, b - k],
      [a - k, b],
      [-a + k, b],
      [-a, b - k],
      [-a, -b + k],
    ]
    const floor = outline.map(([u, v]) => project(x + u, y + v, z))
    const roof = outline.map(([u, v]) => project(x + u, y + v, z + h))
    for (let i = 2; i <= 5; i++) {
      if (!k && i % 2) continue
      const [u, v] = roof[i],
        [s, t] = roof[i + 1]
      const mat = i === 2 ? p[2] : i === 4 ? p[1] : i === 3 ? p[1] : p[0]
      const length = Math.hypot(s - u, t - v)
      const panel = h >= 10 && length > 8
      const shade = panel
        ? grad(c, u, v, u - h * 0.075, v + h * 0.86, p === hull ? p[0] : mat, mat, p[2], p === dark ? '#050916' : '#101c2b', mat)
        : mat
      face(c, [floor[i], floor[i + 1], roof[i + 1], roof[i]], shade, '#07142ecc', 0.6)
      if (panel) {
        const point = (a: number, f: number): Pt => [u + (s - u) * a - h * 0.075 * f, v + (t - v) * a + h * 0.858 * f]
        for (let k = 0; k < length / 11; k++) {
          const a = (k * 11) / length
          line(c, [point(a, 0.05), point(a, 0.94)], '#08112285', 0.78)
          line(c, [point(a + 0.012, 0.07), point(a + 0.012, 0.92)], '#b5d9f134', 0.95)
        }
        for (let k = 0; k < (length * h) / 82; k++) {
          const a = marks() * 0.91,
            f = 0.12 + marks() * 0.72
          line(
            c,
            [point(a, f), point(Math.min(0.98, a + (marks() * 7) / length), f)],
            marks() > 0.42 ? '#8cbcdf24' : '#0103194c',
            0.6 + marks() * 1.8
          )
        }
        line(c, [point(0, 0.87), point(1, 0.87)], '#88a5bd61', 0.75)
        if (h > 23) {
          line(c, [point(0.02, 0.15), point(0.98, 0.15)], p === hull ? '#f2ce88' : '#73b5d88a', 1.1)
          if (p === hull) line(c, [point(0.02, 0.81), point(0.98, 0.81)], '#bd965b', 1.15)
        }
      }
      if (lights && i !== 5) {
        const n = Math.floor(Math.hypot(s - u, t - v) / 3.6)
        for (let l = 1; l < n; l++)
          if (rand() > 0.24) {
            const xx = u + ((s - u) * l) / n,
              yy = v + ((t - v) * l) / n
            c.fillStyle = rand() < 0.28 ? '#ffce7a' : '#8ee9ff'
            c.fillRect(xx - 0.85, yy + h * 0.4, 1.65, 1.1)
            if (h > 19 && marks() > 0.35) c.fillRect(xx - 1, yy + h * 0.55, 1.75, 0.88)
          }
      }
    }
    const light = w > 16 && d > 10 ? grad(c, ...roof[6], ...roof[2], p[3], p[0], p[1]) : p[0]
    face(c, roof, light, '#081735a8', 0.58)
    if (w > 32 && d > 12) {
      const shade = grad(c, ...roof[0], ...roof[4], '#e4f6ff22', '#0c1b3d44')
      face(c, roof, shade)
      for (let j = 0; j < 8; j++) {
        const [u, v] = roof[j]
        line(c, [[u, v], project(x + outline[j][0] * 0.86, y + outline[j][1] * 0.86, z + h)], '#07213883', 0.65)
      }
    }
    line(c, [roof[6], roof[7], roof[0], roof[1]], p[3], 0.92)
    line(c, [roof[2], roof[3], roof[4], roof[5]], p[3], 0.48)
    if ((p === white || p === hull) && w > 27 && d > 12) {
      const trim = outline.map(([u, v]) => project(x + u * (1 - 4 / w), y + v * (1 - 4 / d), z + h))
      line(c, [...trim, trim[0]], '#533827b8', 1.7)
      line(c, [...trim, trim[0]], '#f9d694', 0.94)
    }
    if (w > 25 && d > 14 && p !== gold) {
      for (let i = 0; i < Math.min(65, w * d * 0.028); i++) {
        const px = x + (rand() - 0.5) * (w - 11),
          py = y + (rand() - 0.5) * (d - 8)
        if (Math.abs(px - x) + Math.abs(py - y) > a + b - k - 5) continue
        const m = rand() > 0.5 ? '#f6f9ff55' : '#00183844'
        line(c, [project(px, py, z + h), project(px + rand() * 5, py, z + h)], m, rand() * 2 + 0.5)
      }
    }
  }
  function mast(x: number, y: number, z: number, h: number) {
    block(x, y, z, 6, 6, h * 0.25, slate, 1)
    line(c, [project(x, y, z + h * 0.22), project(x, y, z + h)], '#8daed5', 1.65)
    line(c, [project(x - 1, y, z + h * 0.22), project(x - 1, y, z + h * 0.88)], '#fff7d7', 0.6)
    const [a, b] = project(x, y, z + h)
    ellipse(c, a, b, 1, 1, '#ffb272')
    glow(c, a, b, 5, '#ff6a31', 0.64)
  }
  return { project, block, mast, hull, gold, white, glass, slate, dark, rand, marks }
}

export function central(c: Ctx) {
  sky(c, [51, 99, 160], -0.36, 5)
  glow(c, 289, 326, 441, '#2765b6', 0.44)
  globe(c, 67, 767, 456)
  flare(c, 238, 344, 34, '#77b9ff')
  glow(c, 670, 227, 364, '#5783cc', 0.32)
  const { project, block, mast, hull, gold, white, glass, slate, dark, rand, marks } = solarian(c)
  // Aft reactor and glazed decks. The aft arm runs away from the observer.
  block(0, -157, -24, 81, 247, 42, slate, 10)
  block(0, -259, -17, 107, 66, 45, dark, 19, true)
  for (let i = 0; i < 5; i++) {
    const y = -287 + i * 14
    block(0, y, 2, 102, 9, 32, hull, 3)
    line(c, [project(-45, y, 35), project(45, y, 35)], '#69e3ff', 2.7)
    glow(c, ...project(3, y, 35), 60, '#3abfff', 0.35, 0.15, 0.31)
  }
  for (let i = 0; i < 3; i++) {
    const z = -8 + i * 13
    block(0, -154, z, 94, 127, 10, glass, 9)
    block(0, -154, z + 10, 96, 127, 2, gold, 9)
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 5; i++) {
      const x = j ? 21 : -21,
        y = -202 + i * 24
      block(x, y, 31, 39, 22, 4, glass, 3)
      face(
        c,
        [project(x - 17, y - 9, 36), project(x + 17, y - 9, 36), project(x + 17, y + 9, 36), project(x - 17, y + 9, 36)],
        grad(c, ...project(x - 17, y - 9, 36), ...project(x + 17, y + 9, 36), '#b9ffd3', '#39a887', '#12655b')
      )
      line(c, [project(x, y - 10, 36), project(x, y + 10, 36)], '#ffe9ad', 1)
    }
  glow(c, ...project(0, -160, 36), 80, '#59ff9c', 0.13)
  // Port and starboard berths, recessed service strips and gold gantries.
  function pier(sign: number) {
    const off = sign * 176
    block(off, 0, -22, 235, 68, 36, slate, 9, true)
    block(off, 0, 14, 232, 63, 4, gold, 9)
    block(off, 0, 18, 218, 33, 9, dark, 6, true)
    for (let j = 0; j < 5; j++) {
      const x = sign * (267 - j * 40)
      block(x, 0, 26, 36, 30, 6, j === 4 ? slate : hull, 5)
      block(x, 0, 32, 22, 13, 3, slate, 2)
      for (let t = -1; t <= 1; t += 2) {
        block(x, t * 30, -29, 28, 19, 52, dark, 4, true)
        block(x, t * 36, 10, 32, 19, 16, hull, 3)
        block(x, t * 50, -15, 13, 44, 9, slate, 2)
        block(x, t * 53, -6, 8, 43, 5, gold, 2)
        block(x, t * 71, -15, 15, 11, 22, white, 2)
        const [u, v] = project(x, t * 72, 7)
        ellipse(c, u, v, 1.8, 1.1, '#ffffff')
        glow(c, u, v, 9, '#3abbff', 0.9)
      }
    }
    block(sign * 292, 0, -35, 35, 97, 60, hull, 11, true)
    block(sign * 292, 0, 25, 23, 70, 4, slate, 7)
    block(sign * 292, 0, 29, 10, 39, 3, hull, 3)
    mast(sign * 298, -26, 26, 44)
  }
  pier(-1)
  // Stepped octagonal command drum.
  for (const [r, z, h, p] of [
    [72, -97, 29, dark],
    [92, -68, 11, hull],
    [103, -57, 19, slate],
    [106, -38, 5, gold],
    [101, -33, 24, dark],
    [111, -9, 26, hull],
    [112, 17, 4, gold],
    [105, 21, 11, dark],
    [101, 32, 9, white],
  ] as const)
    block(0, 0, z, 2 * r, 2 * r, h, p, r * 0.59, true)
  pier(1)
  for (const sign of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      const x = sign * 87
      block(x, k * 18, 41, 17, 14, 3, slate, 2)
      block(k * 18, x, 41, 14, 17, 4, slate, 2)
      line(c, [project(k * 18 - 4, x, 46), project(k * 18 + 4, x, 46)], '#86dbff', 1.5)
    }
  }
  block(0, 0, 41, 152, 152, 7, slate, 45)
  block(0, 0, 48, 148, 148, 3, gold, 43)
  block(0, 0, 51, 133, 133, 17, dark, 39, true)
  block(0, 0, 68, 139, 139, 7, hull, 41)
  block(0, 0, 75, 96, 96, 12, slate, 28, true)
  block(0, 0, 87, 88, 88, 4, hull, 26)
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + 0.1,
      x = 54 * Math.cos(angle),
      y = 54 * Math.sin(angle)
    block(x, y, 75, 13, 14, 7, hull, 3)
    if (i % 2 === 0) mast(x, y, 82, 24 + marks() * 32)
  }
  for (let i = 0; i < 13; i++) {
    const x = rand() * 52 - 26,
      y = rand() * 52 - 26
    block(x, y, 91, 11 + rand() * 10, 13, 9 + rand() * 24, hull, 4, true)
    mast(x, y, 102, 25 + rand() * 43)
  }
  block(0, 0, 91, 35, 35, 45, slate, 10, true)
  block(0, 0, 119, 37, 37, 3, gold, 11)
  block(0, 0, 136, 27, 27, 6, gold, 8)
  for (const side of [-1, 1]) {
    block(side * 29, 13, 89, 16, 19, 36, slate, 4, true)
    block(side * 29, 13, 125, 15, 18, 4, hull, 4)
    mast(side * 29, 13, 129, 43 + side * 14)
  }
  block(0, 0, 142, 18, 18, 21, white, 4)
  mast(0, 0, 163, 62)
  flare(c, ...project(0, 0, 225), 8, '#65cfff')
  // Naval yard. Eight open docks with lit floors, massive ribs and travelling cranes.
  block(0, 210, -27, 110, 236, 18, slate, 9, true)
  block(0, 207, -10, 34, 234, 44, dark, 6, true)
  for (let i = 0; i < 4; i++) {
    const y = 125 + i * 54
    block(0, y, 30, 42, 51, 6, white, 4)
    block(0, y, 36, 20, 39, 3, slate, 2)
    for (const sign of [1, -1]) {
      const x = sign * 39
      block(x, y, -11, 47, 47, 3, dark, 3)
      for (const t of [-16, 16]) {
        line(c, [project(x - 19, y + t, -7), project(x + 19, y + t, -7)], '#7ecfff', 1.65)
      }
      block(sign * 41, y - 25, -19, 54, 10, 51, hull, 3)
      block(sign * 65, y - 25, -26, 14, 17, 61, slate, 3, true)
      block(sign * 65, y - 25, 35, 16, 15, 4, gold, 3)
      block(sign * 55, y - 15, 26, 8, 26, 5, gold, 2)
      glow(c, ...project(sign * 28, y, 10), 24, '#21b4ff', 0.6)
      line(c, [project(sign * 24, y - 12, 13), project(sign * 24, y + 15, 13)], '#a2faff', 2)
    }
  }
  block(0, 331, -37, 146, 33, 73, hull, 12, true)
  block(0, 331, 36, 105, 24, 3, hull, 6)
  // Quorum's recessed service channel between two broad, gold-edged plates.
  const panel = (x: number, z: number) => project(x, 352, z)
  for (const side of [-1, 1]) {
    const plate: Pt[] = [
      [-44, 7],
      [-16, 7],
      [-11, 15],
      [11, 15],
      [16, 7],
      [44, 7],
      [44, 22],
      [37, 29],
      [-37, 29],
      [-44, 22],
    ]
    const points = plate.map(([x, z]) => panel(x, side * z))
    face(c, points, grad(c, ...panel(-39, 24), ...panel(39, -25), '#98a9ae', '#4e647e', '#202f47'), '#101928', 3)
    line(c, [...points, points[0]], '#e4b873', 1.25)
    for (const x of [-32, -23, 23, 32]) line(c, [panel(x, side * 8), panel(x, side * 28)], '#0c213aab', 0.7)
    for (const offset of [-2.2, 2.2]) line(c, [panel(15 * side, offset), panel(44 * side, offset)], '#91b2c9', 1.25)
  }
  for (let i = -3; i <= 3; i++) block(i * 12, 331, 39, 10, 15, 3, slate, 1)
  c.save()
  c.translate(...panel(0, 0))
  c.transform(0.84, 0.264, -0.075, 0.858, 0, 0)
  const hatch = Array.from({ length: 8 }, (_, i): Pt => [
    13 * Math.cos(((i + 0.5) * Math.PI) / 4),
    13 * Math.sin(((i + 0.5) * Math.PI) / 4),
  ])
  face(c, hatch, '#192b3e', '#cbad76', 1.3)
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6)
    line(
      c,
      [
        [0, 5],
        [0, i % 2 ? 8 : 10],
      ],
      '#ffe2a4',
      1.3
    )
  }
  ellipse(c, 0, 0, 4, 4, '#ffd485')
  c.restore()
  for (const side of [-1, 1]) {
    block(53 * side, 351, -25, 19, 10, 52, slate, 3, true)
    block(53 * side, 351, 27, 17, 10, 5, hull, 3)
  }
  for (const x of [-61, 61]) flare(c, ...project(x, 345, 6), 6, '#319aff')
  flare(c, ...project(-94, 33, 35), 9, '#ffe59c')
  glow(c, 526, 189, 166, '#ffd491', 0.19)
  glow(c, 478, 480, 130, '#3e96ff', 0.14)
  // Approach traffic forms a straight queue outside the berths.
  for (let j = 0; j < 5; j++) {
    const x = 197 + j * 41,
      y = 90 + j * 16
    c.save()
    c.translate(x, y)
    c.rotate(0.37)
    c.scale(0.4 + j * 0.095, 0.4 + j * 0.095)
    face(
      c,
      [
        [-12, -3],
        [4, -3],
        [12, 1],
        [5, 3],
        [-12, 3],
      ],
      '#8091ac'
    )
    face(
      c,
      [
        [-12, -3],
        [0, -6],
        [9, -2],
        [12, 1],
        [-5, 0],
      ],
      '#f4edd3'
    )
    line(
      c,
      [
        [-8, -3],
        [2, -2],
      ],
      '#dfa842',
      1
    )
    glow(c, -11, 0, 11, '#4cc1ff', 0.9, 0.5)
    line(
      c,
      [
        [-32, 0],
        [-10, 0],
      ],
      grad(c, -32, 0, -10, 0, '#2d9ef200', '#adf2ff'),
      1.7
    )
    c.restore()
  }
}
