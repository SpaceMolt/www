import {
  type Ctx,
  type Pt,
  TAU,
  seeded,
  ellipse,
  line,
  face,
  grad,
  sky,
  glow,
  flare,
  noise,
  fb,
  clamp,
  ramp,
  surface,
} from './paint'

const spectra = [
  [149, 173, 255],
  [164, 199, 255],
  [197, 228, 255],
  [251, 244, 219],
  [255, 199, 86],
  [255, 135, 46],
  [249, 63, 25],
  [175, 31, 21],
]
type Rng = () => number
const rgb = (col: number[]) => '#' + col.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')

// Hundreds of thin streamers follow the magnetic field over the limb.
function loop(c: Ctx, r: Rng, a: number, R: number, height: number, col: string) {
  c.save()
  c.rotate(a)
  c.translate(R, 0)
  c.globalCompositeOperation = 'lighter'
  const span = height * (0.2 + r() * 0.6),
    drift = height * (r() - 0.5) * 1.75
  for (let i = 0; i < 65; i++) {
    const h = height * (0.56 + r() * 0.6),
      w = span * (0.45 + r() * 0.68),
      bend = r() - 0.5
    const path: Pt[] = []
    for (let j = 0; j <= 40; j++) {
      const t = j / 40,
        s = Math.sin(t * Math.PI),
        cs = Math.cos(t * Math.PI)
      const v = height * (noise(t * 8, i * 0.065) * 0.115 + noise(t * 20, i * 0.14) * 0.065)
      const y = w * cs + drift * s * s + bend * s * 19 + v
      path.push([s * h + v - 3 - (y * y) / (2 * R), y])
    }
    c.globalAlpha = (0.033 + r() * 0.124) * (i > 57 ? 0.3 : 1)
    line(c, path, i % 6 ? col : '#fff4d6', i > 57 ? 5 : 0.48 + r() * 0.86)
  }
  for (let k = 0; k < 2; k++) {
    const y = k ? span * 0.75 : -span * 0.75
    glow(c, (-y * y) / (2 * R), y, height * 0.85, col, 3.4)
  }
  c.restore()
}

