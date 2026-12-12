import { type Ctx, type Pt, TAU, sky, line, grad, glow, flare, face, seeded } from './paint'
export function array(c: Ctx) {
  sky(c, [44, 125, 115], 0.52, 24)
  const rand = seeded('older')
  c.save()
  c.translate(686, 277)
  glow(c, 0, 0, 315, '#31bba1', 0.36)
  glow(c, -122, -124, 213, '#ffb579', 0.17)
  c.rotate(-0.22)
  c.scale(0.91, 1)
  function polar(a: number, r: number): Pt {
    return [r * Math.sin(a), -r * Math.cos(a)]
  }
  function band(a: number, b: number, r: number, w: number, color: string) {
    c.beginPath()
    c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2)
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  // A gapped annulus behind three branches of the same ancient structure.
  for (let i = 0; i < 36; i++) {
    const a = (i * TAU) / 36,
      b = a + 0.163
    band(a, b, 168, 17, '#101e25')
    band(a, b, 175, 3, '#516a6b')
    band(a, b, 162, 2, '#987e5b')
    band(a, b, 169, 1.2, i % 3 ? '#45cfae' : '#f3dda6')
    for (let j = 0; j < 6; j++) {
      const t = a + j * 0.027
      line(c, [polar(t, 172), polar(t, 178 + rand() * 4)], j ? '#57827c' : '#bec1a5', 1.4)
    }
  }
  for (let i = 0; i < 4; i++) {
    const r = 106 + i * 14
    band(0, TAU, r, 0.7, '#5fd5ba66')
    for (let j = 0; j < 9; j++) {
      const a = (j * TAU) / 9 + i * 0.3
      band(a, a + rand() * 0.55, r, 1.7, '#b3fbe0ad')
    }
  }
  // Bevelled, interlocking pylons. Each long face has a recessed labyrinth.
  const brass = ['#e6d099', '#af8b5b', '#acb7a8']
  for (let i = 0; i < 3; i++) {
    c.save()
    c.rotate((i * TAU) / 3)
    const p: Pt[] = [
      [-44, -172],
      [-20, -209],
      [4, -232],
      [44, -156],
      [30, -109],
      [13, -79],
      [0, -63],
      [-15, -98],
    ]
    const z = grad(c, -43, -185, 41, -165, '#112933', brass[i], '#1c4146', '#081720', '#31555c')
    face(c, p, z, '#d3eed7', 1)
    face(
      c,
      [
        [4, -232],
        [5, -165],
        [0, -63],
        [-16, -98],
        [-12, -185],
      ],
      grad(c, 0, -230, 0, -63, '#ebd391', '#70827b', '#1e4f55', '#59c5ab')
    )
    face(
      c,
      [
        [4, -232],
        [23, -166],
        [0, -63],
        [35, -143],
        [44, -156],
      ],
      '#0b1419'
    )
    face(
      c,
      [
        [0, -63],
        [-2, -130],
        [10, -177],
        [13, -144],
      ],
      '#092429'
    )
    line(
      c,
      [
        [4, -232],
        [8, -160],
        [0, -63],
      ],
      '#ceffeb',
      1.5
    )
    for (let j = 0; j < 5; j++) {
      const x = 24 + j * 10,
        y = -183 + j * 14
      face(
        c,
        [
          [x, y],
          [x + 7, y + 3],
          [x + 17, y + 27],
          [x, y + 53],
          [x - 10, y + 39],
          [x + 3, y + 23],
        ],
        j % 2 ? '#14292f' : '#35545b',
        '#acb59c'
      )
    }
    // Skewed blocks climb a straight chord, with crisp light on the inner edge.
    c.save()
    c.rotate(Math.PI / 3)
    c.translate(0, -104)
    face(
      c,
      [
        [-146, -4],
        [-125, -38],
        [83, -40],
        [161, -5],
        [144, 22],
        [56, 41],
        [-97, 41],
      ],
      '#07151b',
      '#354a4e'
    )
    face(
      c,
      [
        [-120, -41],
        [110, -41],
        [139, -24],
        [97, 15],
        [-122, 15],
        [-147, 2],
      ],
      grad(c, -120, -42, 110, 22, '#537579', '#22414b', '#0d222b', '#39585b'),
      '#82ab9c'
    )
    face(
      c,
      [
        [-129, 18],
        [95, 18],
        [139, -24],
        [156, -11],
        [97, 34],
        [-97, 34],
      ],
      grad(c, -90, 19, 114, 23, '#27383e', '#172735', '#07161b', '#405c5c')
    )
    line(
      c,
      [
        [-124, 17],
        [96, 17],
        [141, -23],
      ],
      '#c3bc90',
      3
    )
    line(
      c,
      [
        [-95, 38],
        [90, 38],
        [144, -4],
      ],
      '#89ffe1',
      2
    )
    line(
      c,
      [
        [-113, 12],
        [96, 12],
        [134, -23],
      ],
      '#3dd9b9',
      1.1
    )
    for (let k = 0; k < 10; k++) {
      const x = -119 + 23 * k
      const m = x + 14
      face(
        c,
        [
          [x, -35],
          [m + 3, -35],
          [m + 10, -18],
          [m, 7],
          [x + 1, 7],
          [x + 8, -16],
        ],
        k % 3 ? '#0c222b' : '#1b373d',
        '#527a73'
      )
      line(
        c,
        [
          [x + 4, -31],
          [m, -31],
          [m + 5, -18],
          [m - 3, 3],
        ],
        k % 4 ? '#a79770' : '#53f4c8',
        1.25
      )
      for (let n = 0; n < 4; n++) {
        const y = -25 + n * 5
        line(
          c,
          [
            [x + 8, y],
            [m + 1, y],
          ],
          rand() > 0.78 ? '#80f5cc' : '#486a63',
          1
        )
      }
      if (k > 0 && k < 9) {
        face(
          c,
          [
            [x, 21],
            [x + 17, 21],
            [x + 11, 31],
            [x - 6, 31],
          ],
          '#051519',
          '#52726b'
        )
        line(
          c,
          [
            [x + 3, 23],
            [x + 10, 23],
          ],
          '#e9cb93',
          1.2
        )
      }
    }
    glow(c, 0, 35, 121, '#19ffd2', 0.39, 0.14)
    c.restore()
    c.restore()
  }
  glow(c, 0, 0, 111, '#3effcc', 0.62)
  // The active object is suspended inside the aperture.
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    line(c, [polar(a, 12), polar(a, 64)], '#acffdf8c', 1.2)
    band(a, a + 0.88, 43, 1.1, '#87f7ce')
    const p = polar(a, 33),
      q = polar(a + TAU / 6, 33)
    face(c, [p, q, [7, -7]], ['#d3fff0', '#84ffcf', '#1a6c67', '#24655e', '#52ae99', '#a7ffe5'][i], '#edfff6')
  }
  flare(c, 6, -7, 18, '#66ffcd')
  // The much smaller instruments belong to the Collective.
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7 + 0.41 + (i === 2 ? 0.17 : 0)
    c.save()
    c.rotate(a)
    c.translate(0, -222 - rand() * 16)
    line(
      c,
      [
        [0, 0],
        [0, 53],
      ],
      '#ce85ff65',
      0.75
    )
    glow(c, 0, 0, 26, '#a547ff', 0.67)
    for (const k of [-1, 1]) {
      face(
        c,
        [
          [0, 6],
          [k * 7, -9],
          [k * 26, -13],
          [k * 12, 0],
          [k * 7, 1],
          [k * 4, 12],
        ],
        grad(c, 0, -14, 0, 7, '#ab91ea', '#221437', '#0e122b'),
        '#977ceb',
        0.9
      )
      line(
        c,
        [
          [0, 6],
          [k * 10, -3],
          [k * 20, -8],
        ],
        '#d59cff',
        1
      )
    }
    flare(c, 0, 5, 5, '#cf67ff')
    c.restore()
  }
  c.restore()
}
