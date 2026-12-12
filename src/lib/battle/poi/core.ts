import { type Ctx, type Pt, TAU, clamp, noise, surface, sky, line, glow, ellipse, flare, seeded, face } from './paint'

export function core(c: Ctx) {
  sky(c, [121, 55, 190], -0.44, 18)
  const r = seeded('nexus')
  c.save()
  c.translate(704, 268)
  c.rotate(0.31)
  c.scale(0.97, 0.97)
  glow(c, 0, 0, 343, '#6b22b9', 0.61, 1.38)
  glow(c, 0, 0, 267, '#166ec2', 0.58, 0.48, -0.88)
  // Slits in space. Long discontinuous seams with narrow luminous edges.
  for (let i = 0; i < 7; i++) {
    c.save()
    c.rotate((i / 7) * TAU + 0.25)
    let last: Pt = [34, 0]
    for (let j = 0; j < 8; j++) {
      const next: Pt = [last[0] + 20 + r() * 46, last[1] + (r() - 0.48) * 58]
      const h = 2 + r() * 6
      c.globalAlpha = 0.92 - j * 0.11
      face(c, [last, next, [last[0] + 9, last[1] + h * 2]], '#ad64ff33')
      line(c, [last, next], '#713bda77', 3)
      line(c, [last, next], j % 3 ? '#9b7af6' : '#f7d5ff', 0.88)
      if (r() < 0.56) line(c, [last, [last[0] + 37, last[1] - h * 4], [last[0] + 46, last[1] - h * 4.4]], '#bf87f58c', 0.7)
      glow(c, ...next, 24, '#8350ff', 0.42)
      last = next
    }
    c.restore()
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 67)
  ;['#0b0a27', '#090720', '#170932', '#381279', '#902cff', '#20085212'].forEach((v, i) => g.addColorStop(i / 5, v))
  ellipse(c, 0, 0, 67, 67, g)
  for (let i = 0; i < 22; i++) {
    const a = r() * TAU,
      rad = 32 + r() * 25
    c.strokeStyle = i % 3 ? '#d281ff94' : '#78fcff'
    c.lineWidth = 0.4 + r() * 1.3
    c.beginPath()
    c.ellipse(0, 0, rad * 0.72, rad * 1.11, 0.19, a, a + 0.2 + r() * 2.5)
    c.stroke()
  }
  glow(c, 0, 0, 65, '#741def', 0.45)
  glow(c, 0, 0, 21, '#269fff', 1, 3, 0.25)
  flare(c, 0, 0, 19, '#9aecff')
  quartz(c, coreShell)
  glow(c, 0, 0, 87, '#2a64ff', 0.33)
  glow(c, 0, 0, 45, '#00e6f9', 0.25)
  for (let i = 0; i < 150; i++) {
    const a = r() * TAU,
      dist = 55 + r() * 204
    const x = Math.cos(a) * dist,
      y = Math.sin(a) * dist
    const s = r() ** 6 * 1.8 + 0.2
    c.fillStyle = i % 3 ? '#db95ffbd' : '#68e4ffa1'
    c.fillRect(x, y, s, s)
  }
  c.restore()
}