function stellarDisk(c: Ctx, r: Rng, R: number, col: number[], convection: number, activity: number) {
  const tint = rgb(col),
    blue = col[2] > 185,
    sd = r() * 153
  glow(c, 0, 0, R * 2.6, tint, 0.5)
  for (let j = 0; j < 84; j++) {
    const a = r() * TAU,
      k = 0.1 + r() ** 3
    glow(
      c,
      R * Math.cos(a),
      R * Math.sin(a),
      R * (0.13 + k * 0.63),
      tint,
      0.18 + 0.27 * r(),
      0.035 + r() * 0.2,
      a + noise(a, sd) * 0.58
    )
  }
  // Project the convective cells onto a hemisphere. Flatter stars use a finer grain.
  const N = Math.min(432, Math.ceil(R * 2)),
    pad = 6,
    size = N + pad * 2
  const s = surface(size, size),
    im = s.createImageData(size, size),
    d = im.data
  const f = convection
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const u = (2 * (x - pad)) / N - 1,
        v = (2 * (y - pad)) / N - 1,
        q = 1 - u * u - v * v
      if (q < -0.047) continue
      const z = Math.sqrt(Math.max(0, q)),
        t = 0.59 + z * 0.41
      const X = sd + (u + 0.27 * z) * f,
        Y = sd * 0.34 + (v - 0.38 * z) * f
      const j = noise(X, Y),
        k = noise(Y + 0.31, X + 0.15)
      const m = fb(X * 1.5 + k, Y * 1.5 + j),
        cell = noise(X * 3 + k * 3, Y * 3 + j * 3)
      const grain = noise(X * 12 + m * 4, Y * 12 + cell * 2)
      const spark = noise(u * 154 + sd, v * 172 - j * 2)
      const patch = clamp(1 - Math.abs(m + 0.06) * 16)
      const band = clamp((Math.abs(j) + m * 0.52 - 0.37) * 9)
      const spot = activity * band * ramp(0.07, 0.3, cell + 0.3 * grain)
      const n =
        (m * 0.68 + cell * 0.42 + grain * 0.4 + spark * 0.32 + patch * 0.079 + band * 0.11 - spot * 0.7) * (blue ? 0.77 : 1)
      const edge = clamp(1 - z * 6)
      const light = (0.71 + 0.32 * t + n) * (0.49 + 0.51 * Math.sqrt(z)) + 0.24 * edge
      const h = clamp((n - 0.065) * 1.82) * 0.84
      d[i] = (col[0] + (255 - col[0]) * h) * light + 17 * t
      d[i + 1] = (col[1] + (255 - col[1]) * h) * light + 11 * t
      d[i + 2] = (col[2] + (255 - col[2]) * h * h) * light + 8 * t
      d[i + 3] = q >= 0 ? 255 : Math.max(0, 1 + q * 24) ** 2 * 170
    }
  s.putImageData(im, 0, 0)
  const w = (R * size) / N
  c.drawImage(s.canvas, -w, -w, 2 * w, 2 * w)
  // Beaded chromosphere and wind. Concentrate it in active regions.
  for (let i = 0; i < 1500; i++) {
    const a = TAU * r(),
      u = Math.cos(a),
      v = Math.sin(a)
    const strength = 0.48 + noise(u * 9 + sd, v * 9),
      h = R * (0.006 + r() ** 3 * strength * 0.095)
    const b = a + 0.012 * Math.sin(a * 5)
    line(
      c,
      [
        [u * (R - 2), v * (R - 2)],
        [Math.cos(b) * (R + h), Math.sin(b) * (R + h)],
      ],
      i % 6 ? tint + '71' : '#ffffdc80',
      0.58 + r() * 0.88
    )
  }
  const rim = c.createRadialGradient(0, 0, R * 0.89, 0, 0, R * 1.33)
  rim.addColorStop(0, tint + '00')
  rim.addColorStop(0.22, tint + '46')
  rim.addColorStop(0.255, '#fffed384')
  rim.addColorStop(0.28, tint + '5b')
  rim.addColorStop(0.49, tint + '17')
  rim.addColorStop(1, tint + '00')
  c.save()
  c.globalCompositeOperation = 'lighter'
  ellipse(c, 0, 0, R * 1.33, R * 1.33, rim)
  c.restore()
}
function mainStar(c: Ctx, id: string, cls: string, r: Rng) {
  const kind = cls.slice(2),
    spectral = Math.max(0, 'OBAFGKM'.indexOf(cls[0]))
  const sub = (Number(cls[1]) || 0) / 10
  let col = spectra[spectral].map((v, i) => v + (spectra[spectral + 1][i] - v) * sub)
  if (id === 'gloaming_star') col = [255, 95, 31]
  if (id === 'krynns_fury') col = [251, 61, 20]
  if (id === 'nexus_star') col = [246, 83, 44]
  const giant = /^(III|II|I|Ia|Ib)$/.test(kind),
    huge = giant && kind !== 'III'
  const scale = huge ? 344 : giant ? 248 : kind === 'IV' ? 198 : 218 - 14 * spectral - sub * 19
  const R = scale * (0.92 + r() * 0.115),
    x = huge ? 895 : giant ? 808 : 716,
    y = huge ? 412 : giant ? 350 : 218 + r() * 95
  const tint = rgb(col),
    hot = spectral < 3
  sky(
    c,
    col.map((v) => v * 0.7),
    -0.56 + r() * 0.77,
    Math.floor(r() * 200)
  )
  c.save()
  c.translate(x, y)
  if (id === 'caph_star') {
    c.rotate(-0.42)
    c.scale(1.12, 0.83)
  }
  const steady = ['nexus_star', 'haven_star', 'rigel_star', 'barnard_44_star'].includes(id)
  const active = id === 'frontier_star' || id === 'pleione_star' || id === 'theta_proxima_star'
  const height = active ? 0.66 : hot ? 0.14 : giant ? 0.24 : 0.34
  if (!steady) {
    const start = id === 'frontier_star' ? 3.74 : 2.07 + r() * 2.4
    for (let i = 0; i < 6; i++) loop(c, r, i === 0 ? start : r() * TAU, R, R * height * (i ? 0.15 + r() * 0.65 : 1), tint)
  }
  stellarDisk(c, r, R, col, giant ? 3.3 : hot ? 8 : 11, hot ? 0.42 : giant ? 0.86 : 1.12)
  if (active) {
    const a = id === 'frontier_star' ? 3.74 : 3.51
    flare(c, R * Math.cos(a), R * Math.sin(a), 34, '#ffd472')
    glow(c, R * Math.cos(a), R * Math.sin(a), 310, '#ff8535', 0.49, 0.05, a + 0.15)
  }
  if (hot) glow(c, -R * 0.24, -R * 0.22, 1.76 * R, '#adcfff', 0.19)
  c.restore()
  if (id === 'sol_star') {
    // Linked umbrae sit inside a ragged penumbra above the equator.
    c.save()
    c.translate(x - 32, y - 40)
    c.rotate(-0.3)
    for (let j = 0; j < 75; j++) {
      const a = r() * TAU,
        b = r() ** 2 * 9
      const u = ((j % 3) - 1) * 13 + Math.cos(a) * b,
        v = (j % 3 === 1 ? -3 : 3) + Math.sin(a) * b * 0.68
      ellipse(c, u, v, r() * 2.1 + 0.3, r() * 2.9 + 0.5, b < 4 ? '#3c1915be' : '#873619a0', a)
    }
    c.restore()
    // The small blue point in the original scene is Earth.
    glow(c, 243, 156, 18, '#4e92ff', 0.63)
    ellipse(c, 243, 156, 3.1, 3.1, grad(c, 240, 156, 246, 156, '#102039', '#3584dd', '#dcfcff'))
  }
  if (id === 'nexus_star') {
    // The collectors all turn to the same light, in two staggered orbits.
    for (let band = 0; band < 2; band++)
      for (let j = 0; j < 7; j++) {
        const X = 219 + j * 99 + band * 16,
          Y = 60 + band * 50 + j * 24 + j * j * 3.6
        c.save()
        c.translate(X, Y)
        c.rotate(0.39 + j * 0.042)
        const w = band ? 27 : 19
        for (let k = -3; k <= 3; k++) {
          const y = k * w * 0.24,
            dx = w * (0.65 - 0.14 * Math.abs(k))
          face(
            c,
            [
              [-dx, y - w * 0.14],
              [dx, y - w * 0.14],
              [dx + w * 0.23, y],
              [dx, y + w * 0.1],
              [-dx, y + w * 0.1],
              [-dx - w * 0.23, y],
            ],
            grad(c, -w, 0, w, 0, '#e3adff', '#944da0', '#1e163a', '#351731', '#fa774b'),
            '#b08dcc',
            0.62
          )
        }
        line(
          c,
          [
            [0, -w],
            [0, w],
          ],
          '#1b1424',
          3
        )
        flare(c, 0, 0, 3, '#7eeeff')
        c.restore()
      }
  }
  if (id === 'haven_star')
    for (let i = 0; i < 10; i++) {
      const x = 105 + i * 63,
        y = 74 + i * 18 + i * i * 2.8,
        w = 7 + r() * 8
      c.save()
      c.translate(x, y)
      c.rotate(0.23 + 0.05 * i)
      face(
        c,
        [
          [-w, -3],
          [w * 0.53, -3],
          [w, 0],
          [w * 0.72, 3],
          [-w, 3],
        ],
        '#16463f',
        '#ffcf76'
      )
      for (let j = -1; j <= 1; j++)
        line(
          c,
          [
            [w * j * 0.49, -3],
            [w * j * 0.49, 3],
          ],
          '#d3913a',
          1.4
        )
      glow(c, -w, 0, 12, '#76dcf7', 0.89, 0.19)
      c.restore()
    }
  if (id === 'algol_star') {
    // Eclipsing inner pair, the much fainter third component beyond it.
    c.save()
    c.translate(x - 141, y + 13)
    glow(c, 0, 0, 154, '#ff9a57', 0.4)
    ellipse(c, 0, 0, 88, 88, grad(c, -88, 0, 88, 0, '#65392b', '#251523', '#080c16', '#733530', '#ffb257'))
    c.restore()
    flare(c, 302, 146, 10, '#f6dfad')
  }
  if (id === 'alpha_centauri_a' || id === 'sirius_a')
    flare(c, 272, 155, id === 'sirius_a' ? 8 : 15, id === 'sirius_a' ? '#bce4ff' : '#ffb761')
}

