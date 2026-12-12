import { spindle } from './spindle'
import { type Ctx, type Pt, TAU, seeded, ellipse, line, face, grad, sky, glow, flare, noise, fb, surface } from './paint'

// Repeater skin. A sliver holds a hard horizon between a star and the dark.
// The strongest facets repeat fragments of the same reflection at different angles.
function glass(c: Ctx, r: () => number, hot: string, light: string) {
  return (p: Pt[], tone: number, level = 1) => {
    const [x, y] = p[0],
      [u, v] = p[2],
      t = r()
    const lit = tone > 0.57,
      warm = tone < -0.52,
      dim = !lit && !warm
    const g = c.createLinearGradient(x, y, u, v)
    const h = 0.17 + t * 0.58
    const base = warm ? '#431f23' : lit ? '#48668b' : '#152039'
    const tint = warm ? hot : lit ? '#9cbde2' : '#384f71'
    const peak = warm ? light : lit ? '#e9faff' : '#7896b5'
    g.addColorStop(0, base)
    g.addColorStop(h * 0.65, tint)
    g.addColorStop(h, peak)
    g.addColorStop(h + 0.012, '#080e1d')
    g.addColorStop(0.85, dim ? '#101425' : '#26384d')
    g.addColorStop(1, base)
    c.save()
    c.globalAlpha = level
    face(c, p, g, dim ? '#35495e' : '#a2b3c2', 0.55)
    line(c, [p[0], p[1]], peak, 0.88)
    if (t > 0.31) {
      const [a, b] = p[1]
      const [j, k] = p[p.length - 1]
      const s = 0.82 - 0.21 * r()
      line(
        c,
        [
          [x + (j - x) * s, y + (k - y) * s],
          [a + (u - a) * s, b + (v - b) * s],
        ],
        peak + 'a6',
        0.63
      )
      if (Math.abs((a - x) * (k - y) - (b - y) * (j - x)) > 130) {
        c.fillStyle = '#d8edffcb'
        for (let i = 0; i < 3; i++) {
          const l = r() * 0.65 + 0.14,
            m = r() * 0.63 + 0.18
          const fx = x + (a - x) * l,
            fy = y + (b - y) * l
          c.fillRect(fx + (j + (u - j) * l - fx) * m, fy + (k + (v - k) * l - fy) * m, 0.81, 0.8)
        }
      }
    }
    c.restore()
  }
}
function star(c: Ctx, x: number, y: number, r: number, col: string) {
  glow(c, x, y, r * 10, col, 0.35)
  glow(c, x, y, r * 3.8, col, 0.8)
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, '#fffbe5')
  g.addColorStop(0.74, '#fff0c1')
  g.addColorStop(1, col)
  ellipse(c, x, y, r, r, g)
  glow(c, x, y, r * 7, col, 0.49, 0.022)
}
export const frontier: Record<string, (c: Ctx) => void> = {
  the_threshold: threshold,
  empty_berth: empty,
  the_peel: peel,
  the_funnel: funnel,
  combed_ring: combed,
  the_weld: weld,
  terminus_zero: terminus,
  the_spindle: spindle,
}
function threshold(c: Ctx) {
  sky(c, [182, 56, 39], 0.48, 57)
  // Gloaming's red supergiant sets the only warm horizon in thousands of slivers.
  glow(c, 70, 433, 408, '#ec3c13', 0.5)
  const s = surface(194, 194),
    img = s.createImageData(194, 194)
  for (let i = 0; i < 194 * 194; i++) {
    const x = ((i % 194) - 97) / 96,
      y = (Math.floor(i / 194) - 97) / 96,
      z = 1 - x * x - y * y
    if (z < 0) continue
    const n = fb(7 * x, 7 * y) + 0.54 * noise(28 * x, 28 * y) + 0.22 * noise(76 * x, 76 * y)
    const a = (0.8 + n * 0.45) * (0.6 + 0.48 * Math.sqrt(z))
    img.data.set([254 * a, (104 + 48 * n) * a, 38 * a, 252], i * 4)
  }
  s.putImageData(img, 0, 0)
  c.drawImage(s.canvas, -111, 288, 318, 318)
  glow(c, 67, 427, 244, '#ff652c', 0.36)
  glow(c, 93, 298, 122, '#ff6421', 0.23)
  const r = seeded('last light'),
    tile = glass(c, r, '#ec653d', '#ffc395')
  c.save()
  c.translate(683, 267)
  c.rotate(0.19)
  c.scale(0.937, 0.937)
  const point = (a: number, k: number, extra = 0): Pt => [
    79 * k + (0.88 - k * 0.48) * (245 + extra) * Math.cos(a),
    -42 * k + (1 - 0.6 * k) * (245 + extra) * Math.sin(a),
  ]
  const n = 40,
    step = TAU / n
  // Dark interior. Farther tiers contract and disappear into the empty throat.
  face(
    c,
    Array.from({ length: n }, (_, i) => point(i * step, 0)),
    '#010207'
  )
  for (let j = 10; j >= 0; j--) {
    const t = j / 11,
      d = t + (1 - t) * 0.125
    for (let i = 0; i < n; i++) {
      const a = step * i,
        b = a + step * 0.99,
        k = Math.sin(a * 3 + 0.55 * j)
      const tone = 0.67 * Math.cos(a + 0.55 * j) + 0.38 * k
      const bright = (1 - 0.89 * t) * (0.62 + r() * 0.36)
      tile([point(a, t), point(b, t), point(b, d), point(a, d)], tone, bright)
      if (i % 4 === 0 || j % 4 === 0) line(c, [point(a, t), point(a, d)], '#94b7e77d', 1.5 * (1 - t))
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * step,
      b = a + step * 0.987
    const g = 14 + (i % 4 === 1 ? 9 : 0)
    const tone = Math.sin(3 * a) * 0.66 + Math.cos(7 * a) * 0.49
    if ([3, 4, 16, 17, 25, 34].includes(i)) {
      for (const j of [0, 14, 24]) line(c, [point(a, 0, j), point(b, 0, j)], '#6b8fa3', 1)
      line(c, [point(a, 0, 0), point(b, 0, 24)], '#b2bfc5', 1)
      continue
    }
    tile([point(a, 0, -16), point(b, 0, -16), point(b, 0, g), point(a, 0, g)], tone)
    tile([point(a, 0, 0), point(b, 0, g), point(a, 0, g)], -tone * 0.78, 0.9)
    if (i % 4 === 0) tile([point(a, 0, g), point(a + 0.013, 0, g), point(a + 0.013, 0.45), point(a, 0.45)], 0.85, 0.95)
  }
  for (let i = 0; i < 60; i++) {
    const a = r() * TAU,
      k = r()
    const [x, y] = point(a, 0, 24 + k ** 3 * 69)
    const w = 1.3 + r() ** 3 * 9
    tile(
      [
        [x - w, y],
        [x - w * 0.4, y - w * 0.55],
        [x + w, y - w * 0.38],
        [x + w * 0.2, y + w * 0.31],
      ],
      r() * 2 - 1,
      0.8
    )
  }
  glow(c, -139, -139, 107, '#ee6521', 0.18)
  // A pair of Monoliths at different distances. No running lights or markings.
  c.translate(-213, 87)
  c.rotate(-0.54)
  for (const [x, y, w] of [
    [0, 0, 20],
    [-58, -26, 9],
  ]) {
    const p: Pt = [x + w, y - w]
    tile([[x - w, y - w], p, [x + w, y + w], [x - w, y + w]], -0.85)
    tile([p, [x + w * 1.58, y - w * 1.52], [x + w * 1.58, y + 0.47 * w], [x + w, y + w]], 0.22)
    tile([[x - w, y - w], [x - w * 0.42, y - w * 1.52], [x + w * 1.58, y - w * 1.52], p], 0.89)
    for (let j = -3; j <= 3; j++) {
      const d = (w * j) / 4
      line(
        c,
        [
          [x - w, y + d],
          [x + w, y + d],
          [x + w * 1.58, y + d - 0.52 * w],
        ],
        '#0a172c61',
        0.55
      )
      line(
        c,
        [
          [x + d, y + w],
          [x + d, y - w],
          [x + d + 0.58 * w, y - w * 1.52],
        ],
        '#c8e0f363',
        0.6
      )
    }
  }
  c.restore()
}

function empty(c: Ctx) {
  sky(c, [84, 94, 173], -0.32, 51)
  star(c, 404, 132, 16, '#ff9a4c')
  const r = seeded('berth'),
    tile = glass(c, r, '#d87331', '#ffe8bf')
  c.save()
  c.translate(678, 266)
  c.rotate(0.43)
  // Six closing fingers. The same polygonal reflection travels across adjacent facets.
  glow(c, 45, 16, 348, '#4462bd', 0.28)
  const collar = (i: number, R: number): Pt => [-103 + R * Math.cos((i * TAU) / 30), 37 + R * Math.sin((i * TAU) / 30)]
  for (let i = 0; i < 30; i++) {
    tile([collar(i, 61), collar(i + 1, 61), collar(i + 1, 101), collar(i, 101)], Math.cos(i * 0.47), 0.8)
    tile([collar(i, 60), collar(i + 1, 60), collar(i + 1, 70), collar(i, 70)], Math.cos(i * 0.41))
  }
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6 - 0.5
    const pt = (u: number, v: number, z = 0): Pt => {
      const rad = 76 + 145 * Math.sin(u * 2.48) - 52 * u
      const twist = a + u * 0.58
      const wide = v * (24 + 23 * Math.sin(u * 3.45) - 14 * u)
      return [
        rad * Math.cos(twist) - wide * Math.sin(twist) - 103 + u * 215 + z,
        rad * Math.sin(twist) + wide * Math.cos(twist) + 37 - u * 61,
      ]
    }
    for (let k = 0; k < 12; k++) {
      const u = k / 12,
        v = (k + 0.978) / 12
      const tone = Math.cos(a * 1.2 + u * 5 + 1.7)
      for (const z of [-1, 1]) {
        const p = pt(u, z),
          q = pt(v, z)
        tile([p, q, pt(v, z, -15), pt(u, z, -16)], -tone * 0.52)
        tile([pt(u, 0, 12), pt(v, 0, 12), q, p], tone * z * 0.86 + r() * 0.42 - 0.2)
        if (k > 5)
          for (let h = 1; h < 4; h++) {
            const f = z * (0.24 + h * 0.14)
            line(c, [pt(u, f, 12 * (1 - Math.abs(f))), pt(v, f, 12 * (1 - Math.abs(f)))], '#e0e7e993', 0.63)
          }
      }
      if (k === 11) tile([pt(v, -1, -15), pt(v, -1), pt(v, 1), pt(v, 1, -15)], 0.77)
    }
  }
  c.restore()
}
function peel(c: Ctx) {
  sky(c, [106, 74, 85], -0.56, 20)
  star(c, 371, 155, 14, '#ff8a3d')
  glow(c, 689, 267, 311, '#b66932', 0.42)
  c.save()
  c.translate(685, 271)
  c.rotate(-0.36)
  const rand = seeded('cold iron'),
    tile = glass(c, rand, '#cc673a', '#ffe89f')
  // Tilted hoops and the long cage rails pass in front of and behind the iron.
  const ringPt = (a: number, y: number): Pt => {
    const r = 218 * Math.sqrt(1 - (y / 232) ** 2)
    return [r * Math.cos(a), y + r * 0.29 * Math.sin(a)]
  }
  function cage(front: boolean) {
    for (let i = 0; i < 18; i++) {
      const a = (front ? 0 : Math.PI) + (i * Math.PI) / 18
      for (let j = -4; j < 4; j++) {
        const y = j * 52,
          b = y + 52
        tile(
          [ringPt(a, y), ringPt(a + 0.022, y), ringPt(a + 0.022, b), ringPt(a, b)],
          Math.cos(a * 4 + j * 0.7),
          front ? 0.78 : 0.46
        )
      }
      for (let j = -4; j <= 4; j++) {
        const y = j * 52
        tile(
          [ringPt(a, y - 3), ringPt(a + 0.171, y - 3), ringPt(a + 0.171, y + 3), ringPt(a, y + 3)],
          Math.sin(a * 4 + j),
          front ? 0.94 : 0.56
        )
      }
    }
  }
  cage(false)
  const rad = (y: number) => Math.sqrt(Math.max(0, 178 ** 2 - y * y))
  for (const j of [8, 6, 5, 3, 2, 1]) {
    const y = -177 + j * 40,
      b = y + 33,
      R = rad(y),
      B = rad(b)
    const edge: Pt[] = []
    for (let i = 0; i <= 38; i++) {
      const a = (i * Math.PI) / 38
      edge.push([Math.cos(a) * R, y + Math.sin(a) * R * 0.29])
    }
    for (let i = 38; i >= 0; i--) {
      const a = (i * Math.PI) / 38
      edge.push([Math.cos(a) * B, b + Math.sin(a) * B * 0.29])
    }
    ellipse(c, 0, b, B, B * 0.29, '#140e17')
    face(c, edge, grad(c, -171, 0, 165, 0, '#ffdda1', '#ad5944', '#703d32', '#34222b', '#191625', '#0b0f1e', '#6c3529'))
    c.save()
    c.clip()
    for (let i = 0; i < 510; i++) {
      const x = rand() * 360 - 180,
        v = y + rand() * 91
      c.fillStyle = i % 2 ? '#ffb86566' : '#090f19a3'
      c.fillRect(x, v, rand() * 3, rand() * 2)
    }
    c.restore()
    ellipse(c, 0, y, R, R * 0.29, grad(c, -R, y - 25, R, y + 24, '#ffb960', '#8d4737', '#e4b783', '#753a30', '#2c1822'))
    for (let i = 0; i < 8; i++) {
      c.strokeStyle = i % 2 ? '#fff5d92e' : '#1309162e'
      c.lineWidth = rand() * 1.9
      c.beginPath()
      c.ellipse(0, y, R * (1 - i * 0.12), R * 0.29 * (1 - i * 0.12), 0, 0, TAU)
      c.stroke()
    }
    line(c, edge.slice(0, 39), '#ffe2aecc', 1.25)
  }
  cage(true)
  flare(c, -157, -136, 7, '#ffcf93')
  c.restore()
}
function funnel(c: Ctx) {
  sky(c, [148, 97, 55], -0.57, 10)
  star(c, 925, 111, 21, '#e49e46')
  const r = seeded('scorch'),
    tile = glass(c, r, '#985436', '#ffdd8a')
  c.save()
  c.translate(516, 339)
  c.rotate(-0.26)
  function pt(a: number, k: number): Pt {
    const rad = 18 + 190 * k
    return [k * 276 + 0.49 * rad * Math.cos(a), rad * Math.sin(a)]
  }
  for (let side = 0; side < 2; side++)
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + Math.PI * (i / 16 + side),
        b = a + 0.191
      for (let j = 0; j < 5; j++) {
        const k = j * 0.2,
          l = k + 0.197
        const p = [pt(a, k), pt(b, k), pt(b, l), pt(a, l)]
        tile(p, Math.sin(a * 4 + 0.7 * j) + 0.18, 0.89)
        face(c, p, grad(c, ...p[0], ...p[2], '#211415bc', '#55291852', '#63442451', '#120d1554'))
        if (j === 4) line(c, [p[2], p[3]], '#ffedb5', 1.7)
        if (i % 3 === 1) line(c, [p[0], p[3]], '#a5afc4bb', 1)
      }
    }
  glow(c, 325, -33, 149, '#f89836', 0.35)
  for (let i = 0; i < 14; i++) {
    const w = 12 - i * 0.59,
      x = -32 - i * (36 - i * 0.77),
      y = 2 + i * 2
    face(
      c,
      [
        [x - w, y],
        [x + w, y],
        [x + w, y + w],
        [x - w, y + w],
      ],
      grad(c, x, y, x, y + w, '#716d69', '#3c3c43', '#1c1926'),
      '#9d8c80',
      0.55
    )
    face(
      c,
      [
        [x - w, y],
        [x - w * 0.64, y - w * 0.6],
        [x + w * 1.36, y - w * 0.6],
        [x + w, y],
      ],
      '#78757a'
    )
    for (let k = 0; k < 34; k++) {
      c.fillStyle = k % 2 ? '#c1cbd540' : '#160e1261'
      c.fillRect(x + r() * 2 * w - w, y + r() * w, 1.12, 0.82)
    }
    face(
      c,
      [
        [x + w, y],
        [x + w * 1.36, y - w * 0.6],
        [x + w * 1.36, y + w * 0.4],
        [x + w, y + w],
      ],
      '#c9a67b'
    )
  }
  c.restore()
}

