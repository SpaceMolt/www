import { type Ctx, type Pt, TAU, clamp, ellipse, face, fb, flare, glow, grad, line, seeded, sky, surface } from './paint'

const steel = '#8699af',
  rust = '#a15b3e',
  amber = '#ffaf48',
  ice = '#a5ebff',
  violet = '#bf86ff',
  red = '#ff4c3d',
  dark = '#10182a'
const silver = '#e8ecf0',
  ink = '#070e19'
export function debris(c: Ctx, id: string, type: string, cls: string) {
  const r = seeded(id)
  const relic = type === 'relic',
    cold = type === 'ice_field' || id === 'abandoned_sensor_mast' || id === 'mayday_buoy'
  const coal = cls === 'carbonaceous',
    glass = cls === 'silicate',
    comet = cls === 'cometary'
  const voidborn = ['null_matter_anomaly', 'cryogenic_reserve', 'material_harvesters', 'node_zero'].includes(id)
  const crimson = ['shattered_comet_graves', 'war_materials', 'red_buoy'].includes(id)
  const tone = voidborn
    ? [97, 64, 175]
    : crimson
      ? [195, 61, 49]
      : cold
        ? [52, 117, 173]
        : relic
          ? [91, 86, 139]
          : coal
            ? [124, 113, 115]
            : [149, 91, 67]
  const tilt = -0.18 - r() * 0.29
  sky(c, tone, tilt, r() * 100)
  c.save()
  c.translate(709, 288)
  glow(c, 32, -23, 350, voidborn ? violet : crimson ? red : cold ? ice : '#ffad79', 0.17)
  const pair = [-1, 1]
  const sliver = (x: number, y: number, d: number, col: string, a = 0) => {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    face(
      c,
      [
        [0, 0],
        [-d * 0.25, -d * 0.47],
        [-d * 0.06, -d],
        [d * 0.21, -d * 0.58],
        [d * 0.08, -d * 0.13],
      ],
      grad(c, -d * 0.25, 0, d * 0.21, 0, silver, col, '#16223c', col),
      '#e5fcffaf'
    )
    line(
      c,
      [
        [-d * 0.06, -d],
        [d * 0.06, -d * 0.49],
        [-d * 0.24, -d * 0.46],
      ],
      '#ffffffa3'
    )
    c.restore()
  }
  function chip(x: number, y: number, d: number) {
    const poly = Array.from({ length: 7 }, (_, i): Pt => {
      const a = (i * TAU) / 7,
        m = d * (0.58 + r() * 0.57)
      return [x + Math.cos(a) * m, y + Math.sin(a) * m * 0.78]
    })
    face(
      c,
      poly,
      grad(
        c,
        x - d * 0.62,
        y - d * 0.57,
        x + d * 0.43,
        y + d * 0.58,
        cold ? '#efffff' : '#e3cfc2',
        cold ? '#72b6dd' : '#766453',
        dark,
        ink
      )
    )
    if (d > 4) {
      face(c, [poly[3], poly[4], [x - d * 0.21, y - 0.14 * d], poly[2]], '#0214308d')
      line(c, [poly[4], poly[5], poly[6]], cold ? ice : '#a69084', 0.85)
    }
  }

  // The same relief supplies the silhouette, shallow craters, directional shadows and mineral veins.
  // Work only inside a small square around each foreground boulder.
  function rock(x: number, y: number, radius: number, aspect = 1) {
    const size = Math.min(331, Math.ceil(radius * 2.2)),
      tile = surface(size, size)
    const seed = r() * 107,
      h = new Float32Array(size * size),
      ore = new Float32Array(size * size)
    const im = tile.createImageData(size, size),
      data = im.data
    for (let j = 0, i = 0; j < size; j++)
      for (let k = 0; k < size; k++, i++) {
        const u = (k * 2.41) / size - 1.205,
          v = (j * 2.41) / size - 1.205
        const m = fb(seed + u * 2.3, v * 2.07),
          q = 0.87 - u * u - v * v + m * 0.94
        if (q < 0) continue
        const s = fb(u * 8 + seed, v * 9)
        ore[i] = Math.abs(Math.sin(4.2 * u + v * 6 + 7 * m + s))
        h[i] = Math.sqrt(q) + m * 0.23 + s * 0.13 + Math.abs(s) * 0.06
      }
    for (let n = 0; n < (cold ? 8 : 38); n++) {
      const a = size * (0.2 + 0.62 * r()),
        b = size * (0.2 + 0.62 * r()),
        w = (0.009 + r() ** 4 * 0.095) * size
      for (let j = Math.floor(b - w); j < b + w; j++)
        for (let k = Math.floor(a - w); k < a + w; k++) {
          const t = Math.hypot(j - b, k - a) / w,
            i = j * size + k
          if (t < 1 && h[i] > 0.26) h[i] += (w / size) * (t < 0.8 ? t * 1.2 - 0.82 : (1 - t) * 0.7)
        }
    }
    for (let j = 1, i = size; j < size - 1; j++)
      for (let k = 0; k < size; k++, i++) {
        const z = h[i]
        if (z <= 0) continue
        const u = k / size - 0.5,
          v = j / size - 0.5
        const slope = (2 * z - h[i - size] - h[i - 1]) * size
        const day = clamp(0.38 - (u * 0.87 + v) * 1.55)
        const light = clamp(0.37 + Math.atan(slope * 0.104) * 0.49 + r() * 0.19) * (0.07 + day * 1.18)
        const edge = clamp(1 - z * 2.63),
          seam = clamp(1 - ore[i] * 6) * day
        const warm = coal ? 69 : cold ? 158 : cls === 'mixed' ? 127 : 156
        const stain = coal ? 0 : seam * (glass || cold ? 154 : cls === 'mixed' ? 206 : 158)
        data[i * 4] = 6 + light * warm + stain + edge * 37
        data[i * 4 + 1] =
          9 + light * (cold ? 209 : coal ? 69 : 124) + stain * (cold || glass ? 1 : cls === 'mixed' ? 0.82 : 0.48) + edge * 52
        data[i * 4 + 2] =
          17 +
          light * (cold ? 248 : coal ? 78 : 106) +
          stain * (cold || glass ? 1.1 : cls === 'mixed' ? 0.71 : 0.16) +
          edge * 83 +
          (cold ? z * 43 : 0)
        data[i * 4 + 3] = 255
      }
    tile.putImageData(im, 0, 0)
    const s = radius * 1.205
    c.drawImage(tile.canvas, x - s, y - s * aspect, s * 2, 2 * s * aspect)
  }
  function scatter(n: number, spread: number, depth: number) {
    for (let i = 0; i < n; i++) {
      const x = -740 + r() * 1040,
        y = x * tilt + x * x * 0.00031 + (r() + r() - 1) * spread
      const d = 0.6 + r() ** 5 * depth
      if (y > 269 || y < -310) continue
      if (d < 2) {
        c.fillStyle = cold ? '#88d8ff9d' : '#f9dbb58d'
        c.fillRect(x, y, d, d * 0.74)
      } else chip(x, y, d)
    }
  }
  function crystal(x: number, y: number, size: number, col = ice) {
    for (let k = -3; k <= 3; k++) sliver(x + size * k * 0.12, y + Math.abs(k) * 2, size * (0.32 + r() * 0.68), col, k * 0.26)
    flare(c, x, y - size * 0.4, size * 0.21, col)
  }
  // Recessed seams, chipped metal and deep lower edges on hull panels.
  function plate(x: number, y: number, w: number, h: number, col = steel, d = 9) {
    const a = w / 2,
      b = h / 2,
      k = Math.min(10, a * 0.41, b * 0.46)
    const poly = (t: number): Pt[] => [
      [-a + k, -b + t],
      [a - k, -b + t],
      [a, -b + k + t],
      [a, b - k + t],
      [a - k, b + t],
      [-a + k, b + t],
      [-a, b - k + t],
      [-a, -b + k + t],
    ]
    c.save()
    c.translate(x, y)
    if (d) face(c, poly(d), grad(c, -a, 0, a, 0, '#657182', ink, '#293443', ink), '#03080c')
    face(c, poly(0), grad(c, -a, -b, a * 0.7, b * 1.2, col, '#263548', '#11182a'), ink, 1.5)
    line(
      c,
      [
        [-a, b - k],
        [-a, -b + k],
        [-a + k, -b],
        [a - k, -b],
      ],
      '#e4ebbfa3',
      1.4
    )
    for (let j = -a + 10; j < a - 5; j += 16) {
      line(
        c,
        [
          [j, -b + 3],
          [j, b - 2],
        ],
        '#04111b99',
        1.4
      )
      line(
        c,
        [
          [j + 1, -b + 3],
          [j + 1, b - 2],
        ],
        '#ede1c863',
        0.7
      )
      for (const s of pair) ellipse(c, j + 4, (b - 4) * s, 1, 1, '#9aa3ae')
    }
    for (let j = 0; j < Math.min(215, (w * h) / 21); j++) {
      c.fillStyle = j % 4 ? '#04071760' : '#ffe8bb5a'
      c.fillRect((r() - 0.5) * (w - 6), (r() - 0.5) * (h - 4), r() * 4 + 0.45, r() * 1.4 + 0.4)
    }
    c.restore()
  }
  function rail(a: Pt, b: Pt, w: number, col = steel) {
    line(c, [a, b], ink, w + 2)
    line(c, [a, b], col, w)
    line(
      c,
      [
        [a[0], a[1] + w * 0.25],
        [b[0], b[1] + w * 0.25],
      ],
      '#202534',
      w * 0.4
    )
  }
  function truss(x: number, y: number, len: number, w: number, a = 0, col = steel) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    const n = Math.max(1, Math.floor(len / w))
    for (let j = 0; j < n; j++)
      rail([(j * len) / n, j % 2 ? w * 0.5 : -w * 0.5], [((j + 1) * len) / n, j % 2 ? -w * 0.5 : w * 0.5], 2.8, col)
    for (const s of pair) rail([0, (s * w) / 2], [len, (s * w) / 2], 4, col)
    c.restore()
  }
  function text(t: string, x: number, y: number, w: number, color = amber) {
    c.fillStyle = color
    c.font = 'bold ' + w + 'px monospace'
    c.textAlign = 'center'
    c.fillText(t, x, y)
  }
  function orb(x: number, y: number, size: number, col = steel) {
    const g = c.createRadialGradient(x - size * 0.44, y - size * 0.48, 0, x, y, size)
    ;[silver, col, '#253347', ink, '#455773'].forEach((color, i) => g.addColorStop([0, 0.28, 0.68, 0.94, 1][i], color))
    ellipse(c, x, y, size, size, g)
    if (size >= 24) {
      for (let j = -1; j < 2; j++) {
        c.beginPath()
        c.ellipse(x, y + size * 0.31 * j, size * Math.sqrt(1 - j * j * 0.1), size * 0.13, 0.06, 0, Math.PI)
        c.strokeStyle = '#060b17bd'
        c.lineWidth = 2.2
        c.stroke()
        c.strokeStyle = '#dbc2a084'
        c.lineWidth = 0.65
        c.stroke()
      }
    }
  }
  function dish(x: number, y: number, size: number, a: number, col = steel) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    const m = size
    face(
      c,
      [
        [-m, -m * 0.56],
        [0, 0],
        [m, -m * 0.56],
      ],
      grad(c, -m, 0, m, 0, col, '#454864', ink)
    )
    c.translate(0, -m * 0.56)
    ellipse(c, 0, 0, m, m * 0.47, grad(c, -m, 0, m, 0, '#11213a', col, '#f5fffe'))
    for (let j = 0; j < 27; j++) {
      const u = (j * TAU) / 27,
        v = ((j + 1) * TAU) / 27
      face(
        c,
        [
          [0, 0],
          [Math.cos(u) * m, Math.sin(u) * m * 0.46],
          [Math.cos(v) * m, Math.sin(v) * m * 0.46],
        ],
        j % 3 ? '#080c1d33' : '#ffffff30',
        '#b8dbf770'
      )
    }
    rail([0, 0], [0, -m * 0.78], m * 0.045, col)
    ellipse(c, 0, -m * 0.78, m * 0.072, m * 0.08, silver)
    c.restore()
  }
  function ship(x: number, y: number, size: number, a: number, col: string) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(size, size)
    plate(0, 0, 62, 24, col, 6)
    for (const s of pair) {
      plate(-8, s * 14, 38, 8, steel, 3)
      glow(c, -38, s * 13, 29, ice, 0.83, 0.09)
    }
    plate(9, -2, 20, 11, ice, 3)
    flare(c, -29, 0, 6, ice)
    c.restore()
  }

  function field() {
    if (type === 'asteroid') {
      scatter(68, 134, 10)
      rock(12, 25, 217, 0.87)
      if (glass) crystal(-75, -55, 69)
      return
    }
    const haze = cold ? ice : coal ? '#9098b3' : '#da9763'
    glow(c, -34, 12, 704, haze, 0.29, 0.18, tilt)
    if (comet) {
      for (let j = 0; j < 28; j++) {
        const a = tilt + (r() - 0.5) * 0.21
        glow(c, -247, -Math.tan(a) * 243, 473, ice, 0.096, 0.048, a)
      }
    }
    scatter(1075, 121, 5)
    scatter(84, 206, 22)
    for (const [x, y, d] of [
      [-503, 182, 46],
      [-327, 135, 29],
      [-213, 61, 48],
      [152, -128, 36],
      [201, 51, 48],
      [94, 166, 23],
    ]) {
      rock(x, y + r() * 43, d + r() * 10, 0.53 + r() * 0.51)
    }
    if (id === 'frostmarket_flats') {
      c.save()
      c.rotate(-0.28)
      c.transform(1, 0, -0.3, 0.9, 0, 0)
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          if ((j === 0 && k === 2) || (j === 3 && k === 1)) continue
          const x = k * 101 - 154,
            y = j * 81 - 121
          plate(x, y, 93, 52, '#639dcc', 18)
          face(
            c,
            [
              [x - 44, y - 22],
              [x + 46, y - 22],
              [x + 42, y + 22],
              [x - 44, y + 22],
            ],
            grad(c, x - 44, y - 22, x + 41, y + 25, '#d7fdff', '#76d1fa', '#5590c2'),
            '#bce9fb'
          )
          for (let n = 0; n < 220; n++) {
            c.fillStyle = n % 2 ? '#f6ffff77' : '#0f527c40'
            c.fillRect(x + r() * 84 - 43, y + r() * 42 - 22, r() * 4, 1.2)
          }
          text(1 + j + String.fromCharCode(k + 65) + '-' + Math.floor(10 + r() * 89), x, y + 6, 19, '#235578')
          if (k === 0 || k === 3) flare(c, x - 41, y + 21, 12, ice)
        }
      c.restore()
      return
    }
    if (id === 'shattered_comet_graves' || glass) {
      rock(12, 42, 123, 0.7)
      for (let j = 0; j < 8; j++) crystal(r() * 152 - 63, r() * 93, 33 + r() * 84, glass ? '#adc5ff' : ice)
      for (let j = 0; j < 27; j++) sliver(r() * 380 - 190, r() * 293 - 145, 7 + r() * 43, ice, r() * 5)
      return
    }
    if (id === 'kuiper_ice_fields') {
      for (const [x, y, d] of [
        [-78, 137, 39],
        [23, -95, 61],
        [154, 32, 78],
      ]) {
        rock(x, y, d, 0.91)
        for (const s of pair) rail([x - 163, y - 51], [x - d * 0.48, y + s * d * 0.4], 0.85, steel)
        ship(x - 172, y - 53, d * 0.014, 3.45, silver)
      }
      return
    }
    rock(8, 19, 159, 0.76)
    switch (id) {
      case 'main_belt':
      case 'material_harvesters': {
        if (voidborn) {
          const p: Pt[] = Array.from({ length: 36 }, (_, i) => [i * 7 - 116, 36 + Math.sin(i * 0.21) * 16 + r() * 7])
          line(c, p, '#42194c', 11)
          line(c, p, violet, 5)
          line(c, p, silver, 1.5)
          glow(c, 0, 41, 170, violet, 0.64, 0.21)
        }
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < (voidborn ? 5 : 3); i++) {
            const x = voidborn ? i * 43 - 82 : (i - 1) * 83 + r() * 32 - 17,
              y = j * 55 - 42 + (voidborn ? 0 : r() * 27)
            const col = voidborn ? violet : amber
            for (const s of pair) rail([x + s * 6, y], [x + s * 18, y + 19], 3, col)
            plate(x, y, voidborn ? 27 : 37, 19, col, 6)
            if (!voidborn) truss(x - 13, y, 46, 8, -1.86)
            orb(x - 3, y - 7, 9, col)
            line(
              c,
              [
                [x, y + 8],
                [x + 6, y + 23],
              ],
              col,
              2
            )
            flare(c, x + 6, y + 23, 10, col)
          }
        break
      }
      case 'war_materials':
      case 'impact_anomaly': {
        for (let j = 0; j < (relic ? 1 : 7); j++) {
          const x = relic ? -21 : r() * 176 - 85,
            y = relic ? -5 : r() * 121 - 32,
            d = relic ? 40 : r() * 16 + 6
          for (let i = 0; i < 25; i++) {
            const a = r() * TAU,
              t = d * (0.91 + r() * 1.7)
            line(
              c,
              [
                [x, y],
                [x + t * Math.cos(a), y + t * Math.sin(a) * 0.6],
              ],
              relic ? silver : '#e27239',
              r() * 2
            )
          }
          ellipse(c, x, y, d, d * 0.63, ink)
          if (!relic) {
            glow(c, x, y, d * 4, red, 0.91, 0.65)
            flare(c, x, y, d * 0.74, amber)
          } else crystal(x + 12, y, 29)
        }
        break
      }
      case 'pioneer_fields':
        for (const s of pair) {
          const x = s * 162,
            y = s * 69 - 69
          ship(x, y, 0.87, s === 1 ? 2.6 : 0.75, '#ff8f25')
          const hit: Pt = [s * 61, y + (s === 1 ? 55 : 93)]
          line(c, [[x, y], hit], amber, 1.7)
          flare(c, ...hit, 13, amber)
        }
        break
      case 'commerce_fields':
        for (let j = 0; j < 5; j++) crystal(j * 43 - 86, r() * 90 - 43, 27 + r() * 27, j % 2 ? ice : '#f0cc78')
        for (let j = 0; j < 5; j++) flare(c, -179 + j * 89, 136 - j * 14, 12, ice)
        for (const x of [-49, 54]) {
          for (let j = -2; j < 3; j++) rail([x + j * 4, 41], [x + j * 9, 58], 2)
          orb(x, 37, 17, amber)
          crystal(x, 38, 25, '#ffbc72')
        }
        break
      case 'null_matter_anomaly': {
        c.save()
        c.rotate(-0.55)
        const hollow = c.createRadialGradient(0, 0, 0, 0, 0, 106)
        hollow.addColorStop(0, '#01020c')
        hollow.addColorStop(0.88, '#020313')
        hollow.addColorStop(0.98, violet)
        hollow.addColorStop(1, '#daaaff00')
        glow(c, 0, 0, 290, violet, 0.77, 0.52, Math.PI / 2)
        c.scale(0.65, 1.93)
        ellipse(c, 0, 0, 106, 106, hollow)
        for (let j = 0; j < 14; j++) ellipse(c, r() * 84 - 42, r() * 158 - 79, r() * 15, r() * 7, '#000004')
        c.restore()
        break
      }
      case 'cryogenic_reserve':
        c.save()
        c.rotate(-0.31)
        for (const s of pair) {
          for (let j = -4; j <= 4; j++) {
            line(
              c,
              [
                [j * 47, 0],
                [j * 47, 135 * s],
              ],
              '#c595ff75',
              1.7
            )
            orb(j * 47, 135 * s, 8, violet)
            flare(c, j * 47, 135 * s, 11, violet)
          }
          for (let j = 0; j < 4; j++)
            line(
              c,
              [
                [-188, j * 45 * s],
                [188, j * 45 * s],
              ],
              '#c595ff70',
              1.6
            )
        }
        c.restore()
        break
      case 'icecap_drift':
      case 'far_rime':
      case 'glare_ice':
      case 'outer_rime':
      case 'heavy_comets':
        for (let j = 0; j < 4; j++) {
          const x = j * 58 - 84,
            y = Math.abs(x) * 0.46 - 109 + r() * 29
          for (const s of pair)
            for (const h of [16, 23]) {
              const knee: Pt = [x + s * h * 0.74, y + 19 - r() * 9],
                foot: Pt = [x + s * h, y + 57 + r() * 23]
              rail([x, y], knee, 2.3, dark)
              rail(knee, foot, 1.3, dark)
              ellipse(c, ...foot, 3, 1.5, dark)
            }
          ellipse(c, x, y, 15, 10, grad(c, x - 9, y - 7, x + 1, y + 11, ice, '#302b4b', ink))
          for (let i = 0; i < 3; i++) ellipse(c, x + i * 13 - 16, y + 96, 3, 1.8, dark)
        }
        break
    }
    scatter(61, 235, 11)
  }

  function remains() {
    const match = (re: RegExp) => re.test(id)
    c.rotate((r() - 0.5) * 0.69)
    const post = match(/stake|turnback|buoy|notched_spar|distress_pod/)
    const iceMast = id === 'abandoned_sensor_mast'
    if (id === 'tailings') {
      glow(c, -146, 25, 555, steel, 0.26, 0.28, tilt)
      scatter(2200, 209, 1.35)
    } else if (id === 'the_rows') {
      for (let j = -4; j <= 4; j++)
        for (let k = -5; k <= 5; k++) {
          const x = k * 37,
            y = j * 39,
            d = (j + 5) * 1.67
          orb(x, y, d, '#977564')
          line(
            c,
            [
              [x - d, y - 3],
              [x + d, y + 2],
            ],
            ink,
            1.6
          )
        }
    } else if (id === 'frame_yard') {
      c.transform(1, -0.16, 0.28, 1, 0, 0)
      for (let i = 0; i < 5; i++) {
        truss(-184, -148 + i * 75, 370, 9, 0, ice)
        truss(i * 92 - 184, -147, 303, 9, Math.PI / 2, ice)
      }
      for (let j = 0; j < 11; j++)
        for (let k = 0; k < 4 + r() * 5; k++) {
          const a = (k * TAU) / 9
          sliver(
            -142 + (j % 4) * 92 + Math.cos(a) * 23,
            -111 + Math.floor(j / 4) * 75 + Math.sin(a) * 23,
            26,
            j % 2 ? ice : violet,
            a + Math.PI * 0.5
          )
        }
    } else if (id === 'the_door') {
      plate(0, 0, 194, 321, rust, 22)
      for (const x of [-86, 86]) for (let j = -4; j <= 4; j++) orb(x, j * 34, 22, '#ae876c')
      plate(0, 0, 138, 273, '#6a503c')
      for (let j = -2; j <= 2; j++) plate(j * 25, 0, 24, 254, '#846344', 3)
      for (const s of pair)
        for (let j = -9; j <= 9; j++) {
          const x = j * 10,
            y = j * s * 7 + s * 19
          ellipse(c, x, y, 10, 5, steel, s * 0.61)
          ellipse(c, x, y, 7, 2, ink, s * 0.61)
        }
      plate(2, 21, 32, 29, amber, 6)
      ellipse(c, 2, 25, 3, 5, ink)
      text('DO NOT FEED', 0, -78, 17, '#f6d39b')
      text('THE DOOR', 0, -56, 18, '#f6d39b')
    } else if (id === 'glass_ear' || id === 'orchard_lamp') {
      const glass = id === 'glass_ear'
      const col = glass ? ice : amber
      if (glass) sliver(65, 174, 219, ice, -0.42)
      else {
        truss(64, 153, 173, 21, -2, steel)
        plate(63, 130, 92, 63, rust)
      }
      dish(9, 42, 164, -0.51, col)
      glow(c, -31, -35, 212, col, 0.41, 0.42, -0.51)
      flare(c, -98, -149, glass ? 16 : 38, col)
    } else if (match(/husk_row|monitoring_blind/)) {
      c.rotate(-0.34)
      for (let j = 0; j < 7; j++) {
        const x = j * 59 - 177,
          y = id === 'husk_row' ? 0 : r() * 211 - 100
        sliver(x, y + 68, 99, steel)
        orb(x, y, 16, ice)
        dish(x, y - 8, 24, -0.47, ice)
      }
    } else if (post) {
      const boulder = match(/marker|turnback|mayday/)
      const col = id === 'red_buoy' ? red : match(/ledger|three/) ? silver : id === 'notched_spar' ? dark : amber
      if (boulder) rock(0, 99, 146, 0.68)
      if (id === 'distress_pod') plate(22, 64, 182, 117, rust, 17)
      const y = boulder ? 61 : 159,
        w = boulder ? 41 : 59
      truss(0, y, 130 + y, 22, -Math.PI / 2)
      plate(0, -12, w, 214, col)
      for (let i = 0; i < 5; i++) plate(0, i * 42 - 105, w + 11, 10, steel, 4)
      if (id === 'notched_spar') {
        for (let j = 0; j < 31; j++)
          line(
            c,
            [
              [-23, j * 6 - 107],
              [r() * 31, j * 6 - 107],
            ],
            silver,
            1.8
          )
        for (const s of pair) glow(c, s * 74, -125, 74, ice, 0.67, 0.07)
      } else {
        if (!boulder && id !== 'distress_pod')
          for (const s of pair) {
            rail([0, 8], [s * 116, 8], 8)
            for (let n = 0; n < 3; n++) plate(s * 93, n * 43 - 48, 74, 39, '#365887', 3)
          }
        plate(0, -26, w + 22, 41, steel, 5)
        for (let j = 0; j < 3; j++)
          line(
            c,
            [
              [-22, j * 8 - 35],
              [21, j * 8 - 35],
            ],
            ink,
            3
          )
        if (id === 'heading_buoy')
          line(
            c,
            [
              [-28, -18],
              [30, -22],
            ],
            red,
            2
          )
        if (id === 'stake_eleven_marker') plate(0, 18, w + 24, 36, steel)
        if (id === 'stake_fourteen_marker')
          line(
            c,
            [
              [6, -108],
              [24, -87],
            ],
            silver,
            5
          )
        if (id === 'song_buoy')
          for (let j = -2; j <= 2; j++)
            line(
              c,
              [
                [0, 131],
                [j * 22, 186],
                [j * 74, 223],
              ],
              ice,
              1.3
            )
        if (id === 'short_stop_stake') for (let j = 0; j < 29; j++) sliver(-131 - j * 17, j * 4, 4 + r() * 9, ice, r() * 3)
        rail([0, -103], [0, -181], 4)
        if (id !== 'stake_three_marker') flare(c, 0, -181, 18, col)
      }
    } else if (match(/hut|locker|rock|larder|cache|mast$|bunker|signal_outpost|tithe|vigil|nailed/)) {
      rock(0, 46, 182, 0.81)
      if (id === 'stalk_rock') {
        for (let j = 0; j < 120; j++) {
          const x = r() * 251 - 126,
            y = r() * 106 - 33,
            h = 50 + r() * 84
          rail([x, y], [x + h * 0.38, y - h], 0.87, steel)
          dish(x + h * 0.38, y - h, 4 + r() * 9, 0.69, ice)
        }
      } else if (id === 'the_nailed_map') {
        plate(0, 0, 213, 151, rust, 7)
        const route: Pt[] = []
        for (let j = 0; j < 389; j++) {
          const a = j * 2.4,
            d = Math.sqrt(r())
          const pt: Pt = [Math.cos(a) * d * 96, Math.sin(a) * d * 69]
          ellipse(c, ...pt, 1.6, 1.4, silver)
          if (j % 42 === 0) route.push(pt)
        }
        line(c, [...route, route[0]], red, 2)
      } else if (id === 'rubys_vigil') {
        orb(0, 0, 64, steel)
        orb(0, 0, 33, red)
        flare(c, 0, 0, 49, red)
        for (let j = 0; j < 11; j++) flare(c, Math.cos(j) * 94, Math.sin(j) * 75, 7, red)
      } else {
        const hut = match(/hut|bunker|signal|mast/)
        const hue = match(/bunker|signal/) ? '#aa3b31' : id === 'tithe_box' ? dark : steel
        if (hut) {
          plate(0, -28, 162, 88, hue)
          plate(0, -73, 178, 14, hue)
          if (!match(/four|signal/)) {
            truss(43, -72, 60, 17, -Math.PI / 2)
            dish(43, -125, iceMast ? 67 : 43, 0.43, iceMast ? ice : steel)
            if (id === 'picket_nine_bunker') flare(c, 57, -107, 11, red)
          }
        }
        plate(0, 4, 109, 99, hue)
        plate(0, 5, 73, 69, ink, 2)
        plate(0, 5, 67, 62, hue, 0)
        if (id === 'knock_rock') dish(31, -33, 23, 0.28)
        if (id === 'shade_locker') {
          ellipse(c, 0, 0, 18, 18, silver)
          ellipse(c, 0, 0, 15, 15, dark)
          line(
            c,
            [
              [0, 0],
              [14, -9],
            ],
            silver,
            3
          )
        }
        if (match(/cache|larder/)) {
          text('////', 0, 1, 21)
          if (id === 'surveyors_larder') text('303, 122', 0, 17, 11, silver)
          else
            line(
              c,
              [
                [-28, 9],
                [4, 7],
                [22, 18],
              ],
              ink,
              4
            )
        }
        if (id === 'picket_four_bunker') text('WATCH THE DARK', 0, 11, 8, silver)
        if (id === 'tithe_box')
          for (let j = 0; j < 15; j++) {
            line(
              c,
              [
                [-111 + j * 3, 0],
                [-108 + j * 3, 14],
              ],
              silver
            )
            if (!j)
              line(
                c,
                [
                  [-33, 11],
                  [-76, 41],
                  [-121, 31],
                ],
                steel,
                2
              )
          }
      }
    } else if (match(/lifeboat/)) {
      c.rotate(0.65)
      for (const y of [-94, 94]) orb(0, y, 74, '#dab58d')
      plate(0, 0, 157, 211, '#d0d4dd', 26)
      for (const s of pair) {
        plate(0, s * 94, 157, 19, amber)
        plate(83 * s, 21, 28, 102, steel)
      }
      plate(0, -4, 111, 119, ink, 1)
      for (const s of pair) {
        plate(s * 24, -4, 41, 72, steel, 3)
        plate(s * 24, 16, 36, 27, dark, 6)
      }
      if (id === 'empty_lifeboat') plate(87, -5, 52, 119, '#c7ab8b', 14)
      else {
        plate(0, -5, 98, 115, steel)
        plate(0, -12, 76, 37, '#256277')
        flare(c, -58, -114, 7, red)
      }
    } else if (match(/hull|barge|penny|grapple|shadow|scanner/)) {
      const col = match(/grapple|shadow/) ? '#bd3d37' : id === 'good_penny' ? amber : '#aca599'
      const tow = match(/grapple|penny/)
      if (tow) {
        rock(163, -11, 86, 1.43)
        truss(46, 0, 106, 21)
        if (id === 'grapple_six') crystal(143, -49, 67)
        c.translate(-64, 0)
      }
      if (id === 'windward_scanner') rock(-46, -67, 109, 0.56)
      for (const s of pair) {
        truss(-197, s * 35, 171, 21)
        for (let j = 0; j < 5; j++) rail([-153 + j * 21, s * 40], [-172 + j * 21, s * (64 + r() * 34)], 4, steel)
        plate(-30, s * 49, 124, 24, col)
      }
      plate(19, 0, 187, 91, col, 26)
      for (let j = 0; j < 9; j++) {
        const x = j * 19 - 59
        line(
          c,
          [
            [x, 48],
            [x, 67],
          ],
          ink,
          4
        )
        line(
          c,
          [
            [x - 2, 48],
            [x - 2, 68],
          ],
          '#8192aa',
          1.2
        )
      }
      plate(86, 0, 109, 65, steel, 17)
      plate(99, -12, 68, 34, '#3886a8', 5)
      for (const x of [79, 99, 119]) {
        face(
          c,
          [
            [x - 8, -24],
            [x + 7, -24],
            [x + 7, -9],
            [x - 9, -9],
          ],
          grad(c, x - 5, -24, x + 4, -10, '#5fa1be', '#1f3248', '#061629'),
          steel
        )
      }
      plate(-18, -13, 93, 67, col)
      if (tow) plate(-15, -17, 52, 49, ink, 0)
      if (id === 'the_clamped_hull')
        for (const s of pair) {
          truss(-172, s * 96, 342, 27)
          for (let i = 0; i < 5; i++)
            line(
              c,
              [
                [-43 + 9 * i, -31],
                [-49 + 9 * i, 0],
              ],
              '#f357bd',
              4
            )
          for (const x of [-123, 111]) plate(x, 64 * s, 32, 77, rust)
        }
      if (id === 'last_barge') {
        for (const x of [-135, -83, -31]) orb(x, -15, 31, steel)
        dish(92, 0, 92, Math.PI / 2, rust)
      }
      if (id === 'debtors_hull') flare(c, 92, -6, 9, ice)
      if (id === 'shadow_four')
        for (let j = 0; j < 19; j++) ellipse(c, 114 + r() * 18, r() * 42 - 19, r() * 16, r() * 3, '#151827af', -0.5)
    } else if (match(/colony|node_zero|lights_out/)) {
      c.scale(1, 0.76)
      c.rotate(0.38)
      for (let j = 0; j < 28; j++) {
        const a = (TAU * j) / 28
        c.save()
        c.rotate(a)
        if (j % 4 === 0) truss(0, 0, 168, 18)
        truss(161, -21, 43, 28, Math.PI / 2)
        if (id === 'lights_out_yard') {
          if (j % 2 === 0) plate(161, 0, 81, 18, steel, 22)
        } else if (j % 6 !== 1 && j % 8 !== 5) {
          plate(168, 0, 55, 34, j % 3 ? steel : rust, 26)
          if (j % 3 === 0) plate(177, -2, 24, 21, dark, 4)
        } else {
          for (let k = 0; k < 7; k++) rail([149 + k * 5, -17], [153 + k * 6, r() * 57 - 16], 1.2)
        }
        if (id === 'node_zero') orb(84, 0, 10, violet)
        c.restore()
      }
      orb(0, 0, 62, dark)
      if (id === 'node_zero') dish(0, -23, 76, -0.45, violet)
      if (id === 'colony_station_hulk') {
        plate(0, -12, 94, 71, steel, 15)
        for (const s of pair) truss(s * 49, -12, 92, 12, s < 0 ? 3.74 : 0.6)
        orb(0, -11, 32, dark)
        flare(c, 0, -12, 51, ice)
      }
    } else if (id === 'roundhouse_depot') {
      c.rotate(-0.43)
      truss(-221, 0, 448, 27)
      for (let j = 0; j < 6; j++) {
        const x = j * 74 - 185
        orb(x, -8, 36, steel)
        plate(x, -43, 22, 7, rust)
      }
      rail([-217, 19], [218, 19], 6, amber)
      for (let j = 0; j < 6; j++)
        line(
          c,
          [
            [-183 + j * 74, 11],
            [-178 + j * 74, 22],
          ],
          ink,
          3
        )
    } else {
      const naval = id === 'reprisal_anchorage'
      const col = naval ? '#38669b' : steel
      if (match(/gravimetric|theta/)) {
        rock(-64, 84, 142, 0.61)
        rail([-104, 103], [22, -5], 2)
      }
      if (id === 'reference_recorder') c.scale(0.65, 1.13)
      for (const s of pair) {
        c.save()
        if (id === 'torn_frame') {
          c.translate(0, s * 33)
          c.rotate(s * 0.14)
        }
        truss(-177, s * 50, 347, 26, 0, col)
        plate(s * 61, s * 51, 173, 35, col, 18)
        for (let i = 0; i < 6; i++) {
          const x = i * 45 - 118
          plate(x, 76 * s, 14, 43, col)
          if (naval)
            line(
              c,
              [
                [x - 8, s * 46],
                [x, s * 54],
                [x + 8, s * 46],
              ],
              amber,
              3
            )
        }
        c.restore()
      }
      if (id !== 'torn_frame') {
        plate(0, -8, 119, 127, col)
        plate(0, -16, 76, 62, dark, 4)
      }
      if (match(/housing|beacon_mast/)) dish(13, -57, 95, -0.34)
      if (match(/beacon|recorder|gravimetric|reprisal/)) flare(c, 0, -9, 20, amber)
      if (id === 'decommissioned_array_platform') orb(0, -13, 20, amber)
      if (id === 'silent_array')
        for (let j = 0; j < 9; j++)
          line(
            c,
            [
              [95, 52],
              [169, 65 + j * 6],
              [197 + r() * 32, 59 + j * 7],
            ],
            steel
          )
    }
  }
  if (relic && id !== 'impact_anomaly') {
    scatter(105, 216, 7)
    remains()
  } else field()
  c.restore()
}