function hole(c: Ctx, id: string, r: Rng) {
  const pair = id === 'the_maw' || id === 'alzirr_a',
    donor = id === 'alzirr_a'
  const thin = id === 'the_tithe',
    quiet = id === 'swallowed_core' || id === 'the_devoured_center'
  const x = donor ? 297 : 671,
    y = donor ? 183 : 265
  const sx = donor ? 800 : 175,
    sy = donor ? 352 : 145
  const scale = donor ? 0.51 : pair ? 0.88 : 1
  sky(c, [109, 78, 136], -0.55, 32 + r() * 120)
  if (pair) {
    // The same binary as seen from two different orbits.
    c.save()
    c.translate(sx, sy)
    stellarDisk(c, r, donor ? 204 : 61, [255, 152, 50], 3.1, 0.52)
    c.restore()
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 138; j++) {
      const a = r() - 0.5,
        k = r() - 0.5
      c.beginPath()
      c.moveTo(sx + (donor ? -163 : 51), sy + a * (donor ? 180 : 62))
      c.bezierCurveTo(
        sx + (donor ? -275 : 104),
        sy + k * 16,
        x + (donor ? 203 : -365),
        y + k * 55 + (donor ? 33 : -18),
        x + (donor ? 93 : -162) + k * 38,
        y + (donor ? 26 : -35) + a * 16
      )
      c.strokeStyle = j % 4 ? '#ff8b310e' : '#ff4e1c13'
      c.lineWidth = j % 7 ? 0.8 + r() * 1.3 : 8
      c.stroke()
    }
    c.restore()
  }
  c.save()
  c.translate(x, y)
  c.rotate(pair ? 0.16 : thin ? -0.065 : -0.19 + r() * 0.16)
  c.scale(scale, scale)
  glow(c, 0, 0, 315, '#8244b4', 0.37)
  const R = quiet ? 132 : 99
  // Background stars stretch tangentially near the shadow.
  for (let i = 0; i < 800; i++) {
    const a = r() * TAU,
      d = R * (1.03 + 2.4 * r() ** 2)
    c.beginPath()
    c.arc(0, 0, d, a, a + 0.004 + r() ** 2 * 0.13 * (R / d) ** 5)
    c.lineWidth = 0.35 + r() ** 5 * 1.4
    c.strokeStyle = i % 3 ? '#aadfff88' : '#f6e6ffb4'
    c.stroke()
  }
  glow(c, 0, 0, R * 2.45, '#ff6e34', quiet ? 0.24 : 0.69)
  ellipse(c, 0, 0, R + 4, R + 4, '#04030c')
  // The back of the accretion disk appears on both sides of the shadow.
  const angle = thin ? 0.017 : quiet ? 0.063 : 0.14
  const maxR = quiet ? 214 : 377
  const rim = grad(c, -maxR, 0, maxR, 0, '#fb491c00', '#d74418', '#ff7944', '#ffb36c', '#fffadf', '#ff9856', '#c42e1200')
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let l = 0; l < 3; l++) {
    const front = l === 2
    for (let j = 0; j < 244; j++) {
      const t = j / 244,
        D = R * (1.17 + 0.035 * r()) + (maxR - R * 1.21) * t
      const h = R * (1.05 + t * (l === 0 ? 0.67 : 0.25))
      const path: Pt[] = []
      for (let i = 0; i <= 84; i++) {
        const a = (i * Math.PI) / 84,
          X = -D * Math.cos(a),
          s = Math.sin(a)
        let Y = angle * D * s
        if (!front) {
          const lift = h * (1 - 0.09 * t) - Y
          Y += lift * Math.exp(-0.35 * (X / h) ** 2 - 0.18 * (X / h) ** 4) * s ** 0.65
          if (l === 0) Y = -Y
        }
        path.push([X, Y + noise(i * 0.23, j * 0.05) * (front ? 6 : 2)])
      }
      if (front && j % 3 === 0) {
        c.globalAlpha = (1 - t) * 0.086
        line(c, path, '#ff6c16', 11)
      }
      c.globalAlpha = (0.04 + 0.28 * r() ** 2) * (1 - t) ** 1.5 * (quiet ? 0.39 : thin ? 0.58 : 1) * (l === 1 ? 0.46 : 1)
      c.lineWidth = (front ? 1.65 : 1.12) * (r() * 0.9 + 0.65)
      line(c, path, j % 9 ? rim : '#ffd8ab', c.lineWidth)
    }
  }
  c.globalAlpha = 1
  for (const d of [R - 0.8, R + 2, R + 6]) {
    c.beginPath()
    c.arc(0, 0, d, 0, TAU)
    c.strokeStyle = d < R ? '#faf8c4' : '#ee78217a'
    c.lineWidth = d < R ? 0.94 : 1.4
    c.stroke()
  }
  c.restore()
  glow(c, 47, R * angle * 1.8, 344, '#ff6527', quiet ? 0.26 : 0.69, 0.14)
  glow(c, 115, 15, 94, '#ffd088', quiet ? 0.18 : 0.7, 0.34)
  if (pair) flare(c, donor ? 197 : -187, donor ? 20 : -8, 21, '#ffa145')
  c.restore()
}