function combed(c: Ctx) {
  sky(c, [125, 111, 99], -0.28, 34)
  const r = seeded('Brushfield')
  c.save()
  c.translate(386, 185)
  c.rotate(-0.3)
  // The far side compresses into a single band. The near edge breaks up into grains.
  const pt = (a: number, R: number): Pt => [R * Math.cos(a), R * 0.37 * Math.sin(a)]
  for (let j = 0; j < 28; j++) {
    const rad = 354 + j * 12
    const arc = (R: number) => Array.from({ length: 101 }, (_, i) => pt((i * Math.PI) / 50, R))
    const base = arc(rad)
    const strength = 0.53 + 0.43 * r()
    c.globalAlpha = strength
    face(
      c,
      [...base, ...arc(rad + 8.4).reverse()],
      grad(c, -320, 0, 564, 0, '#2b2934', '#9b7462', '#62453a', '#92694c', '#423741')
    )
    line(c, base, grad(c, -450, 0, 520, 0, '#514445', '#bca18d', '#ffdfa7', '#ecad6a', '#9e8068'), 1.1)
    line(c, arc(rad + 2.2), '#b4936ca3', 0.5)
    for (let i = 0; i < 420; i++) {
      const a = r() * TAU,
        [x, y] = pt(a, rad + r() * 9.7)
      const s = 0.35 + r() ** 6 * (1.1 + Math.sin(a))
      c.fillStyle = ['#170e16b0', '#180e19c5', '#ebbe9987', '#ffdeb594'][i % 4]
      c.fillRect(x, y, s * 1.7, s)
    }
  }
  c.globalAlpha = 1
  for (let j = 0; j < 470; j++) {
    const a = r() * 2.73,
      [x, y] = pt(a, 351 + r() * 335),
      z = y + (r() - 0.5) * 52,
      s = 0.65 + r() ** 6 * 4.8
    face(
      c,
      [
        [x - s, z],
        [x - 0.4 * s, z - s * 0.6],
        [x + s, z - s * 0.8],
        [x + s * 0.84, z + s * 0.43],
        [x, z + s * 0.68],
      ],
      '#211e24'
    )
    line(
      c,
      [
        [x - s, z],
        [x - 0.4 * s, z - s * 0.6],
        [x + s, z - s * 0.8],
      ],
      '#d6b291',
      0.65
    )
  }
  star(c, 0, 0, 32, '#ffdf94')
  flare(c, 0, 0, 106, '#fff4c1')
  glow(c, 0, 128, 236, '#f9aa57', 0.34, 0.26)
  c.restore()
}
function weld(c: Ctx) {
  sky(c, [153, 66, 48], -0.4, 39)
  star(c, 396, 85, 16, '#ffb953')
  const r = seeded('Quiet Floor'),
    tile = glass(c, r, '#dc6331', '#ffecad')
  const pos = (t: number, h: number): Pt => {
    const a = t * 3.28 - 1.43,
      f = 1 + t * t * 10
    return [293 + 425 * Math.cos(a) + 322 * t + h * f * Math.cos(a), 175 + 242 * Math.sin(a) + 223 * t + h * f * Math.sin(a)]
  }
  for (const [h, color] of [
    [7, '#f759140a'],
    [4, '#e4661f18'],
    [1.2, '#fff1b0'],
  ] as const) {
    const edge = (k: number) => Array.from({ length: 81 }, (_, i) => pos(i / 80, k))
    face(c, [...edge(h), ...edge(-h).reverse()], color)
  }
  for (let i = 0; i < 116; i++) {
    const t = i / 116,
      u = t + 0.009
    const a = 0.68 + 1.9 * r(),
      b = 0.9 + 2.5 * r()
    for (const j of [-1, 1]) {
      const p = pos(t, a * j),
        q = pos(u, b * j)
      tile([pos(t, 0.14 * j), pos(u, 0.14 * j), q, p], r() * 0.93 - 1, 0.93)
      tile([p, q, pos(u, j * (b + 1.4 * r()))], r() * 1.9 - 1, 0.89)
      const embers = pos(t, 0.1 * j)
      line(c, [embers, pos(u, 0.1 * j)], '#ffe59a', 1.9 * t + 0.3)
      if (i % 4 === 0) glow(c, ...embers, 15 + t * 73, '#eb5212', 0.49)
      for (let k = 0; k < 10; k++) {
        const [x, y] = pos(t + r() * 0.01, (b + r() ** 3 * 12) * j)
        c.fillStyle = k % 3 ? '#91706798' : '#ffcf9da3'
        c.fillRect(x, y, (1 + r()) * t, r() * 2)
      }
    }
  }
  for (const t of [0.27, 0.61, 0.87]) flare(c, ...pos(t, 0), t * 12, '#ffb06e')
}
function terminus(c: Ctx) {
  sky(c, [66, 121, 174], -0.45, 108)
  star(c, 180, 371, 6, '#a7e7ff')
  const r = seeded('no exit'),
    tile = glass(c, r, '#aea5ed', '#facfff')
  c.save()
  c.translate(654, 262)
  c.rotate(0.44)
  glow(c, -8, 0, 302, '#325fff', 0.26, 0.71, -Math.PI / 2)
  // Distort a small copy of the distant dust and star field only inside the broken fold.
  const field = surface(280, 268)
  field.drawImage(c.canvas, 374, 0, 560, 536, 0, 0, 280, 268)
  c.save()
  c.rotate(-0.44)
  for (let y = -205; y < 205; y += 2) {
    const w = 180 * Math.sqrt(1 - (y / 205) ** 2),
      v = (y + 262) / 2
    const shift = 13 * noise(v / 9, 4.2) + 22 * noise(v / 44, 2.4)
    c.drawImage(field.canvas, 140 - w / 2 + shift, v, w, 1, -w, y, 2 * w, 2)
  }
  c.restore()
  const pt = (a: number, R: number): Pt => [R * 0.59 * Math.cos(a) + 17 * Math.sin(3 * a), R * Math.sin(a)]
  for (let j = 0; j < 1040; j++) {
    const a = r() * TAU,
      R = r() * 257
    const [x, y] = pt(a, R)
    const d = 0.005 + r() ** 4 * (0.11 - Math.abs(R - 143) / 1440)
    line(c, [[x, y], pt(a + d * 0.53, R + 1), pt(a + d, R)], j % 5 ? '#86bdfd80' : '#ecfaffb6', 0.35 + r() ** 3 * 1.18)
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.54 * r(),
      R = 118 + r() * 103
    let tip: Pt = pt(a, 60 + r() * 32)
    for (let j = 0; j < 7; j++) {
      const s = R * (0.32 + (j + 1) * 0.123),
        dir = a + r() * 0.22
      const q = pt(dir, s),
        p = pt(dir + r() * 0.42, s + r() * 25)
      tile([tip, q, p], r() * 2 - 1, 0.42 + r() * 0.54)
      line(c, [tip, q], '#b9efffa3', 1)
      tip = q
    }
    if (i % 2 === 0) flare(c, ...tip, 8, '#86baff')
  }
  for (let i = 0; i < 212; i++) {
    const a = TAU * r(),
      R = 150 + r() * 134
    tile([pt(a, R), pt(a + 0.004 + r() * 0.05, R + 6), pt(a + 0.019, R - r() ** 3 * 31)], r() * 2 - 1, 0.34 + r() * 0.5)
  }
  c.restore()
}
