import { type Ctx, type Pt, TAU, seeded, ellipse, line, face, grad, sky, glow, flare } from './paint'
import { solarian } from './central'

export function faction(c: Ctx, tag: string, col: string) {
  sky(c, [54, 152, 157], 0.32, 111)
  glow(c, 693, 246, 282, col, 0.14)
  const { block, project, mast, hull, dark, slate, white } = solarian(c, 'dock')
  const paint = [col, '#23536a', '#19304b', '#f1fdff']
  c.save()
  c.translate(18, 21)
  for (const back of [true, false]) {
    for (const side of [false, true]) {
      const xy = (t: number, v: number): Pt => (side ? [v, t] : [t, v])
      const s = back ? -1 : 1
      const deck = (t: number, v: number, w: number, d: number, z: number, h: number, mat: string[]) =>
        block(...xy(s * t, v), z, side ? d : w, side ? w : d, h, mat, 5, true)
      deck(171, 0, 183, 44, -16, 24, slate)
      for (let k = 0; k < 5; k++) {
        deck(123 + 23 * k, 0, 21, 41, 8, 5, k === 3 ? paint : hull)
        deck(123 + 23 * k, 0, 18, 21, 13, 3, dark)
      }
      deck(233, 0, 40, 118, -24, 32, slate)
      for (const v of [-46, 46]) {
        deck(241, v, 53, 27, 7, 12, white)
        deck(239, v, 9, 28, 19, 2, paint)
        glow(c, ...project(...xy(268 * s, v), 19), 16, col, 0.78)
      }
      deck(233, 0, 29, 56, 6, 8, dark)
      for (const x of [220, 246]) line(c, [project(...xy(x * s, 22), 15), project(...xy(x * s, -22), 15)], col, 2)
    }
    if (back) {
      for (let k = 0; k < 8; k++) {
        const w = k < 2 ? 128 + k * 30 : 189
        block(0, 0, -93 + k * 11, w, w, 11, k % 2 ? slate : dark, w * 0.28, true)
      }
      block(0, 0, -5, 220, 220, 44, hull, 63, true)
      block(0, 0, 39, 223, 223, 6, paint, 64)
      block(0, 0, 45, 224, 224, 13, slate, 65, true)
      block(0, 0, 58, 209, 209, 6, white, 61)
      block(0, 0, 64, 166, 166, 6, dark, 48)
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8,
          x = 91 * Math.cos(a),
          y = 91 * Math.sin(a)
        block(x, y, 63, 16, 16, 17, hull, 4)
        mast(x, y, 80, k === 6 ? 78 : 29)
      }
      block(0, -11, 69, 123, 90, 37, slate, 19, true)
      block(0, -11, 106, 127, 95, 5, paint, 20)
      block(0, -11, 111, 126, 94, 11, hull, 20, true)
      block(0, -12, 122, 97, 67, 3, dark, 16)
      c.save()
      c.transform(0.84, 0.264, -0.54, 0.505, ...project(0, -12, 126))
      c.fillStyle = col
      c.font = 'bold 28px Arial'
      c.textAlign = 'center'
      c.fillText(tag, 0, 10, 80)
      c.restore()
    }
  }
  c.restore()
}
export function mobile(c: Ctx) {
  sky(c, [180, 113, 66], -0.48, 122)
  glow(c, 244, 115, 262, '#fea95b', 0.45)
  flare(c, 244, 115, 38, '#ffce89')
  const { block, project: p, mast, hull, white, slate, gold, rand } = solarian(c, 'civitas')
  c.save()
  c.translate(613, 291)
  c.rotate(-0.61)
  c.translate(-646, -274)
  for (let j = 0; j < 3; j++) {
    const y = -61 + j * 60
    for (const z of [-24, 16]) {
      glow(c, ...p(372, y, z), 130, '#ffb679', 0.8, 0.16, 0.31)
      glow(c, ...p(343, y, z), 51, '#e6faff', 0.97, 0.35, 0.31)
      block(277, y, z - 16, 113, 50, 34, hull, 10)
      block(312, y, z + 18, 12, 49, 2, gold, 2)
    }
  }
  block(-14, 0, -61, 572, 122, 87, slate, 18, true)
  for (let k = 0; k < 6; k++) {
    const x = -265 + 96 * k
    block(x, 58, -41, 93, 59, 62, k === 0 || k === 5 ? hull : slate, 9, true)
    block(x, 58, 21, 78, 51, 6, hull, 7)
    if (k > 0 && k < 4) {
      const bay = (w: number, h: number, color: string) =>
        face(c, [p(x - w, 88, -10 - h), p(x + w, 88, -10 - h), p(x + w, 88, -10 + h), p(x - w, 88, -10 + h)], color, '#b08c65')
      bay(38, 21, '#47536a')
      bay(35, 19, '#15202e')
      bay(32, 16, '#070913')
      for (const z of [-21, 2]) {
        line(c, [p(x - 29, 88, z), p(x + 29, 88, z)], '#526073', 2)
        for (let a = -28; a < 30; a += 4) if (rand() > 0.21) line(c, [p(x + a, 88, z), p(x + a + 2, 88, z)], '#ffda8f', 1.1)
      }
      line(c, [p(x - 27, 88, -15), p(x + 9, 88, -15)], '#7d8793', 3.2)
      glow(c, ...p(x - 12, 88, -15), 17, '#ffbd66', 0.52)
    }
    block(x, 0, 25, 94, 98, 11, white, 9, true)
    for (const y of [-26, 26]) block(x, y, 36, 89, 45, 6, hull, 6)
  }
  for (const [x, w, z] of [
    [42, 364, 42],
    [81, 260, 61],
    [86, 141, 80],
  ]) {
    block(x, 0, z, w, 86, 15, slate, 14, true)
    block(x, 0, z + 15, w, 84, 4, white, 13)
    for (let j = 0; j < 12; j++) block(x + (rand() - 0.5) * (w - 20), (rand() - 0.5) * 70, z + 19, 12, 9, rand() * 8 + 1, hull, 2)
  }
  for (const [x, y, z] of [
    [-179, 12, 42],
    [-74, -27, 61],
    [149, -17, 99],
    [221, 0, 61],
  ]) {
    block(x, y, z, 30, 29, 16, hull, 3, true)
    for (let i = -1; i < 2; i++) mast(x + 8 * i, y, z + 16, 42 - 9 * i)
  }
  for (let i = 0; i < 9; i++) {
    const w = 63 * Math.sqrt(1 - (i / 9) ** 2)
    block(39, 0, 100 + i * 2.7, w, w, 3, i === 2 ? gold : hull, w * 0.29, i === 1)
  }
  mast(39, 0, 124, 22)
  glow(c, ...p(-135, -54, 41), 111, '#ffb65d', 0.37)
  c.restore()
}
function truss(c: Ctx, x: number, len: number) {
  for (let i = 0; i < len; i += 18) {
    const a = x + i,
      b = a + 18
    line(
      c,
      [
        [a, 8],
        [b, -8],
        [b, 8],
        [a, -8],
      ],
      '#51617a',
      2.7
    )
    line(
      c,
      [
        [a, 8],
        [b, -8],
        [b, 8],
      ],
      '#c9d4dd',
      0.76
    )
  }
  for (const y of [-10, 10]) {
    line(
      c,
      [
        [x, y],
        [x + len, y],
      ],
      '#425066',
      5
    )
    line(
      c,
      [
        [x, y - 2],
        [x + len, y - 2],
      ],
      '#d1d5d9',
      1
    )
  }
}
function moduleHull(c: Ctx, x: number, y: number, w: number, h: number) {
  const k = Math.min(h * 0.23, 12)
  const edge: Pt[] = [
    [x, y - h],
    [x + w, y - h],
    [x + w + 4, y - h * 0.54],
    [x + w + 4, y + h * 0.6],
    [x + w, y + h],
    [x, y + h],
  ]
  face(
    c,
    edge,
    grad(c, 0, y - h, 0, y + h, '#51647e', '#fef5d7', '#b8bbc1', '#717d92', '#283752', '#131e35', '#3a455a'),
    '#0f1b2a'
  )
  ellipse(c, x, y, k, h, grad(c, x - k, 0, x + k, 0, '#cbbfa7', '#445878', '#152139'))
  ellipse(c, x, y, k * 0.77, h * 0.79, '#192639')
  for (const t of [0.11, 0.2, 0.53, 0.89]) {
    line(
      c,
      [
        [x + w * t, y - h],
        [x + w * t - 2, y - h * 0.63],
        [x + w * t - 2, y + h * 0.62],
        [x + w * t, y + h],
      ],
      '#162039bf',
      1.8
    )
    line(
      c,
      [
        [x + w * t, y - h * 0.63],
        [x + w * t, y + h * 0.52],
      ],
      '#e0fdff9f',
      1
    )
  }
  line(
    c,
    [
      [x + 0.22 * w, y + h * 0.04],
      [x + w * 0.48, y + h * 0.04],
    ],
    '#eea240',
    2
  )
  for (let i = 0; i < w * 0.31; i += 4) {
    c.fillStyle = '#ffe199'
    c.fillRect(x + w * 0.56 + i, y + h * 0.31, 1.9, 1.4)
  }
}
export function outpost(c: Ctx) {
  sky(c, [66, 105, 165], -0.49, 175)
  c.save()
  c.translate(629, 280)
  c.rotate(-0.35)
  truss(c, -252, 504)
  for (const s of [-1, 1]) {
    const x = s * 202
    line(
      c,
      [
        [x, -162],
        [x, 162],
      ],
      '#bfc2c3',
      4
    )
    for (const j of [-1, 1]) {
      const y = j * 99
      c.save()
      c.translate(x, y)
      c.transform(1, 0.1, -0.06, 1, 0, 0)
      for (let i = 0; i < 3; i++) {
        const v = i * 49 - 71
        c.fillStyle = grad(c, -43, v, 43, v + 45, '#172252', '#315099', '#617bc3', '#1e417b', '#132344')
        c.fillRect(-46, v, 92, 46)
        c.strokeStyle = '#dee5dc'
        c.lineWidth = 1.1
        c.strokeRect(-46, v, 92, 46)
        for (let a = -40; a < 46; a += 6)
          line(
            c,
            [
              [a, v],
              [a, v + 46],
            ],
            '#b9d9ff67',
            0.6
          )
        for (let a = 7; a < 46; a += 7)
          line(
            c,
            [
              [-46, v + a],
              [46, v + a],
            ],
            '#d8d2a686',
            0.7
          )
        line(
          c,
          [
            [0, v],
            [0, v + 46],
          ],
          '#c5b997',
          1.6
        )
      }
      c.restore()
    }
    moduleHull(c, x - 22, 0, 43, 18)
  }
  moduleHull(c, -131, 0, 251, 13)
  for (const [x, w, h] of [
    [68, 57, 25],
    [-18, 76, 39],
    [-119, 91, 31],
    [-138, 13, 17],
  ])
    moduleHull(c, x, 0, w, h)
  for (const x of [-100, 83]) {
    line(
      c,
      [
        [x, 8],
        [x + 6, 86],
        [x + 16, 86],
      ],
      '#627487',
      7
    )
    line(
      c,
      [
        [x - 2, 10],
        [x + 3, 83],
        [x + 14, 83],
      ],
      '#d6d8cd',
      1.4
    )
    line(
      c,
      [
        [x - 4, 20],
        [x + 8, 61],
      ],
      '#cf9d54',
      2
    )
    flare(c, x + 13, 86, 4, '#ff8042')
  }
  ellipse(c, -65, 29, 44, 24, grad(c, 0, 6, 0, 52, '#ffd28c', '#e59432', '#9e5221', '#402323', '#633522'))
  for (let j = -2; j <= 2; j++) {
    const x = -65 + j * 14,
      h = 24 * Math.sqrt(1 - ((j * 14) / 44) ** 2)
    const strap: Pt[] = [
      [x, 29 - h],
      [x - 4, 24],
      [x - 4, 36],
      [x, 29 + h],
    ]
    line(c, strap, '#362d29', 4)
    line(c, strap, '#a6927a', 1.5)
  }
  face(
    c,
    [
      [-19, -28],
      [64, -28],
      [72, -18],
      [72, 30],
      [65, 40],
      [-19, 40],
      [-27, 28],
      [-27, -18],
    ],
    grad(c, 0, -28, 0, 40, '#f6dfb2', '#9cabb7', '#58657c', '#172540', '#394b60'),
    '#1b2d48'
  )
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#15202f', '#7e8e9d', '#293952'][j]
    c.fillRect(-17 + j * 3, -17 + j * 3, 80 - 6 * j, 47 - 6 * j)
  }
  for (let x = -8; x < 55; x += 10) {
    line(
      c,
      [
        [x, -8],
        [x, 22],
      ],
      '#162336',
      3
    )
    line(
      c,
      [
        [x + 2, -8],
        [x + 2, 22],
      ],
      '#4d6480',
      1
    )
  }
  line(
    c,
    [
      [-13, 6],
      [60, 6],
    ],
    '#cdb887',
    4
  )
  ellipse(c, 22, 6, 11, 11, '#0a192c')
  ellipse(c, 22, 6, 8, 8, '#897461')
  flare(c, 22, 6, 5, '#5affee')
  line(
    c,
    [
      [28, -34],
      [24, -83],
    ],
    '#a9b7c6',
    6
  )
  c.translate(22, -96)
  c.rotate(-0.64)
  ellipse(c, 0, 5, 50, 23, grad(c, -50, 0, 51, 0, '#fff0bf', '#9db3c9', '#222c4b'))
  ellipse(c, 0, 0, 52, 19, grad(c, 0, -19, 0, 17, '#98aecf', '#42557a', '#bfc7ca', '#ffedcf'))
  for (let a = -42; a < 50; a += 21)
    line(
      c,
      [
        [a, 3],
        [0, -36],
      ],
      '#d6cdbb',
      1.5
    )
  flare(c, 0, -36, 4, '#7edcff')
  c.restore()
}