// A turbulent shell, computed once at reduced resolution for a stellar wind or remnant.
function shell(c: Ctx, r: Rng, hue: number[], scale: number, wind: boolean) {
  const size = 340,
    s = surface(size, size),
    im = s.createImageData(size, size),
    d = im.data,
    sd = r() * 129
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const u = x / 170 - 1,
        v = y / 170 - 1,
        rho = Math.sqrt(u * u + v * v)
      if (rho > 1) continue
      const a = Math.atan2(v, u),
        f = fb(3 * u, 3 * v + sd)
      const m = fb(8 * u + 2 * f + sd, 8 * v + f),
        g = noise(u * 40 + sd, v * 40 + 3 * m)
      const h = rho + 0.28 * f + 0.13 * m + 0.014 * g
      const fold = Math.abs(h - 0.66 - 0.11 * Math.cos(a * 2 + sd))
      const knot = 0.62 + f + 0.8 * m + g * 0.25,
        thin = 1 / (1 + fold * fold * 1350)
      const front = wind ? 0.4 * Math.abs(Math.sin(h * 23 + a)) ** 5 : 0.19
      const alpha = clamp((front + thin * 1.4 + (1 / (1 + fold * fold * 48)) * 0.48) * knot) * (1 - ramp(0.78, 1, rho))
      d[i] = hue[0] + 125 * m + 105 * thin
      d[i + 1] = hue[1] + 64 * f + 66 * thin
      d[i + 2] = hue[2]
      d[i + 3] = alpha * 214
    }
  s.putImageData(im, 0, 0)
  c.drawImage(s.canvas, -scale, -scale, 2 * scale, 2 * scale)
}
function compact(c: Ctx, id: string, cls: string, r: Rng) {
  const wolf = cls === 'WR',
    ns = cls === 'NS',
    magnet = id === 'the_lamp'
  sky(c, wolf ? [83, 63, 175] : [49, 103, 150], -0.37, r() * 74)
  c.save()
  c.translate(697, 259)
  if (wolf) {
    shell(c, r, [136, 108, 250], 354, true)
    for (let i = 0; i < 360; i++) {
      const a = r() * TAU,
        k = r() ** 2
      glow(
        c,
        51 * Math.cos(a),
        51 * Math.sin(a),
        58 + 249 * k,
        i % 3 ? '#6d98ff' : '#ac66ff',
        0.12 + r() * 0.16,
        0.018 + k * 0.064,
        a
      )
    }
    stellarDisk(c, r, id === 'regor_star' ? 49 : 69, [151, 194, 255], 8, 0)
    if (id === 'regor_star') {
      c.save()
      c.translate(-270, -66)
      stellarDisk(c, r, 86, [144, 180, 255], 9, 0)
      c.restore()
      for (let i = 0; i < 32; i++) {
        c.beginPath()
        c.moveTo(-244, 187)
        c.quadraticCurveTo(-38, -17 + r() * 38, -174, -278)
        c.strokeStyle = '#cbdeff27'
        c.lineWidth = 0.58 + r() * 1.47
        c.stroke()
      }
    }
    flare(c, 0, 0, 106, '#c6eaff')
  } else if (ns) {
    const faint = ['pale_ember', 'picked_over_star', 'crush_vector_star', 'crushing_core_star'].includes(id)
    if (!faint) shell(c, r, [83, 116, 219], 274, false)
    c.rotate(-0.45 + r() * 1.45)
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let j = 0; j < (magnet ? 95 : 32); j++) {
      const a = (magnet ? 202 : 115) * r() + 16,
        s = j % 2 ? 1 : -1,
        b = (r() - 0.5) * a * 0.8
      c.beginPath()
      c.moveTo(-5, -7)
      c.bezierCurveTo(a * s + b, -a * 1.28, a * s - b, a * 1.28, 4, 7)
      c.strokeStyle = j % 2 ? '#82e1ff47' : '#8672f552'
      c.lineWidth = 0.43 + r() ** 4 * 1.4
      c.stroke()
    }
    for (const s of [-1, 1]) {
      const beam = grad(c, 0, 0, 0, 366 * s, '#e2ffff', '#51bcff', '#2365dc00')
      for (let j = 0; j < (faint ? 9 : 48); j++) {
        const x = (r() - 0.5) * (magnet ? 24 : 56)
        c.globalAlpha = 0.07 + r() * 0.21
        line(
          c,
          [
            [0, 0],
            [x, 360 * s],
          ],
          beam,
          0.34 + r() * 1.52
        )
      }
      c.globalAlpha = faint ? 0.25 : 0.8
      glow(c, 0, s * 65, 264, '#3b97ff', 0.93, 0.11, Math.PI * 0.5)
      glow(c, 0, s * 93, 215, '#a4feff', 0.85, 0.019, Math.PI * 0.5)
    }
    c.restore()
    flare(c, 0, 0, faint ? 22 : 48, '#a3f0ff')
  } else {
    const pale = id === 'the_pale' || id === 'the_pearl'
    if (!pale) shell(c, r, [43, 115, 168], 261, false)
    glow(c, 0, 0, 292, '#447fff', 0.7)
    for (let i = 0; i < 86; i++) glow(c, 0, 0, 45 + r() * 165, '#a6deff', 0.095, 0.009 + r() * 0.032, r() * Math.PI)
    glow(c, 0, 0, 309, '#9adfff', 0.89, 0.011, -0.35)
    flare(c, 0, 0, pale ? 28 : 62, '#bddfff')
    ellipse(c, 0, 0, 13, 13, '#ffffff')
    if (id === 'whitecap_star') {
      // At the opposite end of the system, the silhouette of the Spindle.
      c.translate(-334, 84)
      c.rotate(0.28)
      face(
        c,
        [
          [0, -51],
          [-4, 64],
          [4, 64],
        ],
        '#7c8593'
      )
      for (let j = 0; j < 6; j++) {
        const w = 7 + j * 4
        ellipse(c, 0, -34 + j * 15, w, w * 0.22, grad(c, -w, 0, w, 0, '#192335', '#333546', '#97c6f1'))
        ellipse(c, 0, -36 + j * 15, w, w * 0.18, '#b9c9dd')
      }
    }
  }
  c.restore()
}
export function star(c: Ctx, id: string, cls: string) {
  const r = seeded('emission:' + id)
  if (cls === 'BH' || id === 'alzirr_a') hole(c, id, r)
  else if (['WR', 'NS', 'DA'].includes(cls)) compact(c, id, cls, r)
  else mainStar(c, id, cls, r)
}

