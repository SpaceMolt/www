import { type Ctx, type Pt, TAU, sky, line, glow, ellipse, grad, flare, seeded, face, clamp } from './paint'

export function spindle(c: Ctx) {
  sky(c, [83, 124, 172], -0.54, 69)
  const rand = seeded('whitecap')
  const sx = 592,
    sy = 106
  glow(c, sx, sy, 345, '#75bcff', 0.62)
  glow(c, sx, sy, 148, '#91baff', 0.7)
  for (let i = 0; i < 68; i++) {
    glow(c, sx, sy, 40 + rand() * 208, '#9ec6ff', 0.095, 0.012 + rand() * 0.05, rand() * Math.PI)
  }
  glow(c, sx, sy, 242, '#95d6ff', 0.84, 0.008, -0.21)
  flare(c, sx, sy, 49, '#c1eaff')
  ellipse(c, sx, sy, 12, 12, '#ffffff')
  c.save()
  c.translate(711, 247)
  c.rotate(0.28)
  const cap = grad(c, -30, 0, 22, 0, '#f6f5df', '#bbc6cb', '#6c6f7a', '#292939', '#151424', '#453e42')
  function width(y: number) {
    return 2 + (y + 209) * 0.068
  }
  function spine(y: number, t: number): Pt {
    return [width(y) * t, y]
  }
  function shaft() {
    face(
      c,
      [
        [0, -231],
        [44, 438],
        [-46, 438],
      ],
      cap,
      '#a0b9cc'
    )
    for (let i = 0; i < 27; i++) {
      const t = i / 13.5 - 1
      const y0 = -222 + rand() * 80,
        y1 = 370 + rand() * 98
      const pts: Pt[] = []
      for (let j = 0; j <= 10; j++) pts.push(spine(y0 + ((y1 - y0) * j) / 10, t + rand() * 0.08))
      line(c, pts, i % 3 ? '#050b1b66' : '#e1efff66', 0.45 + rand() ** 3 * 2)
    }
    for (let i = 0; i < 270; i++) {
      const t = rand() * 2 - 1,
        y = rand() * 620 - 202
      line(c, [spine(y, t), spine(y + 3 + rand() * 45, t - 0.028)], t < -0.74 ? '#fff7e8' : '#0f192670', rand() * 1.5)
    }
  }
  // Stone courses. Each block has an illuminated crown, an exposed cut and a weathered outer face.
  function ring(y: number, r: number, index: number, front: boolean) {
    const rand = seeded('course' + index + front)
    const h = r * 0.19,
      hole = r * 0.49,
      s = 0.19 + 0.012 * index
    const n = 34,
      step = TAU / n,
      start = 3.05
    function pt(a: number, rad: number, z = 0): Pt {
      return [Math.cos(a) * rad, y + Math.sin(a) * rad * s + z]
    }
    function block(j: number) {
      if (index === 0 && j > 20 && j < 32) return
      const a = start + j * step,
        b = a + step - 0.003
      const k = (a + b) * 0.5
      const rr = r * (1 + rand() * 0.024),
        off = (rand() - 0.5) * h * 0.06
      const surf = clamp(-Math.cos(k) * 0.8 + 0.21 + rand() * 0.16)
      const tone = 0.58 + rand() * 0.42
      const col = (v: number, d: number) =>
        'rgb(' + [26 + v * 183 + d, 28 + v * 180 + d, 36 + v * 164 + d].map(Math.round).join(',') + ')'
      const p = pt(a, rr, off),
        q = pt(b, rr, off),
        u = pt(a, hole, off),
        v = pt(b, hole, off)
      const dark = pt(b, rr, h),
        base = pt(a, rr, h)
      if (Math.sin(k) < 0) {
        face(c, [u, v, pt(b, hole, h), pt(a, hole, h)], col((1 - surf) * 0.32, -4), '#0d101d', 0.42)
      } else {
        face(
          c,
          [p, q, dark, base],
          grad(c, 0, p[1], 0, p[1] + h, col(surf * 0.74, -8), col(surf * 0.67, -11), col(surf * 0.48, -12)),
          '#0b0b14',
          0.66
        )
        line(c, [base, dark], col(surf * 0.74 + rand() * 0.07, 2), 1)
        for (let z = 0; z < 8; z++) {
          const f = 0.1 + rand() * 0.76
          line(
            c,
            [pt(a + 0.01, rr, h * f), pt(a + step * rand(), rr, h * f + rand())],
            z % 2 ? '#e4d9ac24' : '#02041360',
            0.3 + rand() * 1.3
          )
        }
        if (index > 2) {
          for (let l = 0; l < index * 3; l++) {
            const x = a + step * (0.13 + rand() * 0.74),
              [px, py] = pt(x, rr, h * (0.13 + rand() * 0.78)),
              w = ((0.2 + rand() ** 4 * 2.4) * r) / 144
            ellipse(c, px + 0.25, py + 0.73, w, w * 1.07, '#efdeb847')
            ellipse(c, px, py, w, w, '#070916ac')
          }
        }
      }
      if (!index && (j === 20 || j === 32)) {
        const end = j === 20 ? b : a
        face(c, [pt(end, hole), pt(end, rr), pt(end, rr, h), pt(end, hole, h)], '#75675b', '#ffe5b7', 0.57)
      }
      const shade = tone * (0.46 + surf * 0.44)
      face(c, [u, v, q, p], grad(c, ...u, ...p, col(shade * 0.67, 0), col(shade * 0.91, 3), col(shade, 14)), '#171b26', 0.6)
      line(c, [p, q], col(shade + 0.18, 12), 0.95)
      line(c, [u, v], '#f9f3de80', 0.71)
      for (let z = 0; z < 9 + index; z++) {
        const f = hole + rand() * (rr - hole),
          m = a + rand() * step
        line(c, [pt(m, f), pt(m, f - 2 - rand() * 9)], z % 2 ? '#130f1c5c' : '#f0e8ce4d', rand() * 1.5)
      }
      for (const f of [0.59, 0.88]) {
        line(c, [pt(a, r * f), pt(b, r * f)], '#080f1f9c', 1.16)
        line(c, [pt(a, r * f + 2), pt(b, r * f + 2)], '#fff2ce78', 0.7)
      }
    }
    for (let j = 0; j < n / 2; j++) block(j + (front ? n / 2 : 0))
  }
  const courses = [
    [255, 187],
    [121, 149],
    [22, 113],
    [-54, 87],
    [-110, 67],
    [-156, 52],
  ]
  courses.forEach(([y, r], i) => ring(y, r, 5 - i, false))
  shaft()
  courses.forEach(([y, r], i) => ring(y, r, 5 - i, true))
  for (let i = 0; i < 440; i++) {
    const [y, r] = courses[Math.floor(rand() * 6)]
    const a = rand() * TAU,
      dist = r * (1.1 + rand() ** 2 * 1.2)
    const x = dist * Math.cos(a),
      t = y + Math.sin(a) * dist * 0.25 + (rand() - 0.5) * r * 0.32
    const s = 0.38 + rand() ** 7 * 4.7
    face(
      c,
      [
        [x - s, t],
        [x, t - s],
        [x + s, t + s * 0.36],
        [x - s * 0.48, t + s],
      ],
      rand() > 0.35 ? '#2b2b33' : '#57545a'
    )
    line(
      c,
      [
        [x - s, t],
        [x, t - s],
      ],
      '#d2e4f7af',
      0.82
    )
  }
  c.restore()
  glow(c, sx, sy, 245, '#88bbff', 0.35)
}