export function gate(c: Ctx, on: boolean) {
  sky(c, [56, 89, 151], -0.32, 130)
  const r = seeded('echo cells')
  const light = on ? '#63eaff' : '#ff853e'
  c.save()
  c.translate(598, 277)
  c.rotate(-0.26)
  truss(c, 86, 216)
  for (const j of [0, 1, 2, 3]) {
    const x = 154 + 35 * j,
      s = j % 2 ? 1 : -1
    line(
      c,
      [
        [x + 13, s * 8],
        [x + 13, s * 25],
      ],
      '#a4b3c2',
      9
    )
    moduleHull(c, x, s * 32, 32, 16)
  }
  moduleHull(c, 275, 0, 27, 17)
  flare(c, 304, 0, 4, '#ff8b47')
  const pt = (a: number, R: number, z = 0): Pt => [R * 0.52 * Math.cos(a) + z, R * Math.sin(a)]
  // Behind the cage, the far edge of the hoop shows above and below the opening.
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48,
      b = a + TAU / 48
    face(c, [pt(a, 175, -43), pt(b, 175, -43), pt(b, 213, -43), pt(a, 213, -43)], '#283b52', '#728196')
  }
  // The lane runs back behind the leading glass ring.
  if (on) {
    c.save()
    c.scale(0.52, 1)
    const g = c.createRadialGradient(-48, 9, 0, 0, 0, 182)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.08, '#afffff')
    g.addColorStop(0.27, '#279deb')
    g.addColorStop(0.68, '#1d368ccf')
    g.addColorStop(1, '#1dfcffd4')
    ellipse(c, 0, 0, 183, 183, g)
    for (let i = 0; i < 360; i++) {
      const a = r() * TAU,
        R = 176 * r() + 5,
        s = 1 - R / 190
      const linePt = (t: number): Pt => [-47 * s + (R + t) * Math.cos(a) + t * 0.21, (R + t) * Math.sin(a)]
      line(c, [linePt(0), linePt(r() ** 3 * 56 + 1)], i % 3 ? '#b0f7ff63' : '#3466d4c2', r() * 1.1 + 0.35)
    }
    for (let i = 0; i < 18; i++) {
      const R = 176 - i * 9,
        a = i * 1.3489
      c.beginPath()
      c.arc(-47 * (1 - R / 190), 0, R, a, a + 4.5)
      c.strokeStyle = i % 3 ? '#26e6fe55' : '#e4fcff80'
      c.lineWidth = 1.7
      c.stroke()
    }
    c.restore()
    flare(c, -24, 0, 57, '#6ae7ff')
  }
  const step = TAU / 48
  for (let j = 0; j < 48; j++) {
    const a = j * step,
      b = a + step
    const R = Math.cos(a) > 0 ? 176 : 213
    const p = pt(a, R),
      q = pt(b, R)
    face(
      c,
      [p, q, pt(b, R, -43), pt(a, R, -43)],
      grad(c, ...p, ...pt(a, R, -43), '#aab8c2', '#162339', '#111925', '#495a67', '#1a283e'),
      '#7d8c9d'
    )
    for (const z of [-37, -27, -18, -12]) {
      line(c, [pt(a, R, z), pt(b, R, z)], z === -27 ? light : '#77818b', z === -27 ? 2 : 0.7)
    }
  }
  for (let j = 0; j < 48; j++) {
    const a = j * step,
      b = a + step * 0.944,
      m = (a + b) * 0.5
    const R = j % 4 === 0 ? 236 : 216 + (j % 2) * 4
    const p = pt(a, 173),
      q = pt(b, 173)
    face(
      c,
      [p, q, pt(b, R), pt(a, R)],
      grad(c, ...p, ...pt(a, R), '#8993a3', '#51637c', '#253552', '#131c29', '#5c7993'),
      '#8c9eac'
    )
    const k = a + step * 0.16,
      t = b - step * 0.16
    face(
      c,
      [pt(k, 180), pt(t, 180), pt(t, 208), pt(k, 208)],
      grad(c, ...pt(k, 180), ...pt(t, 208), '#97bee4', '#4c7692', '#e5f7fc', '#061225', '#134562'),
      '#07112d'
    )
    line(c, [p, q], on ? '#abffff' : '#99b4bb', 2.3)
    if (j % 4 === 0) {
      face(
        c,
        [pt(k, 164), pt(t, 164), pt(t, R), pt(k, R)],
        grad(c, ...pt(k, 164), ...pt(t, R), '#302b30', '#9b6954', '#e5a453', '#765435', '#292938'),
        '#251f28'
      )
      line(c, [pt(m, 182), pt(m, 229)], '#2e3041', 3.5)
      flare(c, ...pt(m, 171), on ? 10 : 4, light)
    }
  }
  if (on) glow(c, 1, 0, 278, '#2984f4', 0.38, 0.7)
  c.restore()
}