export function wormhole(c: Ctx, id: string, type: string) {
  const r = seeded(id),
    exit = type === 'wormhole_exit',
    dead = type === 'wormhole_collapsed'
  const col = exit ? '#ffb25a' : dead ? '#82a4cb' : '#62caff'
  const X = 673,
    Y = 258
  sky(c, exit ? [164, 98, 54] : [62, 87, 172], -0.26, 148)
  c.save()
  c.translate(X, Y)
  c.rotate(-0.54)
  // The paired mouths twist in opposite directions. The collapsed one has no throat.
  c.scale(exit ? -1 : 1, dead ? 0.51 : 0.85)
  const size = 426,
    s = surface(size, size),
    im = s.createImageData(size, size),
    d = im.data
  const sd = r() * 50
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const u = x / (size / 2) - 1,
        v = y / (size / 2) - 1,
        R = Math.sqrt(u * u + v * v)
      if (R > 1) continue
      const a = Math.atan2(v, u),
        t = a + 3.4 * (1 - R) ** 2
      const q = Math.sin(t * 4),
        p = Math.cos(t * 4)
      const m = fb(q * 1.1 + sd, p * 1.1 + R * 6),
        k = noise(u * 19 + q, v * 19 + p),
        n = fb(q * 2 + m * 3 + sd, p * 2 + R * 11)
      const wave = clamp(0.38 + 0.67 * p + n + 1.4 * m)
      const rad = R - 0.297 + 0.044 * m + 0.019 * k
      const rim = 1 / (1 + rad * rad * 9600),
        shock = 1 / (1 + rad * rad * 193)
      const rays = wave * clamp(1.2 - R * 1.37) * (1 + 1.64 * n)
      const strength = dead ? ramp(-0.25, 0.34, m + n * 0.45) * 0.61 : 1
      const dust = clamp(0.51 + k + 0.51 * n)
      const h = clamp(0.99 * rim + shock * dust + rays * 0.71)
      const alpha = clamp((shock * 1.1 + rim + 1.21 * rays + 0.12) * strength) * ramp(1, 0.52, R)
      if (exit) {
        d[i] = 165 + 175 * h
        d[i + 1] = 58 + 188 * h
        d[i + 2] = 48 + 176 * h * h
      } else {
        d[i] = 32 + 157 * h * h
        d[i + 1] = 61 + 150 * h
        d[i + 2] = 118 + 180 * h
      }
      d[i + 3] = alpha * 255
      if (!dead && rad < 0) {
        const fade = ramp(-0.183, 0, rad)
        const core = exit ? 255 : 3
        d[i] = core + (d[i] - core) * fade
        d[i + 1] = core + (d[i + 1] - core) * fade
        d[i + 2] = core + (d[i + 2] - core) * fade
        d[i + 3] = 255
      }
    }
  s.putImageData(im, 0, 0)
  c.drawImage(s.canvas, -334, -334, 668, 668)
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 980; i++) {
    const a = r() * TAU,
      R = 92 + r() ** 2 * 162
    if (dead && Math.cos(a * 3) < -0.45) continue
    const drift = (0.05 + 0.62 * r() ** 5) * (dead ? 0.51 : 1)
    const path: Pt[] = []
    const n = R < 106 ? 0.04 : 0.3
    for (let j = 0; j <= 10; j++) {
      const t = a + (drift * j) / 10,
        k = R * (1 + (n * drift * j) / 10)
      path.push([Math.cos(t) * k, Math.sin(t) * k])
    }
    c.globalAlpha = (0.04 + 0.77 * r() ** 4) * clamp(1 - (R - 92) / 165) * (dead ? 0.54 : 1)
    line(c, path, i % 5 ? col : '#fff4eb', 0.35 + r() * 0.73)
  }
  c.restore()
  if (!dead) {
    glow(c, 0, 0, 201, col, 0.52)
    if (exit) flare(c, 0, 0, 81, '#ffcc89')
    else {
      for (let i = 0; i < 123; i++) {
        const a = r() * TAU,
          R = 74 * r()
        ellipse(c, R * Math.cos(a), R * Math.sin(a), 0.34 + r() * 0.84, 0.68, i % 3 ? '#89bcf7' : '#ffdcaf')
      }
      ellipse(c, 0, 0, 55, 55, '#04081781')
    }
  }
  for (let j = 0; j < 9; j++) {
    const a = r() * TAU,
      R = 99 + r() * 35
    flare(c, R * Math.cos(a), R * Math.sin(a), dead ? 3 : 3 + r() ** 3 * 9, col)
  }
  c.restore()
}
