import { seeded, TAU } from '@/components/play/panels/systemMapBodies'
export { seeded, TAU }
export type Ctx = CanvasRenderingContext2D
export type Pt = [number, number]
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export function ramp(a: number, b: number, x: number) {
  const k = clamp((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
export function grad(c: Ctx, x: number, y: number, u: number, v: number, ...stops: string[]) {
  const g = c.createLinearGradient(x, y, u, v)
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
  return g
}
function path(c: Ctx, p: Pt[]) {
  c.beginPath()
  for (const [x, y] of p) c.lineTo(x, y)
}
export function line(c: Ctx, p: Pt[], color: string | CanvasGradient, w = 1) {
  path(c, p)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
export function face(c: Ctx, p: Pt[], color: string | CanvasGradient, edge?: string, w = 0.7) {
  path(c, p)
  c.closePath()
  c.fillStyle = color
  c.fill()
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = w
    c.stroke()
  }
}
export function ellipse(c: Ctx, x: number, y: number, w: number, h: number, col: string | CanvasGradient, a = 0) {
  c.beginPath()
  c.ellipse(x, y, w, h, a, 0, TAU)
  c.fillStyle = col
  c.fill()
}
export function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha = 1, ratio = 1, a = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.scale(1, ratio)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= alpha
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, color)
  g.addColorStop(0.25, color + '75')
  g.addColorStop(0.6, color + '20')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(-r, -r, 2 * r, 2 * r)
  c.restore()
}
export function flare(c: Ctx, x: number, y: number, r: number, col: string) {
  glow(c, x, y, r * 5, col, 0.28)
  glow(c, x, y, r, col, 0.84)
  glow(c, x, y, r * 3, col, 0.65, 0.022)
  ellipse(c, x, y, r * 0.11, r * 0.1, '#fffeff')
}
// A tiled noise field for the dust, clouds and surface grain. One table for the whole scene.
const rand = seeded('sky:5')
const table = Float32Array.from({ length: 65536 }, () => rand() - 0.5)
export function noise(x: number, y: number) {
  const u = Math.floor(x),
    v = Math.floor(y),
    p = (u + 256 * v) & 65535
  let a = x - u,
    b = y - v
  a *= a * (3 - 2 * a)
  b *= b * (3 - 2 * b)
  return (
    (1 - b) * (table[p] * (1 - a) + table[(p + 1) & 65535] * a) +
    b * (table[(p + 256) & 65535] * (1 - a) + table[(p + 257) & 65535] * a)
  )
}
export function fb(x: number, y: number) {
  return (
    noise(x, y) * 0.63 +
    noise(y * 2.1, x * 2.1) * 0.35 +
    noise(x * 4.2, y * 4.2) * 0.18 +
    noise(y * 8.5, x * 8.5) * 0.1 +
    noise(x * 17, y * 17) * 0.055
  )
}
export function surface(w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return cv.getContext('2d')!
}
// Diffuse dust at quarter resolution. Keep the centre quiet for the tactical rings.
export function sky(c: Ctx, color: number[], angle: number, seed: number) {
  const haze = surface(240, 135),
    im = haze.createImageData(240, 135),
    d = im.data
  const r = seeded('dust' + seed)
  for (let y = 0, i = 0; y < 135; y++)
    for (let x = 0; x < 240; x++, i += 4) {
      const u = x / 53 + seed,
        v = (y - 65 - (x - 170) * angle) / 29
      const m = fb(u, v * 0.65),
        n = fb(u * 1.3, v + m * 1.9)
      const light =
        clamp((0.64 + m + n) * (0.5 + fb(u * 3 + 7, v * 1.9))) *
        Math.exp(-Math.abs(v + m * 2) * 0.64) *
        (0.21 + 0.79 * ramp(49, 212, x))
      d[i] = color[0]
      d[i + 1] = color[1]
      d[i + 2] = color[2]
      d[i + 3] = light * 165
    }
  haze.putImageData(im, 0, 0)
  c.drawImage(haze.canvas, 0, 0, 960, 540)
  for (let i = 0; i < 1250; i++) {
    const x = r() * 960,
      y = r() * 540
    c.fillStyle = i % 5 ? '#c2e2ff' : '#ffdcbc'
    c.globalAlpha = 0.08 + r() ** 3 * 0.63
    const s = 0.5 + r() * 0.73
    c.fillRect(x, y, s, s)
    if (i < 11) glow(c, x, y, 3 + r() * 6, '#83adff', 0.54)
  }
  c.globalAlpha = 1
}
