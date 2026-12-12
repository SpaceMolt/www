import { type Ctx, type Pt, TAU, clamp, ellipse, face, fb, flare, glow, grad, line, seeded, sky, surface } from './paint'

const ochre = '#d99332',
  teal = '#39868e',
  iron = '#5a6574',
  clay = '#a54f36',
  ivory = '#c8bca0'
const black = '#353841',
  scarlet = '#9e3331',
  brass = '#b58441',
  bronze = '#895b43',
  moss = '#788769'
const colors = [ochre, clay, iron, ivory, teal, moss, bronze]
const red = '#ff4536',
  blue = '#58deff',
  amber = '#ffad4c'
const tint = (col: string, t: number) => {
  const n = parseInt(col.slice(1), 16)
  const light = (x: number) => Math.min(255, Math.round((x & 255) * t))
  return 'rgb(' + light(n >> 16) + ',' + light(n >> 8) + ',' + light(n) + ')'
}
const jaws = [-1, 1]
const strongholds = [
  'korr_fortress',
  'crix_stronghold',
  'kael_arsenal',
  'thane_keep',
  'voss_redoubt',
  'mera_sanctum',
  'dross_citadel',
  'sable_port',
  'nyx_nexus',
]

function station(c: Ctx, id: string) {
  const random = seeded(id)
  const pick = (p = colors) => p[Math.floor(random() * p.length)]
  const old = id === 'old_survey_station'
  const pirate = strongholds.includes(id)
  const lamp = pirate ? red : amber
  const trim = pirate ? '#7b8192' : '#ecd9b8'
  const dust = pirate ? [111, 56, 63] : [98, 106, 131]
  const scale: Record<string, number> = {
    first_step_memorial_station: 0.85,
    old_survey_station: 1.21,
    void_gate_outpost: 1.08,
    dross_citadel: 1.13,
    nyx_nexus: 1.13,
    starfall_salvage_station: 0.94,
    crix_stronghold: 1.02,
  }
  const angle: Record<string, number> = {
    deep_range_outpost: -0.33,
    unknown_edge_waystation: 0.16,
    void_gate_outpost: -0.42,
    old_survey_station: 0.61,
    mobile_capital: -0.13,
    ramens_rest: -0.21,
    crix_stronghold: -0.13,
    kael_arsenal: 0.24,
    voss_redoubt: -0.23,
    dross_citadel: -0.31,
    nyx_nexus: 0.31,
  }
  function scene(color = dust) {
    sky(c, color, random() - 0.55, random() * 50)
    glow(c, 673, 252, 319, pirate ? '#753339' : '#4365a2', 0.27)
    c.save()
    c.translate(675, 277)
    c.rotate(angle[id] ?? -0.06)
    c.scale(scale[id] ?? 1, scale[id] ?? 1)
  }
  // Oblique view of a dock plane. X runs down the quay and positive Z rises toward the viewer.
  const p = (x: number, y: number, z: number): Pt => [x * 0.888 - y * 0.46, x * 0.222 + y * 0.425 - z * 0.876]
  function deck(x: number, y: number, z: number, w: number, d: number, h: number, paint: string, cut = 4, lit = false, yaw = 0) {
    const a = w * 0.5,
      b = d * 0.5,
      k = Math.min(cut, a * 0.95, b * 0.95),
      cs = Math.cos(yaw),
      sn = Math.sin(yaw)
    const at = (u: number, v: number, t: number) => p(x + cs * u - sn * v, y + sn * u + cs * v, t + z)
    const corners: Pt[] = [
      [-a + k, -b],
      [a - k, -b],
      [a, -b + k],
      [a, b - k],
      [a - k, b],
      [-a + k, b],
      [-a, b - k],
      [-a, -b + k],
    ]
    const top = corners.map(([u, v]) => at(u, v, h))
    const bottom = corners.map(([u, v]) => at(u, v, 0))
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8,
        [x0, y0] = top[i],
        [x1, y1] = top[j],
        u = x1 - x0,
        v = y1 - y0
      if (u >= -0.05) continue
      const point = (s: number, t: number): Pt => [x0 + u * s, y0 + v * s + h * 0.876 * t]
      const light = 0.65 - (v / Math.hypot(u, v)) * 0.43
      face(
        c,
        [bottom[i], bottom[j], top[j], top[i]],
        grad(c, x0, y0, x0, y0 + 0.85 * h, tint(paint, light), tint(paint, 0.35 * light), '#121622', tint(paint, 0.58 * light)),
        '#060a0e',
        0.65
      )
      const n = Math.ceil(-u / 12)
      if (h > 10 && u < -7) {
        line(c, [point(0, 0.88), point(1, 0.88)], '#8f9bab8a', 0.85)
        for (let f = 1; f < n; f++) {
          line(c, [point(f / n, 0.04), point(f / n, 0.94)], '#040912d6', 1.4)
          line(c, [point(f / n - 0.017, 0.06), point(f / n - 0.017, 0.83)], '#c2d9dc80', 0.61)
        }
        for (let j = 0; j < -u * h * 0.015; j++) {
          const t = 0.09 + random() * 0.75,
            s = random() * 0.9
          line(
            c,
            [point(s, t), point(Math.min(1, s + (random() * 6) / -u), t)],
            j % 3 ? '#03081677' : '#fff9d840',
            0.6 + random()
          )
        }
      }
      if (lit && !old && h > 7) {
        const count = Math.floor(-u / 4)
        for (let f = 0; f < count; f++)
          if (random() > 0.21) {
            const [q, r] = point((f + 0.5) / count, 0.54)
            c.fillStyle = random() < 0.45 ? lamp : pirate ? '#ffc397' : '#e2faff'
            c.fillRect(q - 1, r - 1, 2, 1.4)
            if (h > 21 && f % 4) c.fillRect(q - 1, r - h * 0.19, 2, 1)
          }
      }
    }
    face(c, top, grad(c, ...top[7], ...top[3], tint(paint, 1.53), paint, tint(paint, 0.54)), '#07101d', 0.85)
    if (w > 14 && d > 12) {
      const slats = Math.floor(w / 16)
      for (let i = 1; i < slats; i++) {
        const f = -a + (w * i) / slats
        line(c, [at(f, -b + 1, h), at(f, b - 1, h)], '#111926ad', 0.86)
        line(c, [at(f + 1, -b + 1, h), at(f + 1, b - 1, h)], '#fff9de45', 0.7)
      }
      if (w > 45 && d > 24) {
        for (let j = 0; j < Math.min(w * d * 0.0018, 22); j++) {
          const x = (random() - 0.5) * (w - 2 * k - 8),
            y = (random() - 0.5) * (d - 2 * k - 6),
            ww = 3 + random() * 6
          face(
            c,
            [at(x, y, h), at(x + ww, y, h), at(x + ww, y + 4, h), at(x, y + 4, h)],
            j % 3 ? '#1b273474' : '#f2e4c880',
            '#121824a6',
            0.7
          )
        }
      }
      for (let j = 0; j < Math.min(115, w * d * 0.028); j++) {
        const r = (random() - 0.5) * (w - 5),
          s = (random() - 0.5) * (d - 3)
        if (Math.abs(r) + Math.abs(s) > a + b - k - 4) continue
        line(c, [at(r, s, h), at(r + random() * 4, s, h)], j % 3 ? '#1d11124d' : '#ffecca63', random() * 1.7 + 0.3)
      }
    }
    line(c, [top[6], top[7], top[0], top[1]], '#f9e3c4b5', 0.95)
    line(c, [top[2], top[3], top[4], top[5]], '#d8e5fb70', 0.68)
  }
  function bay(x: number, y: number, z: number, w: number, h: number, col: string) {
    const pt = (u: number, v: number) => p(x + u, y, z + v)
    const panel = (a: number, b: number, k: number): Pt[] => [
      pt(-a, 0),
      pt(-a, b - k),
      pt(-a + k, b),
      pt(a - k, b),
      pt(a, b - k),
      pt(a, 0),
    ]
    face(c, panel(w / 2, h, 6), '#14171d', trim, 1.5)
    face(c, panel(w * 0.45, h - 3, 5), grad(c, ...pt(0, 0), ...pt(0, h), '#454451', '#020a11', '#030616'), '#5a6166', 1.1)
    line(c, panel(w * 0.42, h - 6, 4), col, 1.1)
    for (const side of jaws) {
      for (let f = 0; f < 4; f++) {
        const u = side * w * 0.37,
          v = h * (0.12 + 0.12 * f)
        line(c, [pt(u, v), pt(u * 0.91, v)], col, 1.6)
      }
      glow(c, ...pt(side * w * 0.37, h * 0.45), h * 0.62, col, 0.55)
    }
    line(c, [pt(-w * 0.29, h * 0.32), pt(w * 0.29, h * 0.32)], '#585660', 1.2)
    for (let j = -4; j <= 4; j++) line(c, [pt(j * w * 0.047, 0), pt(j * w * 0.067, h * 0.27)], '#eaf2f966', 0.66)
    for (let j = 0; j < 4; j++) flare(c, ...pt((j / 3 - 0.5) * w * 0.58, h - 3), 3.8, col)
  }
  function pipe(a: Pt, b: Pt, w: number, col = iron) {
    line(c, [a, b], '#0b101b', w + 2)
    line(c, [a, b], col, w)
    line(
      c,
      [
        [a[0] - w * 0.22, a[1] - w * 0.22],
        [b[0] - w * 0.22, b[1] - w * 0.22],
      ],
      '#ffebce91',
      Math.max(0.48, w * 0.16)
    )
  }
  function truss(a: Pt, b: Pt, w: number, col = iron) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1,
      n = Math.ceil(l / Math.max(w * 0.74, 7))
    const at = (u: number, v: number): Pt => [a[0] + dx * u + (w * v * dy) / l, a[1] + dy * u - (w * v * dx) / l]
    for (let i = 0; i < n; i++) {
      pipe(at(i / n, i % 2 ? -0.5 : 0.5), at((i + 1) / n, i % 2 ? 0.5 : -0.5), 2, col)
      if (!(i % 3)) pipe(at(i / n, 0.5), at(i / n, -0.5), 1.3)
    }
    for (const s of [-0.5, 0.5]) pipe(at(0, s), at(1, s), 3, col)
  }
  function cable(a: Pt, b: Pt, sag: number, lit = false) {
    const path = Array.from({ length: 25 }, (_, i): Pt => [
      a[0] + ((b[0] - a[0]) * i) / 24,
      a[1] + ((b[1] - a[1]) * i) / 24 + Math.sin((i * Math.PI) / 24) * sag,
    ])
    line(c, path, '#0a111c', 2.6)
    line(c, path, '#858993', 0.75)
    if (lit) for (let i = 1; i < 24; i += 2) flare(c, ...path[i], 3.5, i % 4 === 1 ? amber : blue)
  }
  function mast(x: number, y: number, z: number, h: number, col = red) {
    const root = p(x, y, z),
      tip = p(x, y, z + h)
    truss(root, p(x, y, z + h * 0.61), h * 0.115, iron)
    pipe(root, tip, 1.35)
    for (let i = 1; i <= 3; i++) {
      const w = 12 - i * 2
      line(c, [p(x - w, y, z + h * (0.38 + i * 0.13)), p(x + w, y, z + h * (0.38 + i * 0.13))], trim, 1.2)
    }
    if (!old) flare(c, ...tip, 6, col)
  }
  function tank(x: number, y: number, z: number, r: number, h: number, col = ivory) {
    const [u, v] = p(x, y, z + h),
      l = h * 0.876
    const wash = grad(c, u - r, 0, u + r, 0, tint(col, 0.6), tint(col, 1.5), col, tint(col, 0.3), '#101424', tint(col, 0.55))
    ellipse(c, u, v + l, r, r * 0.47, wash)
    c.fillStyle = wash
    c.fillRect(u - r, v, 2 * r, l)
    for (const f of [0.11, 0.16, 0.53, 0.84, 0.88]) {
      c.beginPath()
      c.ellipse(u, v + f * l, r + 0.8, r * 0.47, 0, 0, Math.PI)
      c.lineWidth = 1.8
      c.strokeStyle = f === 0.53 ? '#863929' : '#151b26a8'
      c.stroke()
    }
    ellipse(c, u, v, r, r * 0.47, grad(c, u - r, v - r * 0.5, u + r, v + r * 0.5, '#fff1d5', col, '#303443'))
    ellipse(c, u, v - 2, r * 0.34, r * 0.16, '#29303b')
    ellipse(c, u, v - 3, r * 0.29, r * 0.14, col)
  }
  function tower(x: number, y: number, z: number, r: number, h: number, col = iron) {
    deck(x, y, z, 2 * r, r * 1.8, h * 0.62, col, r * 0.45, true)
    deck(x, y, z + 0.62 * h, 2.14 * r, 1.94 * r, h * 0.13, black, r * 0.56, true)
    deck(x, y, z + 0.75 * h, 1.8 * r, 1.73 * r, h * 0.25, col, r * 0.47, true)
    deck(x, y, z + h, 1.14 * r, 1.2 * r, h * 0.12, black, r * 0.3)
    mast(x, y, z + h * 1.12, r * 1.25)
    if (r > 18) mast(x - r * 0.55, y + r * 0.3, z + h, r * 0.76, blue)
  }
  function dish(x: number, y: number, z: number, r: number, a: number) {
    c.save()
    c.translate(...p(x, y, z))
    c.rotate(a)
    pipe([0, 0], [0, -r * 0.67], r * 0.22)
    c.beginPath()
    c.moveTo(-r, -0.88 * r)
    c.quadraticCurveTo(0, 0.1 * r, r, -0.88 * r)
    c.fillStyle = grad(c, -r, 0, r, 0, '#e9cc95', '#887d72', '#1d2132')
    c.fill()
    c.translate(0, -r * 0.88)
    ellipse(c, 0, 0, r, r * 0.41, '#e3d7be')
    ellipse(c, 0, 0, r - 2, r * 0.41 - 1, grad(c, -r, 0, r, 0, '#33313d', '#5c626b', '#d9cbb1'))
    for (let i = 0; i < 16; i++)
      line(
        c,
        [
          [0, 0],
          [r * Math.cos((TAU * i) / 16), r * 0.41 * Math.sin((TAU * i) / 16)],
        ],
        '#080b1766',
        0.9
      )
    line(
      c,
      [
        [-r * 0.76, 0],
        [0, -r * 0.85],
        [r * 0.76, 0],
      ],
      '#15172a',
      1.9
    )
    pipe([0, 0], [0, -r * 0.84], 2)
    if (!old) flare(c, 0, -r * 0.85, 6.3, blue)
    c.restore()
  }
  function shuttle(x: number, y: number, a: number, s: number, col = ivory) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(s, s)
    face(
      c,
      [
        [-17, 5],
        [-8, -5],
        [15, -6],
        [24, -1],
        [13, 4],
      ],
      '#242e45',
      '#8590a0'
    )
    face(
      c,
      [
        [-20, -3],
        [3, -6],
        [19, -4],
        [12, 0],
        [-15, 1],
      ],
      col
    )
    line(
      c,
      [
        [-7, -2],
        [5, -3],
      ],
      '#1f2538',
      1.4
    )
    for (const t of [-1, 4]) glow(c, -18, t, 21, blue, 0.71, 0.13)
    c.restore()
  }
  // A planet or sun beyond the station. Only shade the visible rectangle at half resolution.
  function world(x: number, y: number, r: number, color: number[], sun = false) {
    const hex = '#' + color.map((v) => v.toString(16).padStart(2, '0')).join('')
    glow(c, x, y, r * 1.67, hex, 0.66)
    const halo = c.createRadialGradient(x, y, r - 1, x, y, r * 1.15)
    halo.addColorStop(0, hex + 'ba')
    halo.addColorStop(0.21, hex + '47')
    halo.addColorStop(1, hex + '00')
    ellipse(c, x, y, r * 1.15, r * 1.15, halo)
    const a = Math.max(0, x - r),
      b = Math.max(0, y - r),
      w = Math.ceil((Math.min(960, x + r) - a) / 2),
      h = Math.ceil((Math.min(540, y + r) - b) / 2)
    const tile = surface(w, h),
      im = tile.createImageData(w, h),
      d = im.data
    for (let j = 0, i = 0; j < h; j++)
      for (let k = 0; k < w; k++, i += 4) {
        const u = (a + k * 2 - x) / r,
          v = (b + j * 2 - y) / r,
          q = 1 - u * u - v * v
        if (q <= 0) continue
        const z = Math.sqrt(q),
          day = clamp(-u * 0.62 - v * 0.73 + z * 0.1),
          n = fb(u * 8 + z * 3, v * 12 + z * 9)
        const lum = sun ? 0.65 + z * 0.35 + n * 0.3 : day * (0.65 + n * 0.64)
        const edge = (1 - z) ** 3 * (sun ? 0.26 : day * 0.65)
        d[i] = 5 + lum * color[0] + edge * 255
        d[i + 1] = 8 + lum * color[1] + edge * 180
        d[i + 2] = 17 + lum * color[2] + edge * 122
        d[i + 3] = clamp(q * r * 0.45) * 255
      }
    tile.putImageData(im, 0, 0)
    c.drawImage(tile.canvas, a, b, w * 2, h * 2)
  }
  function rock(x: number, y: number, r: number) {
    c.save()
    c.translate(x, y)
    // Shape the large rocks from a rough height map. A few flat faces suffice for belt debris.
    if (r > 48) {
      const side = Math.ceil(r * 1.63),
        tile = surface(side, side),
        im = tile.createImageData(side, side)
      const shift = random() * 60,
        level = new Float32Array(side * side)
      for (let j = 0, i = 0; j < side; j++)
        for (let k = 0; k < side; k++, i++) {
          const u = ((k - side * 0.5) * 2.39) / side,
            v = ((j - side * 0.5) * 2.39) / side
          const n = fb(shift + u * 3, v * 2.4),
            q = 0.91 - u * u - v * v * 1.21 + n * 0.91
          if (q > 0) level[i] = Math.sqrt(q) + n * 0.26 + fb(u * 14, v * 12 + shift) * 0.11
        }
      const d = im.data
      for (let i = side; i < level.length - side; i++) {
        const h = level[i]
        if (h <= 0) continue
        const slope = (2 * h - level[i - 1] - level[i - side]) * side
        const sun = clamp(1.23 - (((i % side) + i / side) * 0.71) / side)
        const bright = clamp(0.21 + Math.atan(slope * 0.096) * 0.46 + random() * 0.19 + sun * 0.31) * (0.21 + sun)
        const edge = clamp(1 - h * 2.1),
          t = bright * (pirate ? 0.65 : 1)
        d[i * 4] = 16 + t * 137 + edge * 24
        d[i * 4 + 1] = 15 + t * 118 + edge * 35
        d[i * 4 + 2] = 23 + t * 110 + edge * 47
        d[i * 4 + 3] = 255
      }
      tile.putImageData(im, 0, 0)
      c.drawImage(tile.canvas, -r * 1.19, -r * 1.19, r * 2.38, r * 2.38)
      c.restore()
      return
    }
    const n = 8
    let last = Array.from({ length: n }, (): Pt => [-r * 0.14, -r * 0.18])
    const rings = 2
    for (let j = 1; j <= rings; j++) {
      const next = last.map((_, i): Pt => {
        const t = (TAU * (i + 0.27 * (j % 2) + random() * 0.46)) / n,
          rr = ((j + random() * 0.57) / rings) * r
        return [Math.cos(t) * rr, Math.sin(t) * rr * 0.9]
      })
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n
        const lum = 0.61 - ((next[i][0] + next[i][1]) * 0.45) / r + random() * 0.37
        face(c, [last[i], next[i], next[k]], tint('#827570', lum), '#241c212e', 0.7)
        face(c, [last[i], next[k], last[k]], tint('#68616a', lum * 0.92), '#110f1d45', 0.6)
        if (j === rings) line(c, [next[i], next[k]], tint('#d1c6bd', lum), 0.76)
      }
      last = next
    }
    c.restore()
  }
  function belt() {
    for (let i = 0; i < 137; i++) {
      const x = random() * 1100 - 590,
        y = -x * 0.48 + (random() - 0.5) * 176
      rock(x, y, 0.65 + random() ** 5 * 13)
    }
  }
  function run(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      deck(x + i * 34, y, z, 33, 22, 18, pick(), 1)
      if (random() > 0.39) deck(x + i * 34, y, z + 18, 32, 21, 13, pick(), 1)
    }
  }

  function ring(
    r: number,
    z: number,
    h: number,
    n: number,
    from: number,
    to: number,
    paints: string[],
    thick = 48,
    neon = false
  ) {
    for (let j = from; j < to; j++) {
      const a = (j * TAU) / n - 0.48,
        cs = Math.cos(a),
        sn = Math.sin(a),
        x = cs * r,
        y = sn * r
      const u = (TAU * r) / n
      deck(x, y, z, thick, u * 0.99, h, paints[j % paints.length], 5, true, a)
      deck(x, y, z + h, thick * 0.83, u * 0.86, 5, iron, 4, false, a)
      if (neon) {
        const lamp = pick(['#ff5987', '#4ce8ff', '#ffc450'])
        for (const dir of [1, -1]) {
          const f = r + dir * thick * 0.5
          const ends = (v: number) => p(cs * f - sn * v, sn * f + cs * v, z + h * 0.77)
          line(c, [ends(-u * 0.4), ends(u * 0.4)], lamp, 2)
          glow(c, ...ends(0), u * 0.68, lamp, 0.62)
        }
      }
      if (j % 3 === 0) deck(x, y, z + h + 5, thick * 0.47, u * 0.42, 9, paints[(j + 1) % paints.length], 3, true, a)
    }
  }
  function wreck(x: number, y: number, z: number, a: number, length: number, col: string, engine: boolean) {
    const point = (d: number, v = 0): Pt => [x + Math.cos(a) * d - Math.sin(a) * v, y + Math.sin(a) * d + Math.cos(a) * v]
    deck(x, y, z, length, 52, 37, col, 17, true, a)
    for (let i = -2; i <= 2; i++) {
      const l = (i * length) / 5
      deck(...point(l), z + 37, length * 0.185, 44 - 10 * Math.abs(i), 8, i === -2 ? iron : col, 4, false, a)
    }
    for (const k of jaws) {
      deck(...point(12, k * 31), z + 8, length * 0.52, 11, 19, iron, 5, true, a)
      deck(...point(51, k * 34), z + 24, 27, 14, 15, black, 5, true, a)
      if (engine) {
        const [u, v] = p(...point(-length * 0.48, k * 13), z + 20)
        ellipse(c, u, v, 8, 10, '#090f1f')
        ellipse(c, u, v, 5, 7, '#7ee3ff')
        glow(c, u, v, 22, blue, 0.9)
        glow(c, u - 21, v, 49, blue, 0.47, 0.1, 0.21)
      }
    }
    tower(...point(-14), z + 45, 13, 18, iron)
  }

  switch (id) {
    case 'mobile_capital': {
      scene([117, 103, 125])
      wreck(18, -122, 9, 0.11, 285, scarlet, true)
      truss(p(-85, -128, 17), p(-54, 126, 20), 26, ochre)
      truss(p(84, -133, 17), p(96, 131, 20), 19)
      deck(0, 0, -50, 332, 117, 82, brass, 27, true)
      for (let j = 0; j < 7; j++) {
        const x = (j - 3) * 42
        deck(x, 0, 32, 39, 113, 21, j % 3 ? moss : brass, 8, true)
        if (j % 2) tank(x, 16, 52, 13, 21, ivory)
      }
      bay(-61, 60, -37, 90, 56, blue)
      tower(-69, 0, 54, 27, 65, ochre)
      run(2, 16, 53, 4)
      wreck(24, 113, -54, -0.08, 266, '#863844', true)
      wreck(11, 72, 57, -0.32, 205, '#b84632', true)
      truss(p(109, 132, -6), p(101, 60, 85), 12, ochre)
      cable(p(-111, 112, -16), p(-72, 60, 89), 39, true)
      cable(p(2, 111, 16), p(143, 27, 94), 42, true)
      flare(c, ...p(119, 113, 4), 9, amber)
      shuttle(-210, 87, -0.71, 0.69)
      break
    }
    case 'deep_range_outpost':
    case 'kael_arsenal': {
      const yard = !pirate
      if (yard) world(183, 593, 233, [164, 143, 126])
      else glow(c, 382, 116, 319, '#126aa5', 0.52)
      scene(yard ? dust : [47, 103, 155])
      const body = yard ? ochre : scarlet
      deck(0, -86, -48, 316, 82, 78, iron, 22, true)
      for (let j = -2; j <= 2; j++) tank(j * 42, -95, 29, 19, 38 + (j % 2) * 11, j % 2 ? body : iron)
      tower(0, -94, 44, 34, yard ? 47 : 80, body)
      for (const i of [-1, 0, 1]) {
        const x = i * 141
        deck(x, 36, -54, 43, 249, 36, iron, 9, true)
        truss(p(x, 166, -14), p(x, -66, -14), 20, body)
        if (yard || i === 0) wreck(x + 65, 43, -42, Math.PI * 0.53, 155, i ? ivory : teal, false)
        for (let j = 0; j < 4; j++) {
          const y = 139 - j * 57
          deck(x, y, -27, 41, 37, 36, j % 2 ? body : iron, 4, true)
          if (yard) {
            truss(p(x, y, 9), p(x, y, 77), 15, ochre)
            deck(x, y, 73, 21, 28, 15, ochre, 3)
            if (i < 1) {
              truss(p(x, y, 85), p(x + 75, y, 85), 11, ochre)
              line(c, [p(x + 64, y, 80), p(x + 64, y, 44)], '#c5c3b4')
            }
          } else {
            deck(x, y, 9, 36, 41, 28, black, 4, true)
            tank(x, y, 37, 13, 31, scarlet)
            if (i) deck(x + i * 42, y, -29, 68, 17, 18, iron, 3, true)
          }
          flare(c, ...p(x, y, 9), 6, lamp)
        }
      }
      for (const x of [-141, 0, 141]) truss(p(x, 125, -28), p(x, 185, -31), 26, iron)
      deck(2, 172, -67, 333, 38, 49, body, 9, true)
      for (const s of jaws) bay(69 * s, 193, -64, 89, 38, yard ? blue : red)
      if (yard) cable(p(-141, 140, 88), p(141, 140, 88), 32, true)
      else for (let j = 0; j < 4; j++) shuttle(-215 + j * 40, 58 + j * 38, -1, j * 0.1 + 0.48, scarlet)
      break
    }
    case 'first_step_memorial_station': {
      world(270, 740, 430, [222, 155, 102])
      scene([153, 98, 71])
      deck(0, 0, -48, 225, 119, 57, bronze, 18, true)
      for (const j of [-1, 1]) {
        truss(p(0, 0, 0), p(213 * j, 0, 0), 16)
        deck(j * 152, 0, -24, 64, 55, 40, j < 0 ? teal : ivory, 7, true)
        tank(113 * j, 0, 0, 29, 101, ivory)
        tank(119 * j, 45, -18, 16, 83, clay)
        mast(j * 165, 5, 16, 56)
        for (const y of [-1, 1]) {
          const xx = j * 211
          deck(xx, 64 * y, -4, 48, 119, 7, '#275578', 1)
          for (let k = 1; k < 8; k++) line(c, [p(xx - 24, (k * 14 + 5) * y, 4), p(xx + 24, (k * 14 + 5) * y, 4)], '#85a4c3', 1)
        }
        cable(p(0, 0, 74), p(112 * j, 0, 99), 34)
      }
      tower(0, -8, 7, 47, 45, ivory)
      deck(0, 50, -26, 146, 61, 47, iron, 6, true)
      bay(0, 82, -19, 84, 33, amber)
      deck(0, 97, -32, 108, 43, 12, ivory)
      // One steady row of warm lights along the memorial gallery.
      for (let i = -14; i <= 14; i++) line(c, [p(i * 4, 72, 22), p(i * 4, 72, 38)], '#ffdc8c', 1.7)
      glow(c, ...p(0, 72, 28), 91, amber, 0.46, 0.17, 0.24)
      mast(0, 0, 65, 94, amber)
      break
    }
    case 'ramens_rest': {
      glow(c, 725, 310, 426, '#d74268', 0.54)
      scene([222, 85, 78])
      const paints = [teal, ochre, bronze, ivory, clay]
      ring(146, -28, 53, 24, 12, 24, paints, 53, true)
      for (const j of [-1, 1]) {
        deck(78 * j, 0, -6, 137, 38, 28, clay, 3, true)
        tank(j * 55, -9, 22, 15, 47, ivory)
      }
      for (let j = 0; j < 11; j++) {
        const a = (j * TAU) / 11 - 0.24,
          cs = Math.cos(a),
          sn = Math.sin(a),
          len = 38 + random() * 54
        deck(cs * (133 + len * 0.5), sn * (133 + len * 0.5), -18, len, 19, 15, pick(), 3, false, a)
        deck(cs * (137 + len), sn * (137 + len), -28, 21, 42, 33, pick(), 5, true, a)
        flare(c, ...p(cs * (137 + len), sn * (137 + len), 6), 7, pick([blue, amber, '#ff5875']))
      }
      deck(0, 0, -106, 90, 102, 156, iron, 27, true)
      tower(0, -15, 50, 33, 39, teal)
      mast(-49, -10, 29, 106)
      ring(146, -28, 53, 24, 0, 12, paints, 53, true)
      // Bent tubes over a neon bowl above the concourse.
      c.save()
      c.translate(...p(0, 0, 159))
      const neon = (pts: Pt[], col: string) => {
        line(c, pts, '#161022', 8)
        line(c, pts, col + '55', 6.6)
        line(c, pts, col, 3.7)
        line(c, pts, '#fff9db', 1.3)
      }
      neon(
        [
          [-39, 0],
          [-29, 17],
          [-13, 26],
          [13, 26],
          [29, 17],
          [39, 0],
          [-39, 0],
        ],
        '#ff497a'
      )
      neon(
        [
          [-16, 31],
          [16, 31],
        ],
        '#ff497a'
      )
      for (let j = 0; j < 3; j++)
        neon(
          Array.from({ length: 17 }, (_, i): Pt => [-20 + j * 12 + Math.sin(i * 0.46) * 3, -6 - i * 1.57]),
          '#43eaff'
        )
      for (const j of [0, 8])
        neon(
          [
            [12 + j, 3],
            [34 + j, -41],
          ],
          '#ffa644'
        )
      glow(c, 0, 0, 80, '#ff2767', 0.44)
      c.restore()
      cable(p(-135, 0, 28), p(0, 0, 87), 40, true)
      shuttle(-213, 78, -0.35, 0.63, ivory)
      shuttle(175, 88, 2.3, 0.57, teal)
      break
    }
    case 'starfall_salvage_station':
    case 'mera_sanctum': {
      scene(pirate ? [39, 82, 87] : [96, 86, 136])
      belt()
      rock(0, 0, 168)
      if (pirate) {
        const shade = c.createRadialGradient(0, 0, 103, 0, 0, 214)
        shade.addColorStop(0, '#030925aa')
        shade.addColorStop(1, '#03092500')
        ellipse(c, 0, 0, 214, 214, shade)
        deck(0, 66, -48, 182, 86, 71, black, 18, true)
        for (let j = 0; j < 4; j++) deck(-65 + j * 39, 62, 23, 31, 51, 11 + random() * 17, iron, 5)
        bay(3, 110, -37, 81, 47, '#7dffff')
        for (const i of jaws) {
          cable([i * 145, 72], [i * 86, 99], 16)
          c.save()
          c.rotate(i * 0.24)
          c.scale(1, 1.42)
          rock(i * 127, -9, i > 0 ? 101 : 76)
          c.restore()
        }
        c.save()
        c.scale(1.51, 0.81)
        rock(-27, 151, 66)
        c.restore()
        truss([-92, 56], [-79, 95], 6)
        cable([-112, 80], [-64, 98], 12)
        cable([62, 63], [39, 114], 16)
        flare(c, -31, 56, 9, '#4dd8ee')
        for (const x of [-3, 10]) glow(c, x, 58, 26, blue, 0.27)
      } else {
        truss([-161, -41], [71, 95], 23, ochre)
        truss([84, 92], [122, -138], 16, iron)
        truss([-104, 94], [-162, -75], 14, iron)
        truss([-41, 107], [94, -53], 16, iron)
        for (let j = 0; j < 7; j++) {
          const x = j * 39 - 153
          deck(x, 97, 106 - j * 12, 42, 45, 42, j % 2 ? iron : ochre, 6, true)
          if (j % 2) tank(x, 97, 148 - j * 12, 11, 25, ivory)
        }
        tower(106, 36, 72, 39, 68, teal)
        dish(114, 54, 147, 21, 0.71)
        deck(15, 198, -39, 224, 57, 58, iron, 8, true)
        bay(23, 227, -31, 93, 37, amber)
        run(-47, 209, 19, 5)
        mast(-111, 55, 55, 82, blue)
        cable(p(-111, 55, 110), p(92, 60, 128), 53, true)
      }
      break
    }
    case 'unknown_edge_waystation': {
      world(145, 379, 73, [187, 126, 76])
      scene([57, 106, 144])
      deck(0, 0, -53, 221, 87, 64, bronze, 9, true)
      for (const side of jaws) {
        truss(p(0, 0, -21), p(side * 188, 0, -21), 16)
        tower(side * 144, 0, -38, 24, 52, side > 0 ? teal : clay)
        dish(side * 150, 0, 28, 49, 0.66)
        tank(side * 80, 0, 12, 18, 29, ivory)
        cable(p(0, 0, 77), p(151 * side, 0, 5), 42)
        deck(side * 61, 29, -109, 44, 46, 60, iron, 8, true)
      }
      tower(0, 0, 11, 49, 61, ochre)
      truss(p(0, 0, 82), p(0, 0, 125), 17)
      dish(0, 0, 92, 97, 0.72)
      bay(-8, 46, -45, 96, 41, blue)
      mast(-109, 21, 0, 96, amber)
      break
    }
    case 'void_gate_outpost': {
      world(159, 103, 87, [255, 92, 51], true)
      glow(c, 244, 154, 367, '#ff462a', 0.46)
      scene([151, 55, 41])
      deck(0, 0, -61, 351, 74, 64, iron, 14, true)
      for (let j = 0; j < 6; j++) {
        const x = j * 56 - 144
        deck(x, 73, -46, 22, 140 - j * 8, 24, pick(), 5, true)
        deck(x, 138 - j * 4, -51, 31, 25, 47, ivory, 4, true)
        flare(c, ...p(x, 138 - j * 4, -4), 6, amber)
        tank(x, -8, 2, 17, 26 + random() * 21, pick())
      }
      run(-94, 28, 0, 6)
      tower(-99, -22, 25, 24, 93, clay)
      mast(-74, 0, 49, 151, amber)
      truss(p(98, -8, 10), p(98, -8, 70), 13)
      dish(98, -8, 66, 29, 0.6)
      cable(p(-98, 6, 125), p(98, -8, 62), 45, true)
      for (const j of [1, 3, 5]) shuttle(...p(j * 56 - 171, 148, -24), -1.12, 0.88, j === 3 ? ivory : teal)
      break
    }
    case 'old_survey_station': {
      scene([82, 114, 176])
      c.translate(27, -15)
      const plates = [iron, bronze, '#666b74']
      ring(144, -15, 33, 24, 10, 16, plates, 58)
      for (const a of [2.45, 3.48, 1.24]) {
        truss([0, 0], p(140 * Math.cos(a), 140 * Math.sin(a), 3), 16)
      }
      tower(0, 0, -63, 42, 98, iron)
      dish(-12, 0, 46, 37, -1.2)
      ring(144, -15, 33, 24, 5, 10, plates, 58)
      for (const j of [5, 8, 12, 14]) {
        const a = (j * TAU) / 24 - 0.48,
          u = Math.cos(a),
          v = Math.sin(a)
        deck(183 * u, 183 * v, -3, 57, 19, 22, bronze, 3, false, a)
        for (const s of jaws) deck(207 * u - v * s * 18, 207 * v + u * s * 18, -9, 24, 8, 28, iron, 3, false, a)
      }
      for (const s of jaws) {
        for (let i = 0; i < 7; i++) {
          const a = (s > 0 ? 0.83 : 3.72) + random() * 0.15
          const start = p(131 * Math.cos(a), 138 * Math.sin(a), i * 5)
          const end: Pt = [start[0] + random() * 72 + 26, start[1] + random() * 26 - 8]
          pipe(start, end, random() * 3, iron)
          if (!(i % 3)) cable(start, end, random() * 28)
        }
        for (let j = 0; j < 37; j++) {
          const x = 75 + random() * 138,
            y = s * (random() * 61 + 103)
          rock(x, y, 0.5 + random() ** 4 * 10)
        }
      }
      mast(0, 0, 37, 111)
      flare(c, ...p(0, 0, 148), 29, amber)
      break
    }

    case 'korr_fortress': {
      world(133, 763, 393, [176, 91, 58])
      scene([176, 87, 49])
      ring(164, -105, 55, 26, 13, 26, [black, bronze, scarlet], 83)
      deck(0, 0, -115, 303, 288, 89, iron, 83, true)
      deck(0, 0, -26, 259, 252, 29, bronze, 74, true)
      for (let j = 0; j < 5; j++) {
        const x = j * 42 - 84
        tower(x, -58, 3, 22, 68 + random() * 109, j % 2 ? bronze : black)
      }
      tower(0, 0, 3, 61, 137, black)
      deck(0, 0, 131, 159, 128, 27, scarlet, 31, true)
      tower(-17, 1, 158, 29, 41, iron)
      for (let i = 0; i < 3; i++) tank(38, -19 + i * 20, 158, 9, 17 + i * 3, bronze)
      for (const s of jaws) {
        tower(s * 86, 26, -8, 36, 69, bronze)
        cable(p(0, 0, 197), p(s * 86, 26, 85), 37, true)
        tower(s * 139, 8, -74, 27, 115, black)
      }
      run(-94, 91, 4, 6)
      ring(164, -105, 55, 26, 0, 13, [black, bronze, scarlet], 83)
      deck(0, 159, -113, 209, 83, 99, black, 14, true)
      deck(0, 152, -14, 173, 81, 22, scarlet, 9, true)
      bay(-33, 201, -99, 96, 61, amber)
      for (const s of jaws) {
        deck(66 * s, 155, 8, 26, 57, 12, iron, 4, true)
        mast(66 * s, 176, 20, 31, red)
        flare(c, ...p(66 * s, 176, 51), 7, red)
      }
      for (let j = 0; j < 4; j++) {
        const x = 35 + j * 13
        deck(x, 203, -105, 8, 9, 73, bronze, 2)
        line(c, [p(x, 209, -48), p(x + 3, 209, -48)], amber, 2)
      }
      for (let j = 0; j < 5; j++) {
        const x = -188 - j * 61,
          y = 145 + 10 * j
        shuttle(x, y, -0.18, 0.83 - j * 0.06, pick())
      }
      break
    }
    case 'thane_keep': {
      world(191, 439, 122, [124, 85, 67])
      scene([171, 82, 46])
      deck(0, 0, -122, 254, 218, 188, black, 55, true)
      for (let i = 0; i < 5; i++) {
        const w = 285 - i * 15
        deck(0, 0, i * 44 - 103, w, w - 20, 24, i % 2 ? iron : bronze, 62, true)
      }
      tower(0, 0, 95, 49, 61, black)
      for (const s of jaws) {
        tower(80 * s, -8, 83, 22, 37, bronze)
        for (const side of [0, 1]) {
          const x = (side ? 85 : 149) * s,
            y = side ? 99 : 1
          deck(x, y, -132, 79, 79, 191, iron, 17, true)
          for (let j = 0; j < 4; j++) deck(x, y, j * 51 - 117, 89, 88, 23, black, 18)
          deck(x, y, 58, 72, 67, 29, scarlet, 16, true)
          flare(c, ...p(x, y, 89), 9, red)
        }
      }
      deck(0, 112, -112, 92, 70, 94, black, 12, true)
      bay(0, 148, -94, 47, 46, red)
      truss(p(0, 152, -94), p(0, 219, -94), 26, iron)
      break
    }
    case 'voss_redoubt': {
      world(188, 142, 63, [255, 77, 43], true)
      scene([173, 78, 74])
      const metal = [...colors, '#383b65', '#955459', '#64404b', '#899da4', '#464232']
      deck(0, 0, -86, 328, 173, 105, iron, 43, true)
      for (let i = 0; i < 6; i++) {
        const x = i * 43 - 109
        tower(x, -32, 18, 24, random() * 78 + 39, pick(metal))
        if (i % 2) tank(x, 22, 18, 19, 45, pick(metal))
      }
      mast(-112, 12, 21, 142)
      dish(93, -17, 91, 23, 0.74)
      for (const s of jaws) {
        deck(s * 158, 37, -55, 59, 159, 112, bronze, 15, true)
        tower(s * 158, -3, 56, 23, 37, pick(metal))
      }
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 3; j++) {
          if (i >= 4 && i <= 6 && j < 2) continue
          deck(
            i * 33 - 165,
            100 + random() * 12,
            j * 39 - 83,
            32,
            48 + random() * 16,
            38,
            metal[(i * 5 + j) % metal.length],
            4,
            j === 2
          )
        }
      bay(0, 91, -74, 97, 60, amber)
      deck(0, 123, -91, 102, 91, 19, black, 6, true)
      cable(p(-111, 12, 152), p(94, 27, 87), 56, true)
      shuttle(-152, 135, -0.59, 0.7)
      break
    }
    case 'dross_citadel': {
      scene([149, 66, 151])
      wreck(-38, -73, -16, 0.31, 327, bronze, false)
      wreck(89, 31, -73, 1.23, 309, iron, false)
      wreck(-42, 73, -45, -0.29, 332, scarlet, false)
      truss(p(-137, -106, 6), p(-155, 112, -14), 21, ochre)
      for (const s of jaws) truss(p(-25, 0, 97), p(s * 145, s * 44, 7), 15, iron)
      tower(-14, 0, -37, 63, 116, black)
      deck(-16, 0, 77, 152, 95, 33, bronze, 21, true)
      tower(12, 3, 109, 28, 42, iron)
      dish(-61, 0, 109, 19, -0.6)
      deck(11, 88, -21, 104, 62, 55, black, 9, true)
      bay(11, 120, -14, 73, 41, amber)
      for (const s of jaws) {
        deck(11 + s * 33, 83, 34, 14, 53, 7, scarlet, 3)
        flare(c, ...p(11 + s * 33, 102, 41), 6, red)
      }
      cable(p(-141, 115, 0), p(17, 118, 39), 27)
      for (const s of jaws) {
        cable(p(-11, 0, 108), p(s * 141, 43 * s, 2), 27, true)
        flare(c, ...p(s * 141, 43 * s, 2), 10, amber)
      }
      break
    }
    case 'crix_stronghold': {
      world(101, 700, 347, [114, 78, 71])
      scene([100, 93, 113])
      const arm = (a: number) => {
        const cs = Math.cos(a),
          sn = Math.sin(a)
        deck(cs * 149, sn * 149, -52, 229, 56, 37, black, 8, true, a)
        for (let j = 0; j < 4; j++) {
          const f = 107 + 39 * j
          deck(cs * f, sn * f, -15, 34, 49, 17, iron, 3, false, a)
          for (const b of jaws) flare(c, ...p(cs * f - sn * 21 * b, sn * f + cs * 21 * b, 5), 5, red)
        }
        deck(cs * 237, sn * 237, -57, 42, 73, 77, scarlet, 8, true, a)
      }
      for (const a of [-Math.PI / 2, Math.PI]) arm(a)
      ring(96, -66, 106, 16, 8, 16, [iron, black], 61)
      deck(0, 0, -92, 149, 140, 57, black, 26, true)
      tower(0, 0, -35, 35, 141, scarlet)
      ring(96, -66, 106, 16, 0, 8, [iron, black], 61)
      for (const a of [0, Math.PI / 2]) arm(a)
      break
    }
    case 'sable_port': {
      world(176, 656, 264, [196, 164, 111])
      scene([95, 102, 137])
      deck(0, 0, -59, 381, 139, 46, black, 18, true)
      for (const x of [-143, 133]) {
        for (let j = 0; j < 4; j++) deck(x, 36 * j, -39, 96, 31, 45, iron, 3, true)
        for (let j = 0; j < 3; j++) run(x - 33, 25 + j * 36, 6, 3)
      }
      for (const j of [-1, 0, 1]) {
        const x = j * 59
        tower(x, -24, -14, 26, 133 - 39 * Math.abs(j), black)
        for (let i = 0; i < 7 - Math.abs(j) * 3; i++) {
          deck(x, -24, 16 + 15 * i, 55, 52, 6, brass, 6)
          line(c, [p(x - 19, 2, 15 + i * 15), p(x + 19, 2, 15 + i * 15)], blue, 1.7)
        }
      }
      deck(0, 60, -67, 168, 102, 79, black, 13, true)
      bay(0, 112, -58, 116, 53, blue)
      for (const s of jaws) {
        deck(69 * s, 174, -65, 27, 165, 32, brass, 5, true)
        for (let i = 0; i < 5; i++) flare(c, ...p(69 * s, 116 + i * 32, -32), 5, blue)
      }
      shuttle(-115, 136, -0.92, 1.03, teal)
      break
    }
    case 'nyx_nexus': {
      world(176, 130, 86, [139, 48, 65])
      scene([95, 52, 127])
      const maroon = '#653049'
      tower(0, 0, -151, 47, 132, black)
      deck(0, 49, -113, 126, 96, 54, maroon, 16, true)
      bay(0, 98, -105, 77, 41, '#ff6399')
      for (const s of jaws) {
        truss(p(0, 0, 0), p(s * 183, 0, 0), 21)
        cable(p(0, 0, -131), p(172 * s, 0, 22), 24, true)
        for (let i = 0; i < 5; i++) {
          const x = (192 - i * 34) * s
          deck(x, 0, -37 + 6 * i, 46, 117 + 21 * i, 57, black, 14, true)
          deck(x, 0, 19 + 6 * i, 38, 112 + 21 * i, 14, maroon, 14)
          line(c, [p(x - 11, 61 + i * 10, 8 + 6 * i), p(x + 11, 61 + i * 10, 8 + 6 * i)], '#ed4685', 2)
        }
      }
      deck(0, 0, -6, 121, 242, 57, black, 41, true)
      deck(0, 0, 51, 87, 184, 17, maroon, 30, true)
      tower(0, -35, 68, 26, 38, black)
      glow(c, ...p(0, 98, -82), 99, '#f63767', 0.38)
      break
    }
  }
  c.restore()
}

export const rim: Record<string, (c: Ctx) => void> = Object.fromEntries(
  [
    'mobile_capital',
    'deep_range_outpost',
    'first_step_memorial_station',
    'ramens_rest',
    'starfall_salvage_station',
    'unknown_edge_waystation',
    'void_gate_outpost',
    'old_survey_station',
    ...strongholds,
  ].map((id) => [id, (c: Ctx) => station(c, id)])
)