function coreShell(branch: Branch) {
  // Deep indigo recesses, split around the central fracture.
  branch(30, 1, [-185, -10, 2], [-128, -19, 33], [-76, -56, 53], [-6, -92, 48], [17, -151, 28], [18, -186, 2])
  branch(30, 1, [88, -151, 1], [83, -103, 29], [76, -44, 49], [88, 26, 49], [69, 83, 41], [8, 145, 30], [-14, 214, 1])
  branch(30, 1, [-140, -56, 1], [-117, 12, 40], [-70, 67, 51], [-28, 91, 56], [44, 84, 45], [127, 43, 29], [188, 58, 1])
  branch(39, 1, [-53, -154, 1], [-46, -108, 34], [12, -74, 32], [80, -45, 31], [147, 11, 21], [193, -11, 1])
  // Crown. The exposed ridges wind around cavities in the softer tissue.
  branch(70, 2, [-159, -54, 1], [-127, -45, 12], [-67, -93, 21], [-15, -119, 15], [12, -175, 14], [-4, -235, 2])
  branch(72, 2, [-134, 47, 2], [-156, -5, 16], [-115, -40, 23], [-63, -46, 15], [-23, -71, 14], [1, -142, 5])
  branch(74, 2, [-131, -27, 2], [-61, -69, 13], [-37, -106, 12], [-54, -149, 9], [-45, -186, 1])
  branch(85, 2, [-66, -63, 1], [-45, -93, 8], [-17, -120, 12], [-16, -158, 10], [-6, -184, 2])
  branch(65, 2, [-21, -63, 2], [17, -89, 21], [44, -157, 18], [24, -197, 11], [8, -242, 2])
  branch(62, 2, [54, -154, 2], [79, -111, 14], [79, -53, 21], [129, -13, 12], [180, -28, 2])
  branch(84, 2, [5, -62, 1], [50, -94, 13], [74, -124, 18], [83, -178, 10], [75, -203, 2])
  branch(70, 2, [116, -115, 2], [106, -72, 17], [124, -13, 15], [164, 13, 10], [201, -4, 1])
  branch(74, 2, [90, -69, 2], [107, -27, 9], [139, 12, 15], [190, 35, 8], [201, 58, 2])
  // Swept lower shell and ventral keel.
  branch(66, 2, [-205, 18, 2], [-162, 24, 13], [-132, 57, 16], [-70, 92, 19], [-34, 135, 15], [-54, 190, 2])
  branch(72, 2, [-175, 62, 1], [-117, 89, 10], [-51, 95, 17], [-7, 119, 21], [10, 169, 17], [-14, 233, 2])
  branch(73, 2, [-64, 88, 1], [-46, 118, 10], [-19, 146, 16], [-19, 189, 11], [-38, 213, 1])
  branch(60, 2, [11, 235, 2], [46, 185, 11], [51, 124, 16], [79, 96, 20], [145, 68, 12], [181, 92, 1])
  branch(75, 2, [58, 155, 2], [73, 104, 13], [110, 81, 17], [148, 44, 14], [177, 40, 2])
  branch(79, 2, [-8, 142, 2], [54, 95, 13], [105, 73, 10], [120, 39, 16], [105, -20, 1])
  // Inward curling lips, with a thin gap for the luminous city underneath.
  branch(93, 2, [-168, 24, 2], [-132, -6, 9], [-110, -37, 15], [-82, -44, 8])
  branch(81, 2, [-92, -5, 1], [-61, -12, 8], [-44, -37, 11], [-15, -57, 9], [36, -55, 16], [64, -25, 9], [80, -17, 2])
  branch(72, 2, [-138, -6, 2], [-80, 22, 17], [-46, 66, 13], [13, 73, 18], [69, 54, 17], [100, 16, 1])
  branch(97, 2, [-69, 62, 1], [-37, 43, 9], [8, 45, 8], [45, 21, 10], [68, -39, 11], [60, -76, 2])
  branch(85, 2, [-15, 82, 3], [-48, 63, 11], [-52, 19, 13], [-64, -10, 6], [-115, -27, 1])
  branch(87, 2, [68, 58, 1], [83, 27, 10], [113, 9, 14], [148, 18, 6], [170, 17, 1])
  branch(86, 2, [-117, 50, 1], [-86, 41, 8], [-61, 63, 13], [-21, 91, 6], [-6, 136, 1])
  // Thin branching lips interrupt the thicker shell and fold back into it.
  branch(92, 2, [-134, -36, 2], [-99, -72, 6], [-65, -83, 9], [-29, -112, 4], [-27, -130, 1])
  branch(94, 2, [-94, -64, 1], [-61, -60, 9], [-32, -72, 7], [-12, -104, 1])
  branch(91, 2, [-98, -44, 2], [-117, -74, 5], [-89, -103, 9], [-72, -148, 1])
  branch(86, 2, [-12, -118, 9], [3, -140, 12], [-5, -176, 6], [-29, -197, 1])
  branch(89, 2, [21, -194, 1], [24, -162, 7], [13, -128, 13], [-8, -111, 1])
  branch(81, 2, [41, -99, 1], [78, -77, 5], [98, -105, 10], [93, -135, 2])
  branch(88, 2, [96, -92, 2], [132, -63, 5], [119, -36, 10], [132, -20, 1])
  branch(86, 2, [65, -44, 3], [88, -50, 5], [99, -39, 7], [122, -26, 1])
  branch(92, 2, [100, 9, 5], [119, 34, 6], [158, 32, 9], [181, 18, 1])
  branch(83, 2, [163, 85, 1], [138, 65, 5], [109, 62, 8], [67, 74, 2])
  branch(88, 2, [38, 168, 1], [68, 141, 6], [72, 115, 13], [108, 89, 2])
  branch(80, 2, [-56, 106, 2], [-75, 120, 7], [-62, 143, 6], [-85, 165, 1])
  branch(84, 2, [-19, 188, 1], [-3, 165, 6], [-29, 113, 8], [-43, 99, 2])
  branch(80, 2, [-171, 55, 1], [-143, 42, 4], [-120, 70, 6], [-94, 88, 1])
  branch(92, 2, [-155, 4, 8], [-129, 5, 5], [-86, 22, 8], [-61, 55, 1])
  branch(85, 2, [-115, 16, 1], [-142, 18, 6], [-172, -3, 6], [-194, -1, 1])
}

// Overlapping growths share a height field. Shade the visible shell once, at backdrop size.
export type Bud = [number, number, number]
export type Branch = (z: number, mat: number, ...points: Bud[]) => void
export function quartz(c: Ctx, grow: (branch: Branch) => void) {
  const W = 456,
    H = 528,
    X = W / 2,
    Y = H / 2
  const depth = new Float32Array(W * H)
  const skin = new Uint8Array(W * H)
  // Smooth each branch through its knots. Radius and elevation give each fold a round profile.
  function branch(z: number, mat: number, ...points: Bud[]) {
    for (let j = 0; j < points.length - 1; j++) {
      const a = points[j - 1] || points[j],
        b = points[j],
        d = points[j + 1],
        e = points[j + 2] || d
      const n = Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / Math.max(1, Math.min(b[2], d[2]) * 0.16))
      for (let k = 0; k <= n; k++) {
        const t = k / n
        const smooth = (l: number) =>
          b[l] + 0.5 * t * (d[l] - a[l] + t * (2 * a[l] - 5 * b[l] + 4 * d[l] - e[l] + t * (3 * (b[l] - d[l]) + e[l] - a[l])))
        const x = X + smooth(0),
          y = Y + smooth(1)
        const r = Math.max(0.3, smooth(2) * (mat === 1 ? 0.88 : 0.84 + noise(x * 0.038, y * 0.048) * 0.32))
        const rs = r * r,
          lift = z + Math.min(0, 3 * (r - 4))
        for (let v = Math.ceil(y - r); v < y + r; v++) {
          const q = rs - (v - y) * (v - y),
            dx = Math.sqrt(q)
          for (let u = Math.ceil(x - dx); u < x + dx; u++) {
            const l = v * W + u,
              h = lift + Math.sqrt(q - (u - x) * (u - x))
            if (h > depth[l]) {
              depth[l] = h
              skin[l] = mat
            }
          }
        }
      }
    }
  }
  grow(branch)
  const tile = surface(W, H),
    im = tile.createImageData(W, H),
    d = im.data
  const r = seeded('glass')
  for (let v = 1; v < H - 1; v++)
    for (let u = 1; u < W - 1; u++) {
      const l = v * W + u,
        i = l * 4,
        h = depth[l]
      if (!h) continue
      const x = u - X,
        y = v - Y
      const grain = r() - 0.5,
        stone = noise(x * 0.09 + y * 0.02, y * 0.09) + 0.4 * noise(x * 0.26, y * 0.26) + grain * 0.21
      const dx = (depth[l - 1] - depth[l + 1]) * 0.5 + stone * 0.23,
        dy = (depth[l - W] - depth[l + W]) * 0.5 + grain * 0.17
      const nz = 1 / Math.sqrt(dx * dx + dy * dy + 1),
        nx = dx * nz,
        ny = dy * nz
      const back = skin[l] === 1
      const key = clamp(-0.43 * nx - 0.84 * ny + 0.27 * nz + 0.05)
      const shine = clamp(-0.265 * nx - 0.58 * ny + 0.78 * nz) ** 36
      const sunset = clamp(0.94 * nx - 0.31 * ny + 0.15 * nz) ** 4 * clamp(0.7 + x * 0.006)
      const edge = clamp(1 - nz) ** 2
      const aqua = clamp((nx * x + ny * y) * -0.014) * (0.55 + stone * 0.65)
      const lum = key * (1 + stone * 0.45)
      const pearly = back ? 0.22 : clamp(0.75 - y * 0.00145 - x * 0.0006 + stone * 0.2)
      const fill = clamp(nz * 0.31 + stone * 0.33 + 0.12)
      const shineK = shine * (0.67 + stone * 0.8)
      const occlude = depth[l - W * 7 - 3] > h + 6 ? 0.54 : depth[l - W * 16 - 8] > h + 15 ? 0.74 : 1
      const f = pearly * occlude
      const mottled = noise(u * 0.037 + y * 0.014, v * 0.042 + stone * 0.17)
      const trace = Math.abs(mottled + 0.02 * stone)
      const veins = (back ? 1 : 0.095) * (clamp(1 - trace * 12) ** 2 + clamp(1 - trace * 4) * 0.38)
      const subsurface = back ? 0 : clamp((17 - Math.abs(h - 87)) / 19) * (0.5 + 0.5 * stone)
      const gleam = clamp(0.51 * ny + 0.4 * nx + 0.795 * nz) ** 18 * (0.6 + stone)
      const glint = clamp(0.95 * nx + 0.3 * nz) ** 16 * (1 + stone)
      d[i] =
        9 + (21 + fill * 88 + lum * 122 + shineK * 118 + sunset * 235 + edge * 72) * f + veins * 14 + glint * 60 + subsurface * 17
      d[i + 1] =
        10 +
        (11 + fill * 55 + lum * 115 + shineK * 124 + sunset * 112 + edge * 76) * f +
        aqua * 53 +
        veins * 174 +
        subsurface * 16 +
        gleam * 36 +
        glint * 32
      d[i + 2] =
        31 +
        (43 + fill * 101 + lum * 103 + shineK * 126 + sunset * 71 + edge * 86) * f +
        aqua * 62 +
        veins * 176 +
        subsurface * 48 +
        gleam * 76 +
        glint * 51
      d[i + 3] = 255 * clamp(h * 0.05)
    }
  tile.putImageData(im, 0, 0)
  c.drawImage(tile.canvas, -X, -Y)
  glow(c, -94, -89, 91, '#bb6dec', 0.19)
  glow(c, 92, -74, 102, '#ef867a', 0.16)
  glow(c, -52, 86, 106, '#642dea', 0.26)
  // Tiny colonies of light follow the fissures in the shadowed membrane.
  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(r() * W),
      y = Math.floor(r() * H)
    if (skin[y * W + x] !== 1) continue
    const u = x - X,
      v = y - Y
    c.fillStyle = r() > 0.2 ? '#67deffa9' : '#ffd9ffdb'
    c.fillRect(u, v, 0.5 + r() * 1.2, 0.5 + r() * 0.9)
    if (r() > 0.92) {
      const big = r() > 0.71,
        rad = big ? 2.9 : 1.25
      glow(c, u, v, rad * 5, '#06b8ff', 0.63)
      ellipse(c, u, v, rad, rad * 1.45, big ? '#2dbdd1' : '#aaffff', 0.42)
      ellipse(c, u - 0.4, v - 1, rad * 0.6, rad * 0.75, '#bdfffb', 0.42)
    }
  }
}
