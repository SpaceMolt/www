// Detailed scenes for the POI a battle is fought at, drawn behind the replay.
import { seeded, TAU, type Poi } from '@/components/play/panels/systemMapBodies'

type Ctx = CanvasRenderingContext2D
type Rgb = number[]
// A surface sample: r, g, b, night-side glow, and whether the spot shines (water, ice).
type Shade = [number, number, number, number, number | boolean]
type Shader = (n: number[], lat: number, o: Shade, s: number) => void
interface Planet { size: number; atm?: Rgb; spec?: boolean; craters?: number; glow?: Rgb; rings?: true | [Rgb, number]; night?: Rgb; shade: Shader }
interface WheelOpts { gold?: Rgb; seed?: string; tube?: number; spokes?: number; windows?: number; dark?: number; biosphere?: boolean; noWings?: boolean }

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (c1: Rgb, c2: Rgb, t: number): Rgb => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const rgba = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
function hash3(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function noise3(x: number, y: number, z: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = x - xi, yf = y - yi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf)
  const c = (a: number, b: number, d: number) => hash3(xi + a, yi + b, zi + d, s)
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
              lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
function fbm(x: number, y: number, z: number, s: number, oct = 5) {
  let a = 0.5, f = 1, sum = 0, norm = 0
  for (let i = 0; i < oct; i++) { sum += a * noise3(x * f, y * f, z * f, s + i * 17); norm += a; a *= 0.5; f *= 2.03 }
  return sum / norm
}
const ridge = (x: number, y: number, z: number, s: number, oct: number) => 1 - Math.abs(fbm(x, y, z, s, oct) * 2 - 1)
const LIGHT = (() => { const v = [-0.72, -0.52, 0.45], l = Math.hypot(...v); return v.map(c => c / l) })()

// Draw a lit sphere pixel by pixel. shade(n, lat, out) fills out=[r,g,b,emit]; emit glows on the night side.
function sphere(ctx: Ctx, cx: number, cy: number, R: number, seed: number, shade: Shader, atm?: Rgb, spec?: boolean, night?: Rgb) {
  const pad = Math.ceil(R * 0.12), size = Math.ceil(R * 2 + pad * 2)
  const img = ctx.createImageData(size, size), d = img.data, out: Shade = [0, 0, 0, 0, 0]
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - pad - R) / R, y = (py - pad - R) / R, r2 = x * x + y * y, i = (py * size + px) * 4
    if (r2 > 1) {
      if (!atm) continue
      const r = Math.sqrt(r2), k = 1 - (r - 1) / 0.1
      if (k <= 0) continue
      const facing = clamp(0.25 - (x * LIGHT[0] + y * LIGHT[1]) / r * 0.9)
      const a = k * k * facing
      d[i] = atm[0]; d[i + 1] = atm[1]; d[i + 2] = atm[2]; d[i + 3] = a * 200
      continue
    }
    const z = Math.sqrt(1 - r2), n = [x, y, z]
    shade(n, Math.abs(y), out, seed)
    const diff = clamp(x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2])
    let lit = 0.04 + 0.96 * Math.pow(diff, 0.85)
    let r = out[0] * lit, g = out[1] * lit, b = out[2] * lit
    if (spec && out[4]) { const h = Math.pow(clamp(2 * diff * z - LIGHT[2]), 40) * 180; r += h; g += h; b += h }
    if (atm) { const f = Math.pow(1 - z, 3) * (0.3 + diff); r += atm[0] * f; g += atm[1] * f; b += atm[2] * f }
    // Lava glows on both sides; city lights (night set) show only on the dark side, in their own colour.
    const e = night ? out[3] * sstep(0.3, 0.02, diff) : out[3] * (1 - diff * 0.5), ec = night ?? [255, 120, 30]
    r += ec[0] * e; g += ec[1] * e; b += ec[2] * e
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255
  }
  const c = document.createElement('canvas'); c.width = c.height = size
  c.getContext('2d')!.putImageData(img, 0, 0)
  ctx.drawImage(c, cx - R - pad, cy - R - pad)
}

// ---------- planet surfaces ----------
const PLANETS: Record<string, Planet> = {
  terran: { size: 0.34, atm: [90, 150, 255], spec: true, shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.2, n[1] * 2.2, n[2] * 2.2, s, 6), water = h < 0.52
    let c = water ? mix([10, 34, 80], [28, 92, 150], sstep(0.38, 0.52, h)) : h < 0.6 ? mix([58, 110, 52], [92, 120, 60], (h - 0.52) / 0.08) : mix([120, 108, 74], [170, 160, 140], sstep(0.6, 0.72, h))
    if (lat > 0.8 - (h - 0.5) * 0.3) c = [232, 240, 246]
    const cl = fbm(n[0] * 3 + 9, n[1] * 6, n[2] * 3, s + 99, 5); c = mix(c, [245, 248, 252], sstep(0.55, 0.72, cl) * 0.9)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = water && cl < 0.55 } },
  oceanic: { size: 0.34, atm: [80, 140, 255], spec: true, shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.4, n[1] * 2.4, n[2] * 2.4, s, 6), water = h < 0.66
    let c = water ? mix([6, 30, 90], [24, 96, 170], sstep(0.45, 0.66, h)) : mix([70, 120, 70], [150, 150, 110], sstep(0.66, 0.74, h))
    if (lat > 0.9) c = [225, 236, 245]
    const cl = fbm(n[0] * 2.5 + 3, n[1] * 7, n[2] * 2.5, s + 7, 5); c = mix(c, [245, 248, 252], sstep(0.5, 0.7, cl))
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = water && cl < 0.5 } },
  super_terran: { size: 0.42, atm: [110, 190, 255], spec: true, shade(n, lat, o, s) {
    const h = fbm(n[0] * 1.8, n[1] * 1.8, n[2] * 1.8, s, 6), water = h < 0.44
    let c = water ? mix([12, 50, 90], [30, 110, 140], sstep(0.3, 0.44, h)) : mix([34, 110, 54], [86, 140, 70], sstep(0.44, 0.62, h))
    if (!water && h > 0.66) c = mix(c, [140, 130, 110], sstep(0.66, 0.75, h))
    const cl = fbm(n[0] * 2.8, n[1] * 5.5, n[2] * 2.8, s + 5, 5); c = mix(c, [240, 246, 250], sstep(0.5, 0.7, cl) * 0.95)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = water } },
  arid: { size: 0.32, atm: [230, 170, 110], shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.5, n[1] * 2.5, n[2] * 2.5, s, 6), dune = Math.sin((n[1] * 22 + fbm(n[0] * 6, n[1] * 6, n[2] * 6, s + 3, 3) * 6)) * 0.5 + 0.5
    let c = mix([150, 98, 58], [222, 182, 128], sstep(0.3, 0.7, h))
    c = mix(c, [196, 150, 98], dune * 0.25)
    if (ridge(n[0] * 4, n[1] * 4, n[2] * 4, s + 8, 4) > 0.9) c = mix(c, [110, 70, 44], 0.6)
    if (lat > 0.93) c = [236, 226, 214]
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  scorched: { size: 0.28, craters: 70, shade(n, lat, o, s) {
    const h = fbm(n[0] * 3, n[1] * 3, n[2] * 3, s, 6)
    const c = mix([72, 62, 56], [150, 128, 108], sstep(0.25, 0.75, h))
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  lava_world: { size: 0.3, atm: [255, 110, 50], glow: [255, 90, 40], shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.6, n[1] * 2.6, n[2] * 2.6, s, 6), crack = ridge(n[0] * 3.5, n[1] * 3.5, n[2] * 3.5, s + 4, 5)
    const c = mix([24, 16, 14], [70, 48, 40], sstep(0.3, 0.7, h))
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[4] = 0
    o[3] = Math.max(sstep(0.86, 0.97, crack), sstep(0.36, 0.28, h)) * 0.9 } },
  hothouse: { size: 0.35, atm: [255, 220, 140], shade(n, lat, o, s) {
    const w = fbm(n[0] * 3, n[1] * 3, n[2] * 3, s, 5), b = Math.sin(n[1] * 9 + w * 5) * 0.5 + 0.5
    const c = mix(mix([196, 150, 72], [238, 210, 140], b), [250, 236, 190], sstep(0.6, 0.8, fbm(n[0] * 5, n[1] * 10, n[2] * 5, s + 2, 4)) * 0.6)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  tundra: { size: 0.31, atm: [170, 200, 230], shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.6, n[1] * 2.6, n[2] * 2.6, s, 6)
    let c = mix([84, 98, 92], [140, 150, 138], sstep(0.3, 0.7, h))
    if (h < 0.34) c = [40, 62, 84]
    c = mix(c, [230, 238, 242], sstep(0.5, 0.75, h + lat * 0.35))
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = h < 0.34 } },
  glacial: { size: 0.3, atm: [190, 225, 255], spec: true, shade(n, lat, o, s) {
    const h = fbm(n[0] * 2.4, n[1] * 2.4, n[2] * 2.4, s, 6), crev = ridge(n[0] * 5, n[1] * 5, n[2] * 5, s + 6, 4)
    let c = mix([170, 200, 222], [236, 244, 250], sstep(0.35, 0.65, h))
    c = mix(c, [70, 120, 170], sstep(0.92, 0.99, crev))
    if (h < 0.3) c = [110, 110, 112]
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 1 } },
  ice_world: { size: 0.27, shade(n, lat, o, s) {
    const h = fbm(n[0] * 2, n[1] * 2, n[2] * 2, s, 5), line = ridge(n[0] * 3.2, n[1] * 3.2, n[2] * 3.2, s + 2, 5)
    let c = mix([196, 214, 226], [240, 246, 250], h)
    c = mix(c, [150, 104, 84], sstep(0.93, 0.995, line) * 0.85)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  jovian: { size: 0.62, atm: [240, 200, 150], shade(n, lat, o, s) {
    const BANDS = [[226, 206, 170], [184, 132, 88], [238, 222, 196], [160, 104, 70], [214, 176, 128], [244, 230, 206], [176, 120, 80], [222, 196, 156]]
    const w = fbm(n[0] * 4, n[1] * 2, n[2] * 4, s, 5) - 0.5, t = (n[1] + 1) * 8 + w * 1.6 + (fbm(n[0] * 14, n[1] * 4, n[2] * 14, s + 3, 4) - 0.5) * 0.7
    const i = Math.floor(t), f = t - i
    let c = mix(BANDS[((i % 8) + 8) % 8], BANDS[(((i + 1) % 8) + 8) % 8], sstep(0.55, 1, f))
    c = mix(c, [250, 240, 225], sstep(0.72, 0.9, fbm(n[0] * 9, n[1] * 18, n[2] * 9, s + 8, 4)) * 0.35)
    // A great storm in the southern bands.
    const sx = n[0] + 0.28, sy = (n[1] - 0.36) * 2.2, sd = Math.hypot(sx, sy)
    if (sd < 0.22) { const a = Math.atan2(sy, sx) + sd * 18; c = mix(c, mix([200, 96, 64], [236, 160, 120], Math.sin(a * 2) * 0.5 + 0.5), sstep(0.22, 0.12, sd)) }
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  ice_giant: { size: 0.48, atm: [150, 230, 250], rings: true, shade(n, lat, o, s) {
    const w = fbm(n[0] * 3, n[1] * 1.5, n[2] * 3, s, 4), b = Math.sin(n[1] * 14 + w * 3) * 0.5 + 0.5
    const c = mix([96, 190, 214], [150, 222, 236], b * 0.35 + w * 0.4)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
}
function craterField(seed: string, count: number) {
  const r = seeded(seed + 'cr')
  return Array.from({ length: count }, () => { const z = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - z * z); return { c: [q * Math.cos(a), q * Math.sin(a), z], r: 0.03 + r() ** 3 * 0.22 } })
}
function drawPlanet(ctx: Ctx, W: number, H: number, cls: string, id: string) {
  const P = PLANETS[cls] ?? PLANETS.terran, S = Math.min(W, H), R = S * P.size, cx = W * 0.82, cy = H * 0.8, seed = [...id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 3)
  let shade = P.shade
  if (P.craters) {
    const cr = craterField(id, P.craters), base = P.shade
    shade = (n, lat, o, s) => {
      base(n, lat, o, s)
      for (const k of cr) {
        const d = Math.acos(clamp(n[0] * k.c[0] + n[1] * k.c[1] + n[2] * k.c[2], -1, 1)) / k.r
        if (d < 1.15) { const f = d < 0.85 ? 0.72 : d < 1 ? 1.25 : 1.08; o[0] *= f; o[1] *= f; o[2] *= f }
      }
    }
  }
  if (P.glow) { const g = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 1.9); g.addColorStop(0, rgba(P.glow, 0.35)); g.addColorStop(1, rgba(P.glow, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H) }
  if (P.rings) ring(ctx, cx, cy, R, true, ...(P.rings === true ? [] : P.rings) as [Rgb, number])
  sphere(ctx, cx, cy, R, seed, shade, P.atm, P.spec, P.night)
  if (P.rings) ring(ctx, cx, cy, R, false, ...(P.rings === true ? [] : P.rings) as [Rgb, number])
  return [cx, cy, R]
}
function ring(ctx: Ctx, cx: number, cy: number, R: number, back: boolean, col: Rgb = [200, 236, 246], tilt = -0.32) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.scale(1, 0.2)
  ctx.beginPath(); back ? ctx.rect(-R * 3, -R * 3, R * 6, R * 3) : ctx.rect(-R * 3, 0, R * 6, R * 3); ctx.clip()
  const r = seeded('ring')
  for (let i = 0; i < 46; i++) {
    const rr = R * (1.35 + i * 0.016)
    ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.08 + r() * 0.3) * (i > 30 && i < 34 ? 0.1 : 1)})`; ctx.lineWidth = R * 0.018 / 0.2 * 0.2
    ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke()
  }
  ctx.restore()
}

// ---------- stars ----------
const SPECTRAL: Record<string, Rgb> = { O: [155, 176, 255], B: [170, 191, 255], A: [210, 222, 255], F: [248, 247, 255], G: [255, 236, 180], K: [255, 196, 122], M: [255, 150, 100] }
function drawStar(ctx: Ctx, W: number, H: number, cls: string, id: string) {
  const S = Math.min(W, H)
  if (cls === 'BH') return blackHole(ctx, W, H, id)
  if (cls === 'NS') return neutronStar(ctx, W, H, id)
  if (cls === 'DA') return whiteDwarf(ctx, W, H, id)
  if (cls === 'WR') return wolfRayet(ctx, W, H, id)
  const col = SPECTRAL[cls[0]] ?? SPECTRAL.G, giant = /III|II|I/.test(cls.slice(2))
  const R = S * (giant ? 0.62 : 0.4), cx = W * 0.9, cy = H * 0.92
  const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.6)
  glow.addColorStop(0, rgba(col, 0.55)); glow.addColorStop(0.3, rgba(col, 0.16)); glow.addColorStop(1, rgba(col, 0))
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  // Coronal streamers: soft rays from the limb, longest toward the frame.
  const r = seeded(id + 'corona')
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 12; i++) {
    const a = Math.PI + 0.1 + r() * 1.5, len = R * (1.3 + r() * 0.8), w = 0.09 + r() * 0.12
    const g = ctx.createRadialGradient(cx, cy, R, cx, cy, len); g.addColorStop(0, rgba(col, 0.09)); g.addColorStop(1, rgba(col, 0))
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R); ctx.fill()
  }
  ctx.restore()
  const hot = mix(col, [255, 255, 255], 0.3), cool = mix(col, [110, 24, 0], 0.55)
  // A star lights itself, so its disc is painted directly: limb darkening, granulation and spots.
  const size = Math.ceil(R * 2), img = ctx.createImageData(size, size), d = img.data
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - R) / R, y = (py - R) / R, r2 = x * x + y * y; if (r2 > 1) continue
    const z = Math.sqrt(1 - r2), limb = 0.3 + 0.7 * Math.pow(z, 0.5)
    const gran = fbm(x * 24, y * 24, z * 24, 11, 3), cell = ridge(x * (giant ? 5 : 9), y * (giant ? 5 : 9), z * (giant ? 5 : 9), 12, 3)
    let c = mix(cool, hot, clamp(limb * (0.62 + gran * 0.38) * (0.8 + cell * 0.25)))
    const spot = fbm(x * 6 + 4, y * 6, z * 6, 20, 4)
    if (spot > 0.68 && Math.abs(y) < 0.55) c = mix(c, [70, 24, 10], sstep(0.68, 0.76, spot) * 0.75)
    const edge = sstep(1, 0.97, Math.sqrt(r2)), i = (py * size + px) * 4
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255 * edge
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = size; cv.getContext('2d')!.putImageData(img, 0, 0)
  ctx.drawImage(cv, cx - R, cy - R)
}
function blackHole(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.64, rs = S * 0.1, r = seeded(id)
  const glow = ctx.createRadialGradient(cx, cy, rs, cx, cy, rs * 9); glow.addColorStop(0, 'rgba(255,150,70,0.28)'); glow.addColorStop(1, 'rgba(255,120,60,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  const disk = (front: boolean) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.18)
    ctx.beginPath(); front ? ctx.rect(-W, 0, 2 * W, H) : ctx.rect(-W, -H, 2 * W, H); ctx.clip()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 1400; i++) {
      const k = 1.6 + r() ** 1.6 * 5.4, a = r() * TAU, heat = 1 - (k - 1.6) / 5.4
      const dop = 0.55 + 0.45 * -Math.cos(a)   // the approaching side is brighter
      const x = Math.cos(a) * k * rs, y = Math.sin(a) * k * rs * 0.2, len = (0.4 + heat) * rs * 0.25
      ctx.strokeStyle = `rgba(255,${(110 + 140 * heat) | 0},${(40 + 180 * heat ** 2) | 0},${(0.08 + 0.3 * heat) * dop})`
      ctx.lineWidth = 0.6 + heat * 1.4
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.sin(a) * len, y + Math.cos(a) * len * 0.2); ctx.stroke()
    }
    ctx.restore()
  }
  disk(false)
  // The far side of the disk, bent over the top of the hole by gravity.
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 9; i++) { ctx.strokeStyle = `rgba(255,${180 + i * 6},${110 + i * 12},${0.16 - i * 0.012})`; ctx.lineWidth = rs * 0.12; ctx.beginPath(); ctx.ellipse(cx, cy - rs * 0.05, rs * (1.35 + i * 0.12), rs * (1.25 + i * 0.13), -0.18, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke() }
  ctx.restore()
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, rs, 0, TAU); ctx.fill()
  ctx.strokeStyle = 'rgba(255,236,210,0.9)'; ctx.lineWidth = Math.max(1, rs * 0.05); ctx.beginPath(); ctx.arc(cx, cy, rs * 1.04, 0, TAU); ctx.stroke()
  disk(true)
}
function neutronStar(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.62, col = [190, 220, 255], tilt = -0.5
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.globalCompositeOperation = 'lighter'
  for (const dir of [-1, 1]) {
    const g = ctx.createLinearGradient(0, 0, 0, dir * S * 0.9); g.addColorStop(0, 'rgba(200,230,255,0.55)'); g.addColorStop(1, 'rgba(160,200,255,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-S * 0.07, dir * S * 0.9); ctx.lineTo(S * 0.07, dir * S * 0.9); ctx.closePath(); ctx.fill()
  }
  // Dipole field lines: r = L sin^2(theta).
  for (let L = 1; L <= 6; L++) for (const side of [-1, 1]) {
    ctx.strokeStyle = `rgba(120,190,255,${0.32 - L * 0.04})`; ctx.lineWidth = 1
    ctx.beginPath()
    for (let t = 0.12; t <= Math.PI - 0.12; t += 0.04) { const rr = S * 0.05 * L * Math.sin(t) ** 2; ctx.lineTo(side * rr * Math.sin(t), -rr * Math.cos(t)) }
    ctx.stroke()
  }
  ctx.restore()
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, rgba(col, 0.9)); g.addColorStop(0.3, rgba(col, 0.2)); g.addColorStop(1, rgba(col, 0))
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, S * 0.16, 0, TAU); ctx.fill()
}
function whiteDwarf(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.64
  nebulaField(ctx, W, H, (x, y) => {
    const dx = (x - cx) / S, dy = (y - cy) / S, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    const shell = Math.exp(-(((r - 0.2 - fbm(Math.cos(a) * 2, Math.sin(a) * 2, 0, 5, 3) * 0.05) / 0.035) ** 2))
    const inner = Math.exp(-((r / 0.17) ** 2)) * 0.35
    return [[60, 230, 210], shell * 0.8 + inner * 0.5, [255, 90, 140], shell * 0.5]
  })
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (const [a, l] of [[0, 0.22], [Math.PI / 2, 0.22], [Math.PI / 4, 0.09], [-Math.PI / 4, 0.09]]) {
    for (const dir of [-1, 1]) {
      const ex = cx + Math.cos(a) * l * S * dir, ey = cy + Math.sin(a) * l * S * dir, g = ctx.createLinearGradient(cx, cy, ex, ey)
      g.addColorStop(0, 'rgba(235,245,255,0.8)'); g.addColorStop(1, 'rgba(235,245,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke()
    }
  }
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.05); g.addColorStop(0, '#fff'); g.addColorStop(0.2, 'rgba(230,240,255,0.8)'); g.addColorStop(1, 'rgba(230,240,255,0)')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, S * 0.05, 0, TAU); ctx.fill(); ctx.restore()
}
function wolfRayet(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.76, cy = H * 0.62, r = seeded(id)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  // A pinwheel of dust thrown off a binary, as around WR 104.
  for (let i = 0; i < 2400; i++) {
    const t = r() * 3.4, arm = r() < 0.5 ? 0 : Math.PI, a = t * 2.4 + arm, rr = S * (0.02 + t * 0.09), j = (r() - 0.5) * S * 0.02 * (1 + t)
    const x = cx + Math.cos(a) * rr + j, y = cy + Math.sin(a) * rr * 0.85 + j
    ctx.fillStyle = `rgba(255,${(150 + 60 * r()) | 0},${(90 + 60 * r()) | 0},${0.35 * (1 - t / 3.6)})`
    ctx.beginPath(); ctx.arc(x, y, 0.6 + r() * 1.6, 0, TAU); ctx.fill()
  }
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(190,170,255,${0.22 - i * 0.06})`; ctx.lineWidth = 2; ctx.setLineDash([3, 5 + i * 3]); ctx.beginPath(); ctx.arc(cx, cy, S * (0.12 + i * 0.09), 0, TAU); ctx.stroke() }
  ctx.setLineDash([])
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.1); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(200,180,255,0.9)'); g.addColorStop(1, 'rgba(184,166,255,0)')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, S * 0.1, 0, TAU); ctx.fill(); ctx.restore()
}

// ---------- clouds ----------
// field(x, y) returns [colourA, amountA, colourB, amountB]; drawn at half resolution and added to the frame.
function nebulaField(ctx: Ctx, W: number, H: number, field: (x: number, y: number) => [Rgb, number, Rgb, number]) {
  const w = Math.ceil(W / 2), h = Math.ceil(H / 2), img = ctx.createImageData(w, h), d = img.data
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [ca, a, cb, b] = field(x * 2, y * 2), i = (y * w + x) * 4
    const r = ca[0] * a + cb[0] * b, g = ca[1] * a + cb[1] * b, bl = ca[2] * a + cb[2] * b, al = clamp(Math.max(r, g, bl), 0, 255)
    // Store the glow unpremultiplied, so empty sky stays transparent and the stars show through.
    if (al > 0) { d[i] = r * 255 / al; d[i + 1] = g * 255 / al; d[i + 2] = bl * 255 / al; d[i + 3] = al }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(img, 0, 0)
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, W, H); ctx.restore()
}
const CLOUDS: Record<string, { a: Rgb; b: Rgb; k: number; star?: boolean; pillars?: boolean }> = {
  molecular_cloud: { a: [40, 200, 180], b: [20, 90, 140], k: 0.62 },
  atmospheric: { a: [190, 220, 110], b: [110, 160, 80], k: 0.6 },
  emission: { a: [255, 90, 140], b: [60, 210, 200], k: 0.6 },
  reflection: { a: [110, 170, 255], b: [180, 210, 255], k: 0.6, star: true },
  stellar_nursery: { a: [255, 140, 110], b: [255, 200, 140], k: 0.58, pillars: true },
  generic_gas: { a: [45, 212, 191], b: [30, 110, 150], k: 0.62 },
  generic_nebula: { a: [150, 130, 255], b: [255, 110, 170], k: 0.55 },
}
function drawCloud(ctx: Ctx, W: number, H: number, type: string, cls: string, id: string) {
  const S = Math.min(W, H), sd = [...id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 5)
  if (cls === 'dark') return darkNebula(ctx, W, H, sd)
  if (cls === 'supernova_remnant') return remnant(ctx, W, H, sd)
  const C = CLOUDS[cls] ?? CLOUDS[type === 'nebula' ? 'generic_nebula' : 'generic_gas'], nebula = type === 'nebula', sc = nebula ? 2.2 : 3.2
  nebulaField(ctx, W, H, (x, y) => {
    const u = x / S * sc, v = y / S * sc
    const wx = fbm(u, v, 1.7, sd, 4), wy = fbm(u + 5.2, v + 1.3, 2.1, sd, 4)
    const n = fbm(u + wx * 2.2, v + wy * 2.2, 0.5, sd + 3, 6)
    const dens = sstep(C.k - 0.2, C.k + 0.18, n) * (nebula ? 1 : 0.75)
    const fil = sstep(0.82, 0.97, ridge(u * 1.6 + wx, v * 1.6 + wy, 3, sd + 7, 5)) * dens
    let a = dens * 0.42, b = fil * 0.3
    if (C.star) { const r = Math.hypot(x - W * 0.3, y - H * 0.35) / S; a *= 0.5 + 1.2 * Math.exp(-r * r * 6); b += Math.exp(-r * r * 40) * 0.6 }
    if (C.pillars) { const p = sstep(0.62, 0.5, fbm(u * 3, v * 0.8, 9, sd + 11, 4)) * sstep(0.45, 0.75, y / H); a *= 1 - p * 0.85; b *= 1 - p * 0.6 }
    return [C.a, a, C.b, b]
  })
  if (C.star || C.pillars) {
    const r = seeded(id + 'st'); ctx.save(); ctx.globalCompositeOperation = 'lighter'
    const stars = C.star ? [[W * 0.3, H * 0.35, 1]] : Array.from({ length: 9 }, () => [W * (0.15 + r() * 0.7), H * (0.15 + r() * 0.4), 0.4 + r() * 0.5])
    for (const [x, y, s] of stars) { const g = ctx.createRadialGradient(x, y, 0, x, y, S * 0.05 * s); g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.2, 'rgba(255,240,210,0.6)'); g.addColorStop(1, 'rgba(255,240,210,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, S * 0.05 * s, 0, TAU); ctx.fill() }
    ctx.restore()
  }
}
function darkNebula(ctx: Ctx, W: number, H: number, sd: number) {
  // Dust that blots out the stars, lit faintly at its rim.
  const S = Math.min(W, H), w = Math.ceil(W / 2), h = Math.ceil(H / 2), img = ctx.createImageData(w, h), d = img.data
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x * 2 / S * 2.4, v = y * 2 / S * 2.4, wx = fbm(u, v, 3, sd, 4)
    const n = fbm(u + wx * 1.8, v, 1, sd + 2, 6), dens = sstep(0.42, 0.62, n), rim = sstep(0.4, 0.46, n) - sstep(0.47, 0.55, n)
    const i = (y * w + x) * 4
    d[i] = 4 + rim * 120; d[i + 1] = 6 + rim * 70; d[i + 2] = 10 + rim * 40; d[i + 3] = 255 * Math.max(dens * 0.94, rim * 0.6)
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(img, 0, 0)
  ctx.drawImage(c, 0, 0, W, H)
}
function remnant(ctx: Ctx, W: number, H: number, sd: number) {
  const S = Math.min(W, H), cx = W * 0.62, cy = H * 0.5
  nebulaField(ctx, W, H, (x, y) => {
    const dx = (x - cx) / S, dy = (y - cy) / S, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    const R0 = 0.42 + (fbm(Math.cos(a) * 2, Math.sin(a) * 2, 1, sd, 4) - 0.5) * 0.12
    const fil = ridge(dx * 9, dy * 9, 2, sd + 4, 5), shell = Math.exp(-(((r - R0) / 0.07) ** 2))
    return [[255, 110, 90], shell * sstep(0.75, 0.95, fil) * 0.9, [80, 200, 255], Math.exp(-(((r - R0 * 0.8) / 0.1) ** 2)) * 0.18 + shell * 0.12]
  })
}

// ---------- belts ----------
function rockPath(ctx: Ctx, x: number, y: number, r: number, rand: () => number, sides = 9) {
  ctx.beginPath()
  for (let i = 0; i < sides; i++) { const a = i / sides * TAU, d = r * (0.72 + rand() * 0.42); ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.82) }
  ctx.closePath()
}
function drawBelt(ctx: Ctx, W: number, H: number, ice: boolean, id: string) {
  const S = Math.min(W, H), r = seeded(id)
  const yAt = (u: number) => H * (0.98 - 0.78 * u + 0.32 * u * u)
  const tones = ice ? [[190, 220, 240], [230, 244, 252], [150, 190, 220]] : [[150, 120, 96], [110, 98, 90], [190, 150, 110], [120, 108, 96]]
  // Dust haze along the band.
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 60; i++) { const u = i / 59, x = u * W, y = yAt(u), g = ctx.createRadialGradient(x, y, 0, x, y, S * 0.2); g.addColorStop(0, ice ? 'rgba(120,170,220,0.05)' : 'rgba(170,120,80,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - S * 0.2, y - S * 0.2, S * 0.4, S * 0.4) }
  ctx.restore()
  const spread = () => (r() + r() + r() - 1.5) * 0.09 * H
  for (let i = 0; i < 1400; i++) { const u = r(), t = tones[(r() * tones.length) | 0]; ctx.fillStyle = rgba(t, 0.25 + r() * 0.45); ctx.beginPath(); ctx.arc(u * W, yAt(u) + spread(), 0.4 + r() * 0.9, 0, TAU); ctx.fill() }
  const boulder = (x: number, y: number, rad: number) => {
    const t = tones[(r() * tones.length) | 0], rr = seeded(id + x)
    rockPath(ctx, x, y, rad, rr, 10 + ((rad / 4) | 0))
    const g = ctx.createLinearGradient(x - rad, y - rad, x + rad * 0.8, y + rad * 0.8)
    g.addColorStop(0, rgba(mix(t, [255, 255, 255], ice ? 0.5 : 0.25), 1)); g.addColorStop(0.45, rgba(t, 1)); g.addColorStop(1, rgba(mix(t, [8, 10, 16], 0.85), 1))
    ctx.fillStyle = g; ctx.fill()
    ctx.save(); ctx.clip()
    for (let k = 0; k < rad / 3; k++) { const a = rr() * TAU, dd = rr() * rad * 0.7, cr = rad * (0.06 + rr() * 0.14); ctx.fillStyle = rgba(mix(t, [0, 0, 0], 0.5), 0.5); ctx.beginPath(); ctx.arc(x + Math.cos(a) * dd, y + Math.sin(a) * dd, cr, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(mix(t, [255, 255, 255], 0.3), 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + Math.cos(a) * dd + cr * 0.2, y + Math.sin(a) * dd + cr * 0.2, cr, Math.PI, Math.PI * 1.5); ctx.stroke() }
    ctx.restore()
    if (ice && rad > 6) { ctx.strokeStyle = 'rgba(240,250,255,0.9)'; ctx.lineWidth = 1; const gx = x - rad * 0.35, gy = y - rad * 0.4; ctx.beginPath(); ctx.moveTo(gx - 5, gy); ctx.lineTo(gx + 5, gy); ctx.moveTo(gx, gy - 5); ctx.lineTo(gx, gy + 5); ctx.stroke() }
  }
  for (let i = 0; i < 90; i++) { const u = r(); boulder(u * W, yAt(u) + spread(), 1.5 + r() * 3.5) }
  const near = [[0.07, 0.93, 0.1], [0.2, 1.02, 0.07], [0.9, 0.2, 0.05], [0.97, 0.35, 0.08], [0.32, 0.86, 0.035]]
  for (const [u, v, s] of near) boulder(u * W, v * H, S * s)
}

// ---------- stations ----------
const metal = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, base: Rgb, k = 1) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, rgba(mix(base, [255, 255, 255], 0.35 * k), 1)); g.addColorStop(0.5, rgba(base, 1)); g.addColorStop(1, rgba(mix(base, [6, 8, 14], 0.8), 1)); return g }
function lights(ctx: Ctx, pts: number[][], col: Rgb, r = 1.2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const [x, y] of pts) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4); g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, TAU); ctx.fill() } ctx.restore() }
function solarWing(ctx: Ctx, x: number, y: number, w: number, h: number, ang: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang)
  ctx.fillStyle = metal(ctx, 0, -h / 2, w, h / 2, [30, 50, 92]); ctx.fillRect(0, -h / 2, w, h)
  ctx.strokeStyle = 'rgba(120,170,230,0.35)'; ctx.lineWidth = 0.7
  for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(w * i / 8, -h / 2); ctx.lineTo(w * i / 8, h / 2); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.stroke()
  ctx.strokeStyle = 'rgba(180,200,220,0.6)'; ctx.strokeRect(0, -h / 2, w, h); ctx.restore()
}
function outpost(ctx: Ctx, W: number, H: number) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.68, L = S * 0.5, hull = [132, 140, 150]
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.38)
  ctx.strokeStyle = 'rgba(170,184,196,0.75)'; ctx.lineWidth = 1.2
  ctx.strokeRect(-L / 2, -S * 0.02, L, S * 0.04)
  for (let i = 0; i < 14; i++) { const x = -L / 2 + i * L / 14; ctx.beginPath(); ctx.moveTo(x, -S * 0.02); ctx.lineTo(x + L / 14, S * 0.02); ctx.stroke() }
  solarWing(ctx, -L * 0.48, -S * 0.04, S * 0.06, S * 0.24, -Math.PI / 2)
  solarWing(ctx, -L * 0.48, S * 0.04, S * 0.06, S * 0.24, Math.PI / 2)
  solarWing(ctx, L * 0.42, -S * 0.04, S * 0.06, S * 0.2, -Math.PI / 2)
  solarWing(ctx, L * 0.42, S * 0.04, S * 0.06, S * 0.2, Math.PI / 2)
  for (const [x, w, h] of [[-0.16, 0.2, 0.09], [0.08, 0.16, 0.11], [0.26, 0.1, 0.07]]) {
    ctx.fillStyle = metal(ctx, 0, -h * S, 0, h * S, hull); ctx.beginPath(); ctx.roundRect(x * L * 2 - w * S / 2, -h * S / 2, w * S, h * S, h * S / 2); ctx.fill()
    ctx.strokeStyle = 'rgba(20,24,34,0.6)'; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x * L * 2 - w * S / 2 + k * w * S / 4, -h * S / 2); ctx.lineTo(x * L * 2 - w * S / 2 + k * w * S / 4, h * S / 2); ctx.stroke() }
  }
  ctx.fillStyle = metal(ctx, 0, 0, S * 0.08, 0, [190, 196, 206]); ctx.beginPath(); ctx.ellipse(L * 0.12, -S * 0.12, S * 0.07, S * 0.03, -0.6, 0, TAU); ctx.fill()
  ctx.strokeStyle = 'rgba(190,200,210,0.8)'; ctx.beginPath(); ctx.moveTo(L * 0.12, -S * 0.05); ctx.lineTo(L * 0.12, -S * 0.12); ctx.stroke()
  ctx.restore()
  lights(ctx, [[cx - L * 0.2, cy + S * 0.04], [cx + L * 0.05, cy - S * 0.06], [cx + L * 0.3, cy - S * 0.14]], [0, 212, 255], 1.3)
}
function stronghold(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.66, R = S * 0.32, r = seeded(id), red = [255, 71, 87]
  const g = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 2); g.addColorStop(0, 'rgba(255,60,70,0.18)'); g.addColorStop(1, 'rgba(255,60,70,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  // Spikes first, then the armoured core over their roots.
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU + r() * 0.2, len = R * (1 + r() * 0.7), w = 0.08 + r() * 0.06
    ctx.fillStyle = metal(ctx, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, [120, 80, 84], 1)
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - w) * R * 0.6, cy + Math.sin(a - w) * R * 0.6); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.lineTo(cx + Math.cos(a + w) * R * 0.6, cy + Math.sin(a + w) * R * 0.6); ctx.fill()
  }
  ctx.beginPath()
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, d = R * (0.66 + r() * 0.16); ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d) }
  ctx.closePath(); ctx.fillStyle = metal(ctx, cx - R, cy - R, cx + R, cy + R, [96, 58, 64], 1); ctx.fill()
  ctx.save(); ctx.clip()
  ctx.strokeStyle = rgba(red, 0.55); ctx.lineWidth = 1.3
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * R * 0.6; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); ctx.lineTo(cx + Math.cos(a + 0.6) * (d + R * 0.3), cy + Math.sin(a + 0.6) * (d + R * 0.3)); ctx.stroke() }
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * R * 0.45; ctx.fillStyle = metal(ctx, 0, cy - R * 0.1, 0, cy + R * 0.1, [90, 60, 64]); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * 0.07, 0, TAU); ctx.fill() }
  ctx.restore()
  lights(ctx, Array.from({ length: 16 }, () => { const a = r() * TAU, d = r() * R * 0.62; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d] }), red, 1.1)
  lights(ctx, [[cx, cy]], red, 4)
}
function patchwork(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.66, r = seeded(id), tones = [[143, 163, 173], [176, 138, 90], [111, 135, 150], [163, 154, 132]]
  const hulls = Array.from({ length: 6 }, (_, i) => ({ x: cx + (r() - 0.5) * S * 0.12, y: cy + (i - 2.5) * S * 0.075, w: S * (0.24 + r() * 0.16), h: S * (0.055 + r() * 0.025), t: (r() - 0.5) * 0.3, c: tones[i % 4] }))
  ctx.strokeStyle = 'rgba(200,214,224,0.55)'; ctx.lineWidth = 1.4
  for (let i = 1; i < hulls.length; i++) for (const dx of [-0.25, 0.1, 0.3]) { ctx.beginPath(); ctx.moveTo(hulls[i - 1].x + dx * S * 0.3, hulls[i - 1].y); ctx.lineTo(hulls[i].x + dx * S * 0.3, hulls[i].y); ctx.stroke() }
  for (const b of hulls) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.t)
    ctx.beginPath(); ctx.moveTo(-b.w / 2, -b.h / 2); ctx.lineTo(b.w / 2 - b.h, -b.h / 2); ctx.lineTo(b.w / 2, 0); ctx.lineTo(b.w / 2 - b.h, b.h / 2); ctx.lineTo(-b.w / 2, b.h / 2); ctx.closePath()
    ctx.fillStyle = metal(ctx, 0, -b.h / 2, 0, b.h / 2, b.c); ctx.fill()
    ctx.save(); ctx.clip()
    ctx.strokeStyle = 'rgba(10,12,18,0.45)'; ctx.lineWidth = 0.8
    for (let k = 1; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-b.w / 2 + k * b.w / 7, -b.h / 2); ctx.lineTo(-b.w / 2 + k * b.w / 7, b.h / 2); ctx.stroke() }
    for (let k = 0; k < 3; k++) { ctx.fillStyle = 'rgba(120,60,30,0.35)'; ctx.beginPath(); ctx.ellipse((r() - 0.5) * b.w, (r() - 0.5) * b.h, b.h * 0.6, b.h * 0.25, r(), 0, TAU); ctx.fill() }
    ctx.restore()
    ctx.fillStyle = 'rgba(255,170,80,0.9)'; ctx.fillRect(-b.w / 2 - 3, -b.h * 0.2, 3, b.h * 0.4)
    ctx.restore()
    lights(ctx, [[b.x - b.w / 2 - 3, b.y], [b.x + b.w * 0.2, b.y - b.h * 0.3]], r() < 0.5 ? [255, 190, 90] : [0, 212, 255], 1)
  }
}

// ---------- relics ----------
function derelict(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.66, r = seeded(id), hull = [92, 98, 108]
  const half = (dx: number, dy: number, ang: number, flip: boolean) => {
    ctx.save(); ctx.translate(cx + dx, cy + dy); ctx.rotate(ang)
    const L = S * 0.3, h = S * 0.11
    ctx.beginPath(); ctx.moveTo(flip ? L : -L, -h / 2); ctx.lineTo(0, -h / 2)
    for (let i = 0; i <= 8; i++) ctx.lineTo((r() - 0.5) * h * 0.5, -h / 2 + i * h / 8)
    ctx.lineTo(flip ? L : -L, h / 2); if (!flip) { ctx.lineTo(-L - h * 0.4, 0) } ctx.closePath()
    ctx.fillStyle = metal(ctx, 0, -h / 2, 0, h / 2, hull, 0.7); ctx.fill()
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(8,10,16,0.6)'; ctx.lineWidth = 0.8
    for (let k = 1; k < 9; k++) { const x = (flip ? 1 : -1) * k * L / 9; ctx.beginPath(); ctx.moveTo(x, -h / 2); ctx.lineTo(x, h / 2); ctx.stroke() }
    ctx.restore()
    // Exposed ribs at the break.
    ctx.strokeStyle = 'rgba(170,176,184,0.7)'; ctx.lineWidth = 1
    for (let k = 0; k < 5; k++) { const y = -h / 2 + (k + 0.5) * h / 5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo((flip ? -1 : 1) * h * (0.2 + r() * 0.4), y + (r() - 0.5) * 4); ctx.stroke() }
    ctx.restore()
  }
  half(-S * 0.04, S * 0.02, -0.25, false); half(S * 0.08, -S * 0.04, -0.55, true)
  for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(150,156,164,${0.3 + r() * 0.5})`; const x = cx + (r() - 0.4) * S * 0.4, y = cy + (r() - 0.5) * S * 0.25; ctx.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 1.5) }
  lights(ctx, [[cx - S * 0.14, cy + S * 0.05]], [255, 120, 60], 1.2)
}
function megastructure(ctx: Ctx, W: number, H: number, id: string) {
  // A section of a vast ring, seen edge-on as it curves past the frame.
  const S = Math.min(W, H), cx = W * 1.2, cy = H * 2.1, R = S * 2.15, w = S * 0.09, steel = [120, 128, 144]
  ctx.save()
  ctx.lineWidth = w; ctx.strokeStyle = metal(ctx, 0, H * 0.4, 0, H * 0.75, steel); ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.08, Math.PI * 1.62); ctx.stroke()
  ctx.lineWidth = w * 0.3; ctx.strokeStyle = 'rgba(200,210,224,0.5)'; ctx.beginPath(); ctx.arc(cx, cy, R - w * 0.42, Math.PI * 1.08, Math.PI * 1.62); ctx.stroke()
  const pts: number[][] = []
  for (let i = 0; i < 80; i++) {
    const a = Math.PI * 1.08 + i / 80 * Math.PI * 0.54, x0 = cx + Math.cos(a) * (R - w / 2), y0 = cy + Math.sin(a) * (R - w / 2), x1 = cx + Math.cos(a) * (R + w / 2), y1 = cy + Math.sin(a) * (R + w / 2)
    ctx.strokeStyle = i % 5 ? 'rgba(8,10,16,0.5)' : 'rgba(230,236,244,0.55)'; ctx.lineWidth = i % 5 ? 0.8 : 2
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
    if (i % 3 === 0) pts.push([cx + Math.cos(a) * (R + w * 0.2), cy + Math.sin(a) * (R + w * 0.2)])
  }
  ctx.restore()
  lights(ctx, pts, [160, 220, 255], 0.8)
}
function artifact(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.6, r = seeded(id), mag = [232, 121, 249]
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.4); glow.addColorStop(0, 'rgba(232,121,249,0.3)'); glow.addColorStop(1, 'rgba(232,121,249,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  const shard = (x: number, y: number, h: number, w: number, a: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a)
    const faces = [[[0, -h], [w, -h * 0.2], [0, h]], [[0, -h], [-w, -h * 0.1], [0, h]]]
    faces.forEach((f, k) => { ctx.beginPath(); f.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath(); const g = ctx.createLinearGradient(-w, -h, w, h); g.addColorStop(0, k ? 'rgba(80,30,110,0.95)' : 'rgba(250,200,255,0.95)'); g.addColorStop(1, k ? 'rgba(30,10,50,0.95)' : 'rgba(160,70,200,0.95)'); ctx.fillStyle = g; ctx.fill() })
    ctx.strokeStyle = rgba(mag, 0.9); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(0, h); ctx.stroke()
    ctx.strokeStyle = rgba(mag, 0.5); for (let i = 0; i < 4; i++) { const yy = -h * 0.6 + i * h * 0.35; ctx.beginPath(); ctx.moveTo(w * 0.15, yy); ctx.lineTo(w * 0.5, yy + h * 0.05); ctx.lineTo(w * 0.35, yy + h * 0.12); ctx.stroke() }
    ctx.restore()
  }
  shard(cx, cy, S * 0.22, S * 0.06, 0.12)
  for (let i = 0; i < 7; i++) { const a = r() * TAU, d = S * (0.14 + r() * 0.12); shard(cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * 0.6, S * (0.02 + r() * 0.03), S * (0.008 + r() * 0.01), r() * TAU) }
  ctx.strokeStyle = rgba(mag, 0.25); ctx.lineWidth = 1; ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.ellipse(cx, cy, S * 0.3, S * 0.1, 0.12, 0, TAU); ctx.stroke(); ctx.setLineDash([])
}

// ---------- empire stations: one design each ----------
function voidbornStation(ctx: Ctx, W: number, H: number) {
  // An obsidian spindle: a long faceted shard with violet seams and loose shards in orbit.
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.6, L = S * 0.42, w = S * 0.09, vio = [155, 89, 182]
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, L); glow.addColorStop(0, 'rgba(155,89,182,0.22)'); glow.addColorStop(1, 'rgba(155,89,182,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.35)
  const faces = [[[0, -L], [w, -L * 0.2], [w * 0.7, L * 0.6], [0, L]], [[0, -L], [-w * 0.8, -L * 0.15], [-w * 0.6, L * 0.6], [0, L]]]
  faces.forEach((f, k) => { ctx.beginPath(); f.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = metal(ctx, -w, -L, w, L, k ? [24, 18, 34] : [58, 48, 78], 0.8); ctx.fill() })
  ctx.strokeStyle = rgba(vio, 0.9); ctx.lineWidth = 1.2
  for (let i = 0; i < 7; i++) { const y = -L * 0.7 + i * L * 0.2; ctx.beginPath(); ctx.moveTo(-w * 0.55, y + w * 0.1); ctx.lineTo(0, y); ctx.lineTo(w * 0.65, y + w * 0.12); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(0, -L); ctx.lineTo(0, L); ctx.stroke()
  ctx.restore()
  const r = seeded('void')
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = S * (0.16 + r() * 0.12), x = cx + Math.cos(a) * d * 1.3, y = cy + Math.sin(a) * d * 0.5, z = S * (0.012 + r() * 0.018); ctx.fillStyle = 'rgba(40,30,56,0.95)'; ctx.beginPath(); ctx.moveTo(x, y - z * 2); ctx.lineTo(x + z, y); ctx.lineTo(x, y + z * 2); ctx.lineTo(x - z, y); ctx.fill(); ctx.strokeStyle = rgba(vio, 0.7); ctx.stroke() }
  lights(ctx, [[cx, cy], [cx + L * 0.34, cy - L * 0.94], [cx - L * 0.34, cy + L * 0.94]], vio, 2)
}
function crimsonStation(ctx: Ctx, W: number, H: number) {
  // A fortress ring: thick armour plates, gun turrets on every face, red running lights.
  const S = Math.min(W, H), cx = W * 0.79, cy = H * 0.64, R = S * 0.28, red = [230, 57, 70], steel = [92, 70, 72]
  const n = 8, pts = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + Math.PI / 8; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.5] })
  ctx.lineJoin = 'round'
  ctx.lineWidth = R * 0.24; ctx.strokeStyle = rgba(mix(steel, [0, 0, 0], 0.5), 1); ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath(); ctx.stroke()
  ctx.lineWidth = R * 0.16; ctx.strokeStyle = metal(ctx, cx, cy - R * 0.5, cx, cy + R * 0.5, steel); ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0], p[1] - R * 0.04)); ctx.closePath(); ctx.stroke()
  ctx.strokeStyle = rgba(red, 0.8); ctx.lineWidth = 1.4; ctx.beginPath(); pts.forEach(p => ctx.lineTo(p[0], p[1] - R * 0.04)); ctx.closePath(); ctx.stroke()
  for (const [x, y] of pts) {
    ctx.fillStyle = metal(ctx, x - 8, y - 8, x + 8, y + 8, [120, 96, 98]); ctx.beginPath(); ctx.arc(x, y - R * 0.12, R * 0.07, Math.PI, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(200,190,190,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - R * 0.15); ctx.lineTo(x - R * 0.12, y - R * 0.22); ctx.stroke()
  }
  ctx.fillStyle = metal(ctx, cx - R * 0.3, cy - R * 0.3, cx + R * 0.3, cy + R * 0.3, steel); ctx.beginPath()
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.lineTo(cx + Math.cos(a) * R * 0.26, cy + Math.sin(a) * R * 0.2) }
  ctx.fill()
  ctx.strokeStyle = 'rgba(60,40,44,0.9)'; ctx.lineWidth = R * 0.05; for (const p of pts.filter((_, i) => i % 2)) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); ctx.stroke() }
  lights(ctx, pts.map(([x, y]) => [x, y + R * 0.06]), red, 1.4); lights(ctx, [[cx, cy]], red, 3)
}
function nebulaStation(ctx: Ctx, W: number, H: number) {
  // Glass domes on a broad platform: gardens and markets lit from inside.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.72, R = S * 0.32, blue = [77, 171, 247]
  ctx.fillStyle = metal(ctx, cx, cy - R * 0.2, cx, cy + R * 0.2, [130, 146, 166]); ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.2, 0, 0, TAU); ctx.fill()
  ctx.fillStyle = 'rgba(30,40,60,1)'; ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.05, R * 0.98, R * 0.17, 0, 0, Math.PI); ctx.fill()
  for (const [dx, r] of [[-0.55, 0.26], [0.05, 0.42], [0.58, 0.3], [-0.2, 0.18]]) {
    const x = cx + dx * R, y = cy - R * 0.02, rr = r * R
    const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.6, 0, x, y - rr * 0.3, rr); g.addColorStop(0, 'rgba(220,240,255,0.55)'); g.addColorStop(0.5, rgba(blue, 0.28)); g.addColorStop(1, rgba(blue, 0.12))
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rr, rr, 0, Math.PI, TAU); ctx.fill()
    ctx.fillStyle = 'rgba(70,150,90,0.55)'; ctx.beginPath(); ctx.ellipse(x, y, rr * 0.9, rr * 0.18, 0, Math.PI, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(200,230,255,0.45)'; ctx.lineWidth = 1
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x, y, rr * k / 4, rr, 0, Math.PI, TAU); ctx.stroke() }
    ctx.beginPath(); ctx.ellipse(x, y, rr, rr, 0, Math.PI, TAU); ctx.stroke()
    lights(ctx, [[x - rr * 0.3, y - rr * 0.1], [x + rr * 0.25, y - rr * 0.15]], [255, 230, 180], 0.8)
  }
  lights(ctx, Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.2] }), blue, 0.9)
}
function outerRimStation(ctx: Ctx, W: number, H: number, id: string) {
  // A long open truss with mismatched modules bolted on wherever there was room.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.66, L = S * 0.62, r = seeded(id), orange = [255, 107, 53]
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.22)
  ctx.strokeStyle = 'rgba(170,160,150,0.8)'; ctx.lineWidth = 1.3; const t = S * 0.035
  ctx.strokeRect(-L / 2, -t, L, t * 2)
  for (let i = 0; i < 18; i++) { const x = -L / 2 + i * L / 18; ctx.beginPath(); ctx.moveTo(x, -t); ctx.lineTo(x + L / 18, t); ctx.moveTo(x, t); ctx.lineTo(x + L / 18, -t); ctx.stroke() }
  const tones = [[150, 120, 90], [110, 120, 130], [170, 150, 110], [90, 100, 96], [140, 90, 70]]
  for (let i = 0; i < 9; i++) {
    const x = -L / 2 + r() * L, up = r() < 0.5 ? -1 : 1, w = S * (0.05 + r() * 0.08), h = S * (0.04 + r() * 0.06), c = tones[i % 5]
    ctx.fillStyle = metal(ctx, 0, -h, 0, h, c, 0.8)
    if (r() < 0.5) ctx.fillRect(x - w / 2, up < 0 ? -t - h : t, w, h)
    else { ctx.beginPath(); ctx.ellipse(x, up * (t + h / 2), w / 2, h / 2, 0, 0, TAU); ctx.fill() }
  }
  ctx.fillStyle = 'rgba(40,60,90,0.9)'; ctx.fillRect(L * 0.32, -t - S * 0.16, S * 0.05, S * 0.14)
  ctx.strokeStyle = 'rgba(200,190,180,0.8)'; ctx.beginPath(); ctx.moveTo(-L * 0.3, -t); ctx.lineTo(-L * 0.3, -t - S * 0.12); ctx.stroke()
  ctx.restore()
  lights(ctx, Array.from({ length: 8 }, () => { const x = (r() - 0.5) * L, y = (r() - 0.5) * S * 0.08; return [cx + x * Math.cos(-0.22) - y * Math.sin(-0.22), cy + x * Math.sin(-0.22) + y * Math.cos(-0.22)] }), orange, 1.1)
}
function mobileBase(ctx: Ctx, W: number, H: number) {
  // A mobile base: a capital hull with a hangar bay, faction stripe and a drive that never goes cold.
  const S = Math.min(W, H), cx = W * 0.76, cy = H * 0.64, L = S * 0.7, h = S * 0.12, hull = [128, 138, 150], acc = [0, 212, 255]
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.18)
  for (const dy of [-h * 0.35, 0, h * 0.35]) { const g = ctx.createLinearGradient(-L / 2, 0, -L / 2 - S * 0.25, 0); g.addColorStop(0, 'rgba(140,220,255,0.7)'); g.addColorStop(1, 'rgba(140,220,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-L / 2, dy - h * 0.12); ctx.lineTo(-L / 2 - S * 0.25, dy); ctx.lineTo(-L / 2, dy + h * 0.12); ctx.fill() }
  ctx.beginPath(); ctx.moveTo(-L / 2, -h / 2); ctx.lineTo(L * 0.3, -h / 2); ctx.lineTo(L / 2, -h * 0.1); ctx.lineTo(L / 2, h * 0.1); ctx.lineTo(L * 0.3, h / 2); ctx.lineTo(-L / 2, h / 2); ctx.closePath()
  ctx.fillStyle = metal(ctx, 0, -h / 2, 0, h / 2, hull); ctx.fill()
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(10,14,22,0.5)'; ctx.lineWidth = 0.8
  for (let i = 1; i < 16; i++) { ctx.beginPath(); ctx.moveTo(-L / 2 + i * L / 16, -h / 2); ctx.lineTo(-L / 2 + i * L / 16, h / 2); ctx.stroke() }
  ctx.fillStyle = rgba(acc, 0.85); ctx.fillRect(-L / 2, -h * 0.08, L, h * 0.06)
  ctx.fillStyle = 'rgba(8,12,20,1)'; ctx.fillRect(L * 0.02, h * 0.08, L * 0.18, h * 0.36)
  ctx.restore()
  ctx.fillStyle = metal(ctx, 0, -h, 0, -h / 2, [150, 160, 172]); ctx.fillRect(-L * 0.18, -h * 0.95, L * 0.1, h * 0.45); ctx.fillRect(-L * 0.24, -h * 0.62, L * 0.2, h * 0.14)
  ctx.restore()
  const at = (x: number, y: number) => [cx + x * Math.cos(-0.18) - y * Math.sin(-0.18), cy + x * Math.sin(-0.18) + y * Math.cos(-0.18)]
  lights(ctx, [at(L * 0.11, h * 0.26), at(L * 0.06, h * 0.3), at(L * 0.16, h * 0.3)], [255, 220, 160], 1)
  lights(ctx, [at(L / 2, 0), at(-L * 0.13, -h * 0.95)], acc, 1.4)
}

// ---------- lore relics: one scene for each named POI ----------
function dataCache(ctx: Ctx, W: number, H: number, id: string) {
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.72, R = S * 0.28, r = seeded(id)
  rockPath(ctx, cx, cy, R, r, 16); ctx.fillStyle = metal(ctx, cx - R, cy - R, cx + R, cy + R, [98, 90, 84]); ctx.fill()
  ctx.save(); ctx.clip(); for (let i = 0; i < 14; i++) { ctx.fillStyle = 'rgba(30,26,24,0.4)'; ctx.beginPath(); ctx.arc(cx + (r() - 0.5) * R * 1.6, cy + (r() - 0.5) * R * 1.2, R * (0.04 + r() * 0.1), 0, TAU); ctx.fill() } ctx.restore()
  const bx = cx - R * 0.1, by = cy - R * 0.45, bw = R * 0.5, bh = R * 0.3
  // Three layers seen at the broken edge: alloy, crystal mesh, alloy.
  ctx.fillStyle = metal(ctx, bx, by - bh, bx + bw, by, [150, 156, 166]); ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh)
  ctx.fillStyle = 'rgba(120,220,230,0.55)'; ctx.fillRect(bx - bw / 2 + 3, by - bh / 2 + 3, bw - 6, bh * 0.18)
  ctx.fillStyle = metal(ctx, bx, by - bh, bx + bw, by, [110, 116, 126]); ctx.fillRect(bx - bw / 2 + 6, by - bh / 2 + 3 + bh * 0.18, bw - 12, bh * 0.6)
  ctx.strokeStyle = 'rgba(200,230,240,0.35)'; ctx.lineWidth = 0.8; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(bx - bw / 2 + 8 + i * bw / 7, by - bh * 0.1); ctx.quadraticCurveTo(bx - bw / 2 + 14 + i * bw / 7, by + bh * 0.1, bx - bw / 2 + 8 + i * bw / 7, by + bh * 0.3); ctx.stroke() }
  ctx.fillStyle = '#05070c'; ctx.fillRect(bx + bw * 0.25, by - bh * 0.05, bw * 0.1, bh * 0.22)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 1; i < 5; i++) { ctx.strokeStyle = `rgba(120,230,255,${0.3 - i * 0.06})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx + bw * 0.3, by + bh * 0.06, i * S * 0.05, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke() }
  ctx.restore()
}
function kerf(ctx: Ctx, W: number, H: number, id: string) {
  // Half a planet: a flat cut face pole to pole, still hot, shedding sheets of dust.
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.66, R = S * 0.36
  ctx.save(); ctx.beginPath(); ctx.rect(cx - R * 0.05, 0, W, H); ctx.clip()
  sphere(ctx, cx, cy, R, 41, PLANETS.scorched.shade); ctx.restore()
  const g = ctx.createRadialGradient(cx - R * 0.05, cy, 0, cx - R * 0.05, cy, R)
  g.addColorStop(0, 'rgba(255,160,80,0.95)'); g.addColorStop(0.35, 'rgba(200,70,30,0.9)'); g.addColorStop(0.75, 'rgba(70,40,36,1)'); g.addColorStop(1, 'rgba(110,96,88,1)')
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx - R * 0.05, cy, R * 0.22, R, 0, 0, TAU); ctx.fill()
  // Strata exposed on the cut face.
  ctx.save(); ctx.beginPath(); ctx.ellipse(cx - R * 0.05, cy, R * 0.22, R, 0, 0, TAU); ctx.clip()
  for (let i = 0; i < 26; i++) { const y = cy - R + i * R / 13; ctx.fillStyle = `rgba(20,12,10,${0.08 + (i % 3) * 0.05})`; ctx.fillRect(cx - R * 0.3, y, R * 0.5, R / 26) }
  ctx.restore()
  const r = seeded(id)
  for (let i = 0; i < 900; i++) { const y = cy + (r() - 0.5) * R * 2, edge = R * 0.22 * Math.sqrt(Math.max(0, 1 - ((y - cy) / R) ** 2)), x = cx - R * 0.05 - edge - r() ** 2 * S * 0.5; ctx.fillStyle = `rgba(200,170,140,${0.05 + r() * 0.2})`; ctx.fillRect(x, y + (cx - x) * 0.15, 1 + r() * 2, 1) }
}
function sortingGround(ctx: Ctx, W: number, H: number, id: string) {
  // Rubble combed into parallel bands, each one size and one kind of rock. The inner bands are empty.
  const S = Math.min(W, H), r = seeded(id), tones = [[170, 120, 90], [130, 130, 136], [190, 170, 130]]
  for (let b = 0; b < 6; b++) {
    const y0 = H * (0.18 + b * 0.13), slope = -0.18
    if (b < 3) { ctx.strokeStyle = 'rgba(180,190,200,0.08)'; ctx.setLineDash([2, 10]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y0 + W * slope); ctx.stroke(); ctx.setLineDash([]); continue }
    const size = S * [0, 0, 0, 0.004, 0.009, 0.018][b], t = tones[b - 3], count = [0, 0, 0, 700, 260, 70][b]
    for (let i = 0; i < count; i++) { const u = r(), x = u * W, y = y0 + x * slope + (r() - 0.5) * S * 0.035; rockPath(ctx, x, y, size * (0.85 + r() * 0.3), r, 7); ctx.fillStyle = rgba(mix(t, [255, 255, 255], r() * 0.25), 0.9); ctx.fill() }
  }
}
function smeltLine(ctx: Ctx, W: number, H: number) {
  // A ribbon of identical fused beads: the far end black, the near end dull red.
  const S = Math.min(W, H), n = 64, rad = S * 0.016
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = W * (1.02 - t * 0.95), y = H * (0.86 - t * 0.55 + Math.sin(t * 3) * 0.04), s = rad * (1 - t * 0.55)
    const heat = 1 - t, c = mix([28, 26, 30], [200, 60, 30], heat ** 1.5)
    if (heat > 0.4) { const g = ctx.createRadialGradient(x, y, 0, x, y, s * 4); g.addColorStop(0, rgba([255, 90, 40], 0.3 * heat)); g.addColorStop(1, 'rgba(255,90,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 4, 0, TAU); ctx.fill() }
    const g = ctx.createRadialGradient(x - s * 0.35, y - s * 0.35, 0, x, y, s); g.addColorStop(0, rgba(mix(c, [255, 220, 180], heat * 0.6), 1)); g.addColorStop(1, rgba(mix(c, [0, 0, 0], 0.5), 1))
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill()
  }
}
function theArray(ctx: Ctx, W: number, H: number) {
  // Something old and active, three kilometres across, ringed by the Collective's instruments.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.58, R = S * 0.3
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 5; i++) { ctx.strokeStyle = `rgba(150,240,220,${0.5 - i * 0.07})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(cx, cy, R * (1 - i * 0.16), R * (1 - i * 0.16) * 0.55, i * 0.5, 0, TAU); ctx.stroke() }
  for (let k = 0; k < 3; k++) { ctx.strokeStyle = 'rgba(150,240,220,0.3)'; ctx.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU + k * 0.35; ctx.lineTo(cx + Math.cos(a) * R * (0.4 + k * 0.2), cy + Math.sin(a) * R * (0.4 + k * 0.2) * 0.55) } ctx.stroke() }
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.25); g.addColorStop(0, 'rgba(220,255,245,0.9)'); g.addColorStop(1, 'rgba(120,230,210,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 0.25, 0, TAU); ctx.fill()
  ctx.restore()
  const pods = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU + 0.3; return [cx + Math.cos(a) * R * 1.35, cy + Math.sin(a) * R * 0.8] })
  for (const [x, y] of pods) {
    ctx.strokeStyle = 'rgba(155,89,182,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.stroke()
    ctx.fillStyle = metal(ctx, x - 6, y - 6, x + 6, y + 6, [70, 64, 90]); ctx.fillRect(x - S * 0.02, y - S * 0.012, S * 0.04, S * 0.024)
  }
  lights(ctx, pods, [155, 89, 182], 1.1)
}
function bloodArena(ctx: Ctx, W: number, H: number) {
  // Tiered stands round a pit, floodlit red, under a shimmering containment dome.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.68, R = S * 0.3, red = [255, 71, 87]
  for (let i = 0; i < 4; i++) { const rr = R * (1 - i * 0.17); ctx.lineWidth = R * 0.12; ctx.strokeStyle = metal(ctx, cx, cy - rr, cx, cy + rr, [96 - i * 14, 56 - i * 8, 60 - i * 8]); ctx.beginPath(); ctx.ellipse(cx, cy + i * R * 0.03, rr, rr * 0.4, 0, 0, TAU); ctx.stroke() }
  ctx.fillStyle = '#12070a'; ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.12, R * 0.4, R * 0.15, 0, 0, TAU); ctx.fill()
  lights(ctx, Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.4] }), red, 0.7)
  lights(ctx, Array.from({ length: 22 }, (_, i) => { const a = i / 22 * TAU; return [cx + Math.cos(a) * R * 0.66, cy + R * 0.06 + Math.sin(a) * R * 0.26] }), [255, 220, 170], 0.5)
  const dome = ctx.createRadialGradient(cx, cy - R * 0.4, 0, cx, cy, R * 1.1); dome.addColorStop(0, 'rgba(255,90,100,0.12)'); dome.addColorStop(1, 'rgba(255,90,100,0.02)')
  ctx.fillStyle = dome; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.05, R * 0.95, 0, Math.PI, TAU); ctx.fill()
  ctx.strokeStyle = 'rgba(255,120,130,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.05, R * 0.95, 0, Math.PI, TAU); ctx.stroke()
}
function combedRing(ctx: Ctx, W: number, H: number) {
  // A ring of grit raked into exact parallel furrows, every one stripped of metal.
  const S = Math.min(W, H), cx = -W * 0.15, cy = H * 1.6, R0 = S * 1.7
  for (let i = 0; i < 60; i++) { const rr = R0 + i * S * 0.006; ctx.strokeStyle = i % 2 ? 'rgba(150,140,128,0.35)' : 'rgba(40,38,40,0.5)'; ctx.lineWidth = S * 0.006; ctx.beginPath(); ctx.arc(cx, cy, rr, -1.25, -0.25); ctx.stroke() }
  const r = seeded('comb'); for (let i = 0; i < 500; i++) { const a = -1.25 + r(), rr = R0 + r() * S * 0.36; ctx.fillStyle = `rgba(190,180,165,${r() * 0.35})`; ctx.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1, 1) }
}
function threshold(ctx: Ctx, W: number, H: number, id: string) {
  // An alien gate the size of a planet, built to reach another galaxy and never switched on.
  // Mirror facets line a deep ring; whole sections are still open frame, and the throat holds only dark.
  const S = Math.min(W, H), cx = W * 0.74, cy = H * 0.5, R = S * 0.46, ember = [255, 110, 70], r = seeded(id)
  const segs = 36, missing = new Set([3, 4, 5, 13, 22, 23, 30])
  for (let d = 6; d >= 0; d--) {
    const k = d / 6, rr = R * (1 - k * 0.42), x = cx + k * R * 0.32, y = cy - k * R * 0.08
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * TAU, a1 = (i + 0.92) / segs * TAU, mid = (a0 + a1) / 2
      if (missing.has(i) && d < 4) {
        // Unbuilt: bare frame, a few struts.
        ctx.strokeStyle = `rgba(170,176,190,${0.55 - k * 0.3})`; ctx.lineWidth = 1
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.9, 0, a0, a1); ctx.stroke()
        ctx.beginPath(); ctx.ellipse(x, y, rr * 0.86, rr * 0.86 * 0.9, 0, a0, a1); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a0) * rr, y + Math.sin(a0) * rr * 0.9); ctx.lineTo(x + Math.cos(a1) * rr * 0.86, y + Math.sin(a1) * rr * 0.86 * 0.9); ctx.stroke()
        continue
      }
      const lit = 0.5 + 0.5 * Math.cos(mid + 2.4), glint = (i * 7 + d * 3) % 5 === 0
      ctx.fillStyle = rgba(mix([22, 20, 30], glint ? [235, 230, 245] : mix(ember, [190, 196, 214], (i % 4) / 4), lit * (1 - k * 0.75)), 1)
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.9, 0, a0, a1); ctx.ellipse(x, y, rr * 0.86, rr * 0.86 * 0.9, 0, a1, a0, true); ctx.fill()
    }
  }
  // The throat: empty and unlit, with a faint dormant shimmer at its rim.
  const tx = cx + R * 0.32, ty = cy - R * 0.08, tr = R * 0.58 * 0.86
  ctx.fillStyle = '#010205'; ctx.beginPath(); ctx.ellipse(tx, ty, tr, tr * 0.9, 0, 0, TAU); ctx.fill()
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = 'rgba(140,170,255,0.12)'; ctx.lineWidth = 3; ctx.setLineDash([2, 9]); ctx.beginPath(); ctx.ellipse(tx, ty, tr * 0.97, tr * 0.87, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([])
  ctx.restore()
  // Unlit emitter nodes round the inner edge, waiting.
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.fillStyle = 'rgba(60,64,80,1)'; ctx.beginPath(); ctx.arc(tx + Math.cos(a) * tr * 1.04, ty + Math.sin(a) * tr * 0.94, S * 0.008, 0, TAU); ctx.fill() }
  // A construction tender working one of the open sections.
  const ga = 4.5 / segs * TAU, gx = cx + Math.cos(ga) * R * 1.02, gy = cy + Math.sin(ga) * R * 0.92
  ctx.fillStyle = metal(ctx, gx - 6, gy - 4, gx + 6, gy + 4, [150, 150, 160]); ctx.fillRect(gx - S * 0.02, gy - S * 0.008, S * 0.04, S * 0.016)
  lights(ctx, [[gx, gy]], [255, 200, 120], 1)
}
function peel(ctx: Ctx, W: number, H: number) {
  // A bare iron core caged in mirror struts, cut into even slices, a third of them gone.
  const S = Math.min(W, H), cx = W * 0.8, cy = H * 0.64, R = S * 0.26
  sphere(ctx, cx, cy, R, 77, (n, lat, o, s) => { const h = fbm(n[0] * 5, n[1] * 5, n[2] * 5, s, 4); const c = mix([90, 70, 60], [170, 150, 140], h); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 1 }, undefined, true)
  // The missing slices: a wedge of empty sky with flat lit faces.
  ctx.fillStyle = '#04070f'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.ellipse(cx, cy, R * 1.02, R * 1.02, 0, -0.4, 1.6); ctx.closePath(); ctx.fill()
  ctx.fillStyle = metal(ctx, cx, cy, cx + R, cy - R * 0.4, [190, 176, 168]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(-0.4) * R, cy + Math.sin(-0.4) * R); ctx.lineTo(cx + Math.cos(-0.4) * R * 0.7, cy + Math.sin(-0.4) * R * 0.7 + R * 0.12); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = 'rgba(235,242,250,0.5)'; ctx.lineWidth = 1.2
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.12 * Math.abs(Math.cos(i / 9 * Math.PI)), R * 1.12, 0, 0, TAU); ctx.stroke() }
  for (const k of [-0.6, 0, 0.6]) { ctx.beginPath(); ctx.ellipse(cx, cy + k * R, R * 1.12 * Math.sqrt(1 - k * k), R * 0.2 * Math.sqrt(1 - k * k), 0, 0, TAU); ctx.stroke() }
}
function emptyBerth(ctx: Ctx, W: number, H: number) {
  // Mirror-faceted arms, each wider than a station, closed around nothing; every scuff points outward.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.58, R = S * 0.22
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.2, outer: number[][] = [], inner: number[][] = []
    for (let k = 0; k <= 16; k++) {
      const t = k / 16, ang = a + t * 0.7, rad = R * (1.7 - 0.6 * t), w = R * 0.5 * (1 - t * 0.5)
      outer.push([cx + Math.cos(ang) * (rad + w), cy + Math.sin(ang) * (rad + w) * 0.7]); inner.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.7])
    }
    ctx.beginPath(); outer.forEach(p => ctx.lineTo(p[0], p[1])); inner.reverse().forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath()
    const lit = 0.5 + 0.5 * Math.cos(a + 2.3)
    ctx.fillStyle = metal(ctx, cx - R * 2, cy - R * 2, cx + R * 2, cy + R * 2, mix([90, 96, 110], [215, 222, 234], lit)); ctx.fill()
    ctx.strokeStyle = 'rgba(235,242,252,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); inner.forEach(p => ctx.lineTo(p[0], p[1])); ctx.stroke()
    ctx.strokeStyle = 'rgba(30,34,44,0.45)'; ctx.lineWidth = 0.8
    for (let k = 3; k < 14; k += 3) { const [x, y] = inner[k]; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + S * 0.025, y - S * 0.008); ctx.stroke() }
  }
  ctx.strokeStyle = 'rgba(200,220,240,0.14)'; ctx.setLineDash([3, 6]); ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.05, R * 0.74, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([])
}
function weld(ctx: Ctx, W: number, H: number, id: string) {
  // A long seam of glassy fused grit along a lost world's orbit, still warm.
  const S = Math.min(W, H), cx = W * 0.2, cy = H * 2.2, R = H * 1.9, r = seeded(id)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = 'rgba(255,120,60,0.08)'; ctx.lineWidth = S * 0.08; ctx.beginPath(); ctx.arc(cx, cy, R, -1.45, -0.55); ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = 'rgba(120,150,150,0.8)'; ctx.lineWidth = S * 0.018; ctx.beginPath(); ctx.arc(cx, cy, R, -1.45, -0.55); ctx.stroke()
  ctx.strokeStyle = 'rgba(210,240,240,0.6)'; ctx.lineWidth = S * 0.004; ctx.beginPath(); ctx.arc(cx, cy - S * 0.004, R, -1.45, -0.55); ctx.stroke()
  const glints = Array.from({ length: 26 }, () => { const a = -1.45 + r() * 0.9; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R] })
  lights(ctx, glints, [220, 250, 255], 0.6)
}
function funnel(ctx: Ctx, W: number, H: number, id: string) {
  // A cone of thin scorched mirror sheets, and a trail of dust bricks from its narrow end.
  const S = Math.min(W, H), tipX = W * 0.62, tipY = H * 0.62, mouthX = W * 1.05, r = seeded(id)
  for (let i = 0; i < 9; i++) {
    const t0 = i / 9, t1 = (i + 1) / 9, y0 = tipY + (t0 - 0.5) * H * 0.9, y1 = tipY + (t1 - 0.5) * H * 0.9
    ctx.fillStyle = rgba(mix([60, 58, 64], [170, 168, 176], (i % 3) / 3), 0.85)
    ctx.beginPath(); ctx.moveTo(tipX, tipY + (t0 - 0.5) * S * 0.03); ctx.lineTo(mouthX, y0); ctx.lineTo(mouthX, y1); ctx.lineTo(tipX, tipY + (t1 - 0.5) * S * 0.03); ctx.fill()
  }
  for (let i = 0; i < 26; i++) { ctx.fillStyle = 'rgba(20,16,14,0.35)'; ctx.beginPath(); ctx.ellipse(tipX + r() * (mouthX - tipX), tipY + (r() - 0.5) * H * 0.5, S * 0.03, S * 0.01, r(), 0, TAU); ctx.fill() }
  for (let i = 0; i < 18; i++) { const x = tipX - (i + 1) * S * 0.03, y = tipY + i * S * 0.006; ctx.fillStyle = metal(ctx, x, y - 4, x, y + 4, [120, 118, 116]); ctx.fillRect(x - S * 0.011, y - S * 0.007, S * 0.022, S * 0.014) }
}
function terminusZero(ctx: Ctx, W: number, H: number, id: string) {
  // A shattered lane fold: the stars behind it ripple, and glassy shards hang round the break.
  const S = Math.min(W, H), cx = W * 0.76, cy = H * 0.56, R = S * 0.3, r = seeded(id)
  for (let i = 0; i < 260; i++) { const a = r() * TAU, d = R * (0.2 + r() * 1.1), wob = Math.sin(d / R * 14) * S * 0.012; ctx.fillStyle = `rgba(232,244,248,${0.4 + r() * 0.4})`; ctx.fillRect(cx + Math.cos(a) * (d + wob), cy + Math.sin(a) * (d + wob) * 0.8, 1.3, 1.3) }
  ctx.strokeStyle = 'rgba(180,220,255,0.18)'; ctx.lineWidth = 1
  for (let i = 1; i < 7; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, R * i / 6, R * i / 6 * 0.8, 0, 0, TAU); ctx.stroke() }
  ctx.strokeStyle = 'rgba(230,245,255,0.6)'; ctx.lineWidth = 1.2
  for (let i = 0; i < 9; i++) { let x = cx, y = cy, a = r() * TAU; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * R * 0.18; y += Math.sin(a) * R * 0.15; ctx.lineTo(x, y) } ctx.stroke() }
  for (let i = 0; i < 16; i++) { const a = r() * TAU, d = R * (0.3 + r() * 0.6), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8, z = S * (0.008 + r() * 0.012); ctx.fillStyle = 'rgba(190,230,255,0.35)'; ctx.beginPath(); ctx.moveTo(x, y - z); ctx.lineTo(x + z * 0.6, y + z * 0.4); ctx.lineTo(x - z * 0.5, y + z * 0.7); ctx.fill() }
}
function spindle(ctx: Ctx, W: number, H: number) {
  // A spike of fused rock longer than a moon is wide, threaded with rings of cut stone; the top ring is unfinished.
  const S = Math.min(W, H), x = W * 0.8, top = H * 0.06, bot = H * 1.05, w = S * 0.022
  ctx.fillStyle = metal(ctx, x - w, 0, x + w, 0, [120, 116, 120]); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + w, bot); ctx.lineTo(x - w, bot); ctx.closePath(); ctx.fill()
  const r = seeded('spindle')
  for (let i = 0; i < 8; i++) {
    const t = 0.25 + i * 0.09, y = lerp(bot, top, t), rw = S * (0.13 - i * 0.008), rh = rw * 0.28, last = i === 7
    ctx.lineWidth = S * 0.028; ctx.strokeStyle = metal(ctx, x - rw, y, x + rw, y, [150 - i * 4, 140 - i * 4, 128 - i * 4])
    ctx.beginPath(); ctx.ellipse(x, y, rw, rh, 0, 0, last ? Math.PI * 1.1 : TAU); ctx.stroke()
    if (i < 3) for (let k = 0; k < 10; k++) { const a = r() * TAU; ctx.fillStyle = 'rgba(30,28,30,0.55)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * rw, y + Math.sin(a) * rh, S * 0.004, 0, TAU); ctx.fill() }
  }
}
function foundersWreck(ctx: Ctx, W: number, H: number, id: string) {
  // The original Federation trade ship, scuttled in Haven orbit and kept lit as a memorial.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.64, L = S * 0.62, h = S * 0.14, r = seeded(id), blue = [77, 171, 247]
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.12)
  ctx.beginPath(); ctx.moveTo(-L / 2, -h * 0.3); ctx.lineTo(-L * 0.38, -h / 2); ctx.lineTo(L * 0.32, -h / 2); ctx.quadraticCurveTo(L / 2, -h * 0.4, L / 2, 0); ctx.quadraticCurveTo(L / 2, h * 0.4, L * 0.32, h / 2); ctx.lineTo(-L * 0.38, h / 2); ctx.lineTo(-L / 2, h * 0.3); ctx.closePath()
  ctx.fillStyle = metal(ctx, 0, -h / 2, 0, h / 2, [112, 120, 132], 0.8); ctx.fill()
  ctx.save(); ctx.clip()
  for (let i = 0; i < 6; i++) { ctx.fillStyle = metal(ctx, 0, -h / 2, 0, h / 2, [96, 92, 84]); ctx.fillRect(-L * 0.3 + i * L * 0.1, -h * 0.42, L * 0.085, h * 0.84) }
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#04070f'; ctx.beginPath(); ctx.ellipse(-L * 0.25 + r() * L * 0.5, (r() - 0.5) * h * 0.6, S * 0.025, S * 0.014, r(), 0, TAU); ctx.fill() }
  ctx.fillStyle = rgba(blue, 0.8); ctx.fillRect(-L / 2, -h * 0.05, L, h * 0.05)
  ctx.restore(); ctx.restore()
  const at = (x: number, y: number) => [cx + x * Math.cos(0.12) - y * Math.sin(0.12), cy + x * Math.sin(0.12) + y * Math.cos(0.12)]
  lights(ctx, [at(-L / 2, 0), at(L / 2, 0), at(0, -h / 2), at(-L * 0.25, h / 2), at(L * 0.25, h / 2)], blue, 1.5)
}
function oldSurveyStation(ctx: Ctx, W: number, H: number, id: string) {
  // A gutted survey platform with half its hull gone; the navigation beacon still runs.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.62, R = S * 0.24, r = seeded(id), orange = [255, 107, 53]
  ctx.fillStyle = metal(ctx, cx - R, cy - R, cx + R, cy + R, [110, 108, 104], 0.7); ctx.beginPath(); ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, R, 0.4, Math.PI + 0.9); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = 'rgba(170,166,160,0.8)'; ctx.lineWidth = 1.2
  for (let i = 0; i < 9; i++) { const a = Math.PI + 0.9 + i * 0.28; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R * (0.7 + r() * 0.35), cy + Math.sin(a) * R * (0.7 + r() * 0.35)); ctx.stroke() }
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.6, Math.PI + 0.9, TAU + 0.4); ctx.stroke()
  for (const a of [0.9, 1.8, 2.7]) { const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; ctx.fillStyle = metal(ctx, x - 5, y - 5, x + 5, y + 5, [140, 136, 128]); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillRect(0, -R * 0.05, R * 0.25, R * 0.1); ctx.fillRect(R * 0.2, -R * 0.12, R * 0.06, R * 0.24); ctx.restore() }
  for (let i = 0; i < 40; i++) { const a = r() * TAU, d = R * (1.1 + r() * 0.5); ctx.fillStyle = `rgba(150,146,140,${0.3 + r() * 0.4})`; ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + r() * 2, 1 + r()) }
  ctx.strokeStyle = 'rgba(190,186,180,0.9)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - R * 1.25); ctx.stroke()
  lights(ctx, [[cx, cy - R * 1.25]], orange, 3)
}
function processingNodes(ctx: Ctx, W: number, H: number, id: string) {
  // Computational substrate: dark slabs in formation, traced with Voidborn light.
  const S = Math.min(W, H), r = seeded(id), vio = [155, 89, 182], cyan = [0, 212, 255]
  for (let row = 0; row < 5; row++) for (let col = 0; col < 6; col++) {
    const depth = row / 4, x = W * (0.52 + col * 0.085 + depth * 0.04), y = H * (0.3 + row * 0.15), w = S * (0.05 + depth * 0.03), h = w * 0.6
    if (r() < 0.15) continue
    ctx.fillStyle = metal(ctx, x, y - h, x, y + h, [36 + depth * 20, 32 + depth * 18, 50 + depth * 20], 0.6)
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y - h * 0.5); ctx.lineTo(x + w, y + h * 0.4); ctx.lineTo(x, y + h * 0.9); ctx.lineTo(x - w * 0.2, y + h * 0.4); ctx.lineTo(x - w * 0.2, y - h * 0.5); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = rgba(r() < 0.5 ? vio : cyan, 0.7); ctx.lineWidth = 0.8
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.3); ctx.lineTo(x + w * 0.5, y - h * 0.05); ctx.lineTo(x + w * 0.5, y + h * 0.3); ctx.lineTo(x + w * 0.9, y + h * 0.15); ctx.stroke()
    if (r() < 0.4) lights(ctx, [[x + w * 0.5, y + h * 0.3]], cyan, 0.8)
  }
}
function jumpGate(ctx: Ctx, W: number, H: number, online: boolean, id: string) {
  // A player-built gate: a segmented ring on a truss spine, with supply pods. Online, the ring holds a lit lane field.
  const S = Math.min(W, H), cx = W * 0.7, cy = H * 0.58, R = S * 0.27, acc = [0, 212, 255], r = seeded(id)
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.15)
  if (online) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.9); g.addColorStop(0, 'rgba(190,240,255,0.55)'); g.addColorStop(0.6, 'rgba(0,212,255,0.25)'); g.addColorStop(1, 'rgba(0,212,255,0.05)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.4, R * 0.88, 0, 0, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(160,235,255,0.35)'; ctx.lineWidth = 1
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.ellipse(0, 0, R * 0.4 * i / 6, R * 0.88 * i / 6, 0, 0, TAU); ctx.stroke() }
  }
  for (let i = 0; i < 12; i++) {
    const a0 = i / 12 * TAU + 0.03, a1 = (i + 1) / 12 * TAU - 0.03, lit = 0.5 + 0.5 * Math.cos((a0 + a1) / 2 + 2.3)
    ctx.fillStyle = rgba(mix([40, 46, 58], [176, 186, 200], lit), 1)
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.48, R, 0, a0, a1); ctx.ellipse(0, 0, R * 0.4, R * 0.88, 0, a1, a0, true); ctx.fill()
  }
  ctx.strokeStyle = 'rgba(170,178,190,0.8)'; ctx.lineWidth = 1.2
  ctx.strokeRect(R * 0.5, -S * 0.015, R * 1.2, S * 0.03)
  for (let i = 0; i < 8; i++) { const x = R * 0.5 + i * R * 0.15; ctx.beginPath(); ctx.moveTo(x, -S * 0.015); ctx.lineTo(x + R * 0.15, S * 0.015); ctx.stroke() }
  for (let i = 0; i < 3; i++) { const x = R * (0.8 + i * 0.3); ctx.fillStyle = metal(ctx, x, -S * 0.04, x, S * 0.04, [140, 120, 90]); ctx.beginPath(); ctx.roundRect(x - S * 0.02, (i % 2 ? 1 : -1) * S * 0.035 - S * 0.018, S * 0.04, S * 0.036, S * 0.01); ctx.fill() }
  ctx.restore()
  const at = (x: number, y: number) => [cx + x * Math.cos(-0.15) - y * Math.sin(-0.15), cy + x * Math.sin(-0.15) + y * Math.cos(-0.15)]
  const ring = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return at(Math.cos(a) * R * 0.48, Math.sin(a) * R) })
  lights(ctx, ring, online ? acc : [255, 140, 60], online ? 1.3 : 0.8)
}
function factionStation(ctx: Ctx, W: number, H: number, tag: string, col: Rgb) {
  // A station a player faction founded: a modular hub with docking arms, painted in the faction colour, its tag on the hull.
  const S = Math.min(W, H), cx = W * 0.78, cy = H * 0.64, R = S * 0.24, hull = [124, 132, 144]
  for (const a of [0.2, 1.8, 3.4, 5.0]) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a)
    ctx.fillStyle = metal(ctx, 0, -R * 0.08, 0, R * 0.08, hull); ctx.fillRect(R * 0.5, -R * 0.07, R * 0.75, R * 0.14)
    ctx.fillStyle = metal(ctx, 0, -R * 0.14, 0, R * 0.14, [150, 156, 166]); ctx.fillRect(R * 1.2, -R * 0.14, R * 0.12, R * 0.28)
    ctx.fillStyle = rgba(col, 0.85); ctx.fillRect(R * 0.62, -R * 0.07, R * 0.05, R * 0.14)
    ctx.restore()
  }
  ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; ctx.lineTo(cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62) } ctx.closePath()
  ctx.fillStyle = metal(ctx, cx - R, cy - R, cx + R, cy + R, hull); ctx.fill()
  ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = R * 0.05; ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 0, TAU); ctx.fillStyle = metal(ctx, cx - R * 0.4, cy - R * 0.4, cx + R * 0.4, cy + R * 0.4, [96, 104, 116]); ctx.fill()
  ctx.fillStyle = rgba(col, 0.95); ctx.font = `700 ${Math.round(R * 0.22)}px Rajdhani, Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tag, cx, cy)
  const ends = [0.2, 1.8, 3.4, 5.0].map(a => [cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3])
  lights(ctx, ends, col, 1.4)
  lights(ctx, Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU + Math.PI / 8; return [cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62] }), [255, 230, 180], 0.7)
}
type Scene = (ctx: Ctx, W: number, H: number, id: string, p: Poi) => void
const LORE: Record<string, Scene> = { shielded_data_cache: dataCache, the_kerf: kerf, sorting_ground: sortingGround, smelt_line: smeltLine, the_array: theArray, blood_arena: bloodArena,
  combed_ring: combedRing, the_threshold: threshold, the_peel: peel, empty_berth: emptyBerth, the_weld: weld, the_funnel: funnel,
  terminus_zero: terminusZero, the_spindle: spindle, founders_wreck: foundersWreck, old_survey_station: oldSurveyStation, processing_nodes: processingNodes }

// ---------- moons, asteroids, wormholes ----------
PLANETS.moon = { size: 0.24, craters: 110, shade(n, lat, o, s) {
  const h = fbm(n[0] * 2.2, n[1] * 2.2, n[2] * 2.2, s, 6), mare = sstep(0.52, 0.44, fbm(n[0] * 1.3 + 4, n[1] * 1.3, n[2] * 1.3, s + 9, 4))
  const c = mix(mix([128, 126, 122], [190, 188, 184], sstep(0.3, 0.75, h)), [70, 72, 76], mare * 0.75)
  o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } }
const ROCK: Record<string, Rgb> = { metallic: [150, 150, 158], carbonaceous: [78, 72, 68], silicate: [170, 146, 116] }
function asteroid(ctx: Ctx, W: number, H: number, cls: string, id: string) {
  // One tumbling rock filling the corner: a lumpy body, lit from the upper left and pitted with craters.
  const S = Math.min(W, H), R = S * 0.34, cx = W * 0.78, cy = H * 0.66, base = ROCK[cls] ?? [132, 124, 116]
  const sd = [...id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 9), cr = craterField(id, 60)
  const radius = (a: number) => 0.72 + 0.4 * fbm(Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0, sd, 4)
  const size = Math.ceil(R * 2.4), img = ctx.createImageData(size, size), d = img.data
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - size / 2) / R, y = (py - size / 2) / R, q = Math.hypot(x, y) / radius(Math.atan2(y, x))
    if (q >= 1) continue
    // Treat the outline as a squashed sphere: its normal comes from the scaled position.
    const z = Math.sqrt(1 - q * q), nx = x / (q || 1) * q, ny = y / (q || 1) * q, len = Math.hypot(nx, ny, z), n = [nx / len, ny / len, z / len]
    const h = fbm(n[0] * 3, n[1] * 3, n[2] * 3, sd, 6), bump = ridge(n[0] * 6, n[1] * 6, n[2] * 6, sd + 3, 4)
    const c = mix(mix(base, [20, 18, 16], 0.45), mix(base, [255, 255, 255], 0.15), h)
    let shade = 1
    for (const k of cr) { const t = Math.acos(clamp(n[0] * k.c[0] + n[1] * k.c[1] + n[2] * k.c[2], -1, 1)) / k.r; if (t < 1.15) shade *= t < 0.85 ? 0.7 : t < 1 ? 1.25 : 1.06 }
    const diff = clamp(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] + (bump - 0.5) * 0.25), lit = (0.05 + 0.95 * diff ** 0.9) * shade, i = (py * size + px) * 4
    d[i] = c[0] * lit; d[i + 1] = c[1] * lit; d[i + 2] = c[2] * lit; d[i + 3] = 255 * sstep(1, 0.97, q)
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = size; cv.getContext('2d')!.putImageData(img, 0, 0)
  ctx.drawImage(cv, cx - size / 2, cy - size / 2)
  // A few chips drifting with it.
  const r = seeded(id + 'chips')
  for (let i = 0; i < 7; i++) { const a = Math.PI + r() * 1.6, dd = R * (1.3 + r() * 0.8), x = cx + Math.cos(a) * dd, y = cy + Math.sin(a) * dd, rr = S * (0.006 + r() * 0.014); rockPath(ctx, x, y, rr, r, 8); ctx.fillStyle = metal(ctx, x - rr, y - rr, x + rr, y + rr, base, 0.6); ctx.fill() }
}
function wormhole(ctx: Ctx, W: number, H: number, kind: string, id: string) {
  // A throat in space: light from the far side swirls round it in thin arms.
  // An entrance is dark at the centre, an exit spills light out, a collapsed one is only a dim scar.
  const S = Math.min(W, H), cx = W * 0.76, cy = H * 0.56, R = S * 0.13, r = seeded(id)
  const exit = kind === 'wormhole_exit', dead = kind === 'wormhole_collapsed'
  const col = exit ? [255, 214, 150] : [120, 190, 255]
  const halo = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * (dead ? 3 : 5))
  halo.addColorStop(0, rgba(col, dead ? 0.08 : 0.3)); halo.addColorStop(1, rgba(col, 0)); ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H)
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  // Spiral arms of streaked light. A collapsed throat keeps only broken stubs.
  const arms = dead ? 3 : 5
  for (let k = 0; k < arms; k++) {
    const a0 = k / arms * TAU + r()
    for (let i = 0; i < (dead ? 40 : 160); i++) {
      const t = r(), rad = R * (1.05 + t * 3.2), a = a0 + t * 3.4 * (exit ? -1 : 1) + (r() - 0.5) * 0.25, len = 0.05 + (1 - t) * 0.12
      ctx.strokeStyle = rgba(mix(col, [255, 255, 255], 1 - t), (dead ? 0.12 : 0.35) * (1 - t))
      ctx.lineWidth = 0.6 + (1 - t) * 1.6
      ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * 0.78, 0, a, a + len); ctx.stroke()
    }
  }
  // Stars from behind, bent into a ring round the throat.
  for (let i = 0; i < 90; i++) { const a = r() * TAU, rad = R * (1.15 + r() ** 3 * 0.9); ctx.fillStyle = `rgba(232,244,248,${(dead ? 0.15 : 0.5) * r()})`; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.78, 2.2, 0.7, a + Math.PI / 2, 0, TAU); ctx.fill() }
  if (!dead) { ctx.strokeStyle = rgba(mix(col, [255, 255, 255], 0.6), 0.85); ctx.lineWidth = Math.max(1, R * 0.04); ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.04, R * 0.81, 0, 0, TAU); ctx.stroke() }
  ctx.restore()
  if (exit) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0.2))
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.78, 0, 0, TAU); ctx.fill()
  } else {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, '#000'); g.addColorStop(0.85, '#02040a'); g.addColorStop(1, dead ? 'rgba(20,24,34,0.6)' : 'rgba(30,60,110,0.9)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, R * (dead ? 0.6 : 1), R * (dead ? 0.42 : 0.78), dead ? 0.4 : 0, 0, TAU); ctx.fill()
    if (dead) { ctx.strokeStyle = 'rgba(150,170,200,0.3)'; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { const a = r() * TAU; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.1, R * 0.86, 0, a, a + 0.4 + r() * 0.6); ctx.stroke() } }
  }
}

// ---------- Sol: one scene for each named POI ----------
Object.assign<Record<string, Planet>, Record<string, Planet>>(PLANETS, {
  earth: { size: 0.4, atm: [90, 150, 255], spec: true, shade(n, lat, o, s) {
    const h = fbm(n[0] * 2, n[1] * 2, n[2] * 2, s, 6), water = h < 0.56
    let c = water ? mix([8, 30, 84], [26, 90, 160], sstep(0.4, 0.56, h)) : h < 0.64 ? mix([52, 104, 50], [96, 118, 60], (h - 0.56) / 0.08) : mix([126, 110, 76], [180, 168, 146], sstep(0.64, 0.74, h))
    if (lat > 0.84 - (h - 0.5) * 0.3) c = [236, 242, 248]
    const cl = fbm(n[0] * 3 + 9, n[1] * 6.5, n[2] * 3, s + 99, 5); c = mix(c, [246, 249, 252], sstep(0.52, 0.7, cl) * 0.95)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = water && cl < 0.52 } },
  mars: { size: 0.34, atm: [230, 170, 140], spec: true, night: [255, 180, 100], shade(n, lat, o, s) {
    // Rust plains given over to factories, green climbing the old canyon walls.
    const h = fbm(n[0] * 2.4, n[1] * 2.4, n[2] * 2.4, s, 6), canyon = ridge(n[0] * 2.2 + 3, n[1] * 2.2, n[2] * 2.2, s + 4, 5)
    let c = mix([142, 66, 38], [206, 128, 80], sstep(0.3, 0.72, h))
    const sea = h < 0.285, green = Math.max(sstep(0.86, 0.95, canyon), sstep(0.34, 0.3, h))
    c = mix(c, mix([46, 104, 52], [96, 140, 70], h), green * 0.9)
    if (sea) c = mix([16, 50, 96], [34, 96, 140], sstep(0.22, 0.285, h))
    if (lat > 0.9) c = [230, 222, 214]
    const fab = sstep(0.62, 0.72, fbm(n[0] * 14, n[1] * 14, n[2] * 14, s + 8, 3)) * (1 - green)
    c = mix(c, [110, 96, 92], fab * 0.5)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = sea ? 0 : fab * 0.8; o[4] = sea } },
  venus: { size: 0.36, atm: [255, 220, 150], shade(n, lat, o, s) {
    const w = fbm(n[0] * 2.5, n[1] * 2.5, n[2] * 2.5, s, 5), v = Math.sin(n[1] * 7 + Math.atan2(n[2], n[0]) * 2 + w * 6) * 0.5 + 0.5
    const c = mix(mix([206, 168, 96], [244, 222, 160], v), [250, 240, 206], sstep(0.55, 0.8, fbm(n[0] * 6, n[1] * 3, n[2] * 6, s + 3, 4)) * 0.7)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  saturn: { size: 0.4, atm: [240, 220, 170], rings: [[214, 196, 160], -0.18], shade(n, lat, o, s) {
    const w = fbm(n[0] * 3, n[1] * 1.5, n[2] * 3, s, 4), b = Math.sin(n[1] * 18 + w * 2) * 0.5 + 0.5
    const c = mix([200, 172, 120], [236, 218, 172], b * 0.5 + w * 0.4)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  uranus: { size: 0.36, atm: [170, 236, 240], rings: [[190, 220, 230], -1.42], shade(n, lat, o, s) {
    const c = mix([140, 204, 214], [176, 228, 232], fbm(n[0] * 2, n[1] * 2, n[2] * 2, s, 3) * 0.6 + Math.abs(n[0]) * 0.3)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
  neptune: { size: 0.36, atm: [110, 160, 255], shade(n, lat, o, s) {
    const w = fbm(n[0] * 3, n[1] * 1.5, n[2] * 3, s, 5), b = Math.sin(n[1] * 11 + w * 4) * 0.5 + 0.5
    let c = mix([24, 58, 170], [60, 110, 220], b * 0.6 + w * 0.3)
    // A dark storm, and bright cirrus racing past it.
    const sx = n[0] - 0.2, sy = (n[1] + 0.25) * 1.8, sd = Math.hypot(sx, sy)
    c = mix(c, [14, 30, 100], sstep(0.16, 0.08, sd))
    c = mix(c, [236, 244, 255], sstep(0.9, 0.98, ridge(n[0] * 3, n[1] * 20, n[2] * 3, s + 6, 3)) * 0.45)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 } },
})
function solStar(ctx: Ctx, W: number, H: number) {
  // The ancestor star, and far off in its light one small blue dot.
  drawStar(ctx, W, H, 'G2V', 'sol_star')
  const S = Math.min(W, H), x = W * 0.3, y = H * 0.28
  lights(ctx, [[x, y]], [120, 170, 255], 1.2)
  ctx.fillStyle = 'rgb(150,190,255)'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, S * 0.003), 0, TAU); ctx.fill()
}
function mercury(ctx: Ctx, W: number, H: number) {
  // Bare rock in the sun's glare; mining glints in the craters.
  const S = Math.min(W, H), g = ctx.createRadialGradient(-W * 0.1, -H * 0.1, 0, -W * 0.1, -H * 0.1, S * 1.2)
  g.addColorStop(0, 'rgba(255,240,200,0.55)'); g.addColorStop(0.4, 'rgba(255,220,160,0.15)'); g.addColorStop(1, 'rgba(255,220,160,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'scorched', 'mercury'), r = seeded('mercury')
  lights(ctx, Array.from({ length: 6 }, () => { const a = r() * TAU, d = r() * R * 0.8; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d] }).filter(([x, y]) => x + y > cx + cy), [255, 200, 120], 0.7)
}
function venus(ctx: Ctx, W: number, H: number) {
  // Acid cloud with atmospheric processors floating in it, centuries into a job barely started.
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'venus', 'venus'), r = seeded('venus')
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + 0.3 + i * 0.32, x = cx + Math.cos(a) * R * 1.08, y = cy + Math.sin(a) * R * 1.08, w = R * 0.09
    ctx.fillStyle = metal(ctx, x - w, y - w, x + w, y + w, [150, 150, 140]); ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.35, a + Math.PI / 2, 0, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(220,210,170,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98); ctx.stroke()
    lights(ctx, [[x, y]], r() < 0.5 ? [120, 255, 160] : [255, 230, 150], 0.9)
  }
}
function earth(ctx: Ctx, W: number, H: number) {
  // Blue and white and kept untouched: no industry in orbit, only a ring of memorial beacons.
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'earth', 'earth')
  lights(ctx, Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [cx + Math.cos(a + 0.4) * R * 1.25, cy - R * 0.1 + Math.sin(a + 0.4) * R * 0.35] }), [200, 220, 255], 0.9)
}
function mars(ctx: Ctx, W: number, H: number) {
  drawPlanet(ctx, W, H, 'mars', 'mars')
}
function jupiter(ctx: Ctx, W: number, H: number) {
  // The storm turning like a slow eye, and refinery lights ringing the planet like a harbour.
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'jovian', 'jupiter')
  const pts = Array.from({ length: 70 }, (_, i) => { const a = i / 70 * TAU; return [cx + Math.cos(a) * R * 1.3, cy + Math.sin(a - 0.3) * R * 0.22 - Math.cos(a) * R * 0.25] })
  lights(ctx, pts.filter(([x, y]) => Math.hypot(x - cx, y - cy) > R * 1.02 || y > cy), [255, 200, 120], 0.55)
}
function jovianExtraction(ctx: Ctx, W: number, H: number) {
  // Skimming in Jupiter's upper cloud: the banded deck fills the lower frame, and skimmers trail wakes through it.
  const S = Math.min(W, H), BANDS = [[226, 206, 170], [184, 132, 88], [238, 222, 196], [160, 104, 70], [214, 176, 128]]
  const w = Math.ceil(W / 2), h = Math.ceil(H / 2), img = ctx.createImageData(w, h), d = img.data
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x * 2, Y = y * 2, horizon = H * 0.42 + ((X - W * 0.5) / W) ** 2 * H * 0.35
    if (Y < horizon - 6) continue
    const depth = Math.max(0, (Y - horizon) / (H - horizon + 1)), u = X / S * 3, v = Math.pow(depth, 0.6) * 9
    const turb = fbm(u * (1 - depth * 0.5), v, 1, 21, 5), t = v + turb * 2.4, i0 = Math.floor(t)
    let c = mix(BANDS[i0 % 5], BANDS[(i0 + 1) % 5], sstep(0.4, 1, t - i0))
    c = mix(c, [250, 242, 228], sstep(0.62, 0.8, fbm(u * 3, v * 2, 4, 22, 4)) * 0.4)
    const lit = 0.55 + 0.45 * depth, i = (y * w + x) * 4
    d[i] = c[0] * lit; d[i + 1] = c[1] * lit; d[i + 2] = c[2] * lit; d[i + 3] = 255 * sstep(horizon - 6, horizon + 2, Y)
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d')!.putImageData(img, 0, 0); ctx.drawImage(cv, 0, 0, W, H)
  const haze = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.55); haze.addColorStop(0, 'rgba(240,200,150,0)'); haze.addColorStop(1, 'rgba(240,200,150,0.25)'); ctx.fillStyle = haze; ctx.fillRect(0, H * 0.3, W, H * 0.25)
  const r = seeded('skim')
  for (let i = 0; i < 4; i++) {
    const x = W * (0.45 + i * 0.13), y = H * (0.5 + r() * 0.25), L = S * (0.05 + i * 0.012)
    const g = ctx.createLinearGradient(x, y, x - L * 4, y + L * 0.4); g.addColorStop(0, 'rgba(255,245,225,0.5)'); g.addColorStop(1, 'rgba(255,245,225,0)')
    ctx.strokeStyle = g; ctx.lineWidth = L * 0.18; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - L * 4, y + L * 0.4); ctx.stroke()
    ctx.fillStyle = metal(ctx, x - L, y - L * 0.2, x + L, y + L * 0.2, [140, 146, 156]); ctx.beginPath(); ctx.moveTo(x + L * 0.6, y); ctx.lineTo(x - L * 0.4, y - L * 0.18); ctx.lineTo(x - L * 0.4, y + L * 0.18); ctx.fill()
    lights(ctx, [[x - L * 0.4, y]], [0, 212, 255], 0.8)
  }
}
function mainBelt(ctx: Ctx, W: number, H: number) {
  // The great quarry: rock everywhere, and mining rigs working the bigger boulders.
  drawBelt(ctx, W, H, false, 'main_belt')
  const S = Math.min(W, H), r = seeded('rigs')
  for (let i = 0; i < 5; i++) {
    const u = 0.15 + r() * 0.8, x = u * W, y = H * (0.98 - 0.78 * u + 0.32 * u * u), L = S * 0.03
    ctx.fillStyle = metal(ctx, x, y - L, x, y + L, [150, 140, 110]); ctx.fillRect(x - L / 2, y - L * 0.6, L, L * 0.35)
    ctx.strokeStyle = 'rgba(255,160,80,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - L * 0.25); ctx.lineTo(x + L * 0.3, y + L * 0.4); ctx.stroke()
    lights(ctx, [[x - L / 2, y - L * 0.6], [x + L * 0.3, y + L * 0.4]], [255, 170, 90], 0.8)
  }
}
function kuiper(ctx: Ctx, W: number, H: number) {
  // Comets in cold storage, and tugs hauling ice sunward on long tethers.
  drawBelt(ctx, W, H, true, 'kuiper_ice_fields')
  const S = Math.min(W, H), r = seeded('tugs')
  lights(ctx, [[W * 0.06, H * 0.08]], [255, 240, 200], 2)
  for (let i = 0; i < 3; i++) {
    const x = W * (0.3 + i * 0.2), y = H * (0.4 + r() * 0.2), L = S * 0.055, ix = x + L * 2.2, iy = y + L * 1.1
    rockPath(ctx, ix, iy, L * 0.8, r, 9); ctx.fillStyle = metal(ctx, ix - L, iy - L, ix + L, iy + L, [200, 226, 242], 1); ctx.fill()
    ctx.strokeStyle = 'rgba(200,220,235,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ix, iy); ctx.stroke()
    ctx.fillStyle = metal(ctx, x - L / 2, y - L / 4, x + L / 2, y + L / 4, [150, 156, 166]); ctx.fillRect(x - L / 2, y - L / 5, L, L * 0.4)
    const g = ctx.createLinearGradient(x - L / 2, y, x - L * 3, y - L * 1.4); g.addColorStop(0, 'rgba(140,220,255,0.7)'); g.addColorStop(1, 'rgba(140,220,255,0)')
    ctx.strokeStyle = g; ctx.lineWidth = L * 0.2; ctx.beginPath(); ctx.moveTo(x - L / 2, y); ctx.lineTo(x - L * 3, y - L * 1.4); ctx.stroke()
  }
}
function saturn(ctx: Ctx, W: number, H: number) {
  // The ringed giant, with hazy orange Titan off to one side.
  drawPlanet(ctx, W, H, 'saturn', 'saturn')
  const S = Math.min(W, H)
  sphere(ctx, W * 0.42, H * 0.36, S * 0.045, 7, (n, lat, o, s) => { const c = mix([200, 130, 50], [236, 170, 80], fbm(n[0] * 3, n[1] * 3, n[2] * 3, s, 3)); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0; o[4] = 0 }, [255, 180, 90], false)
}
Object.assign<Record<string, Scene>, Record<string, Scene>>(LORE, { sol_star: solStar, mercury, venus, earth, sol_central: solCentral, mars, main_belt: mainBelt, jupiter, jovian_extraction_zone: jovianExtraction,
  saturn, uranus: (ctx, W, H) => drawPlanet(ctx, W, H, 'uranus', 'uranus'), neptune: (ctx, W, H) => drawPlanet(ctx, W, H, 'neptune', 'neptune'), kuiper_ice_fields: kuiper })

// ---------- empire capitals: one scene for each named POI ----------
Object.assign<Record<string, Planet>, Record<string, Planet>>(PLANETS, {
  krynn_prime: { size: 0.38, atm: [200, 120, 100], night: [255, 80, 60], shade(n, lat, o, s) {
    // One fortification that happens to have weather: batteries on every ridge, magazines in the valleys.
    const h = fbm(n[0] * 2.4, n[1] * 2.4, n[2] * 2.4, s, 6), rd = ridge(n[0] * 4, n[1] * 4, n[2] * 4, s + 2, 4)
    let c = h < 0.42 ? mix([40, 44, 56], [60, 70, 80], h / 0.42) : mix([88, 84, 76], [130, 116, 100], sstep(0.42, 0.75, h))
    const fort = sstep(0.9, 0.96, rd) * (h > 0.42 ? 1 : 0)
    c = mix(c, [70, 60, 62], fort * 0.6)
    const cl = fbm(n[0] * 3 + 5, n[1] * 6, n[2] * 3, s + 50, 5); c = mix(c, [210, 200, 196], sstep(0.6, 0.78, cl) * 0.8)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = fort * 0.5; o[4] = h < 0.42 } },
  haven_prime: { size: 0.42, atm: [255, 220, 150], night: [255, 214, 140], shade(n, lat, o, s) {
    // Paved from pole to pole: a grid of districts cut by bright arteries; the night side glows like a ledger held up to a lamp.
    const lon = Math.atan2(n[2], n[0]), la = Math.asin(n[1]), blocks = fbm(n[0] * 9, n[1] * 9, n[2] * 9, s, 3)
    const street = Math.max(sstep(0.9, 0.97, Math.abs(Math.sin(lon * 36))), sstep(0.9, 0.97, Math.abs(Math.sin(la * 36))))
    const artery = Math.max(sstep(0.985, 0.998, Math.abs(Math.sin(lon * 6 + 0.5))), sstep(0.985, 0.998, Math.abs(Math.sin(la * 6))))
    let c = mix([92, 98, 108], [140, 142, 146], blocks)
    c = mix(c, [176, 168, 146], Math.max(street * 0.22, artery * 0.6))
    const cl = fbm(n[0] * 3, n[1] * 5, n[2] * 3, s + 9, 4), clear = 1 - sstep(0.62, 0.8, cl); c = mix(c, [236, 232, 224], (1 - clear) * 0.7)
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = (0.15 + blocks * 0.2 + street * 0.4 + artery * 0.6) * clear; o[4] = 0 } },
})
Object.assign<typeof CLOUDS, typeof CLOUDS>(CLOUDS, {
  furnace: { a: [255, 120, 50], b: [255, 210, 120], k: 0.58 },
  siphon: { a: [255, 110, 70], b: [255, 170, 120], k: 0.66 },
  thin: { a: [90, 160, 200], b: [140, 200, 230], k: 0.72 },
})
const beltY = (H: number, u: number) => H * (0.98 - 0.78 * u + 0.32 * u * u)
function limb(ctx: Ctx, W: number, H: number, key: string, seed: number) {
  // A world filling the lower left corner, behind whatever orbits it.
  const P = PLANETS[key]; sphere(ctx, W * 0.18, H * 1.18, Math.min(W, H) * 0.62, seed, P.shade, P.atm, P.spec, P.night)
}
function ship(ctx: Ctx, x: number, y: number, L: number, ang: number, col: Rgb) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang)
  ctx.fillStyle = metal(ctx, 0, -L * 0.2, 0, L * 0.2, [140, 146, 156]); ctx.beginPath(); ctx.moveTo(L * 0.6, 0); ctx.lineTo(-L * 0.4, -L * 0.2); ctx.lineTo(-L * 0.3, 0); ctx.lineTo(-L * 0.4, L * 0.2); ctx.fill()
  ctx.restore(); lights(ctx, [[x - Math.cos(ang) * L * 0.35, y - Math.sin(ang) * L * 0.35]], col, 0.7)
}
// Voidborn: Nexus Prime
function nexusStar(ctx: Ctx, W: number, H: number) {
  // A red giant run as infrastructure: collector arrays hang in its light in exact rows.
  drawStar(ctx, W, H, 'M3III', 'nexus_star')
  for (let i = 0; i < 6; i++) { const x = W * (0.12 + i * 0.1), y = H * (0.2 + i * 0.07); solarWing(ctx, x, y, Math.min(W, H) * 0.1, Math.min(W, H) * 0.035, 0.6) }
  lights(ctx, Array.from({ length: 6 }, (_, i) => [W * (0.12 + i * 0.1), H * (0.2 + i * 0.07)]), [155, 89, 182], 0.9)
}
function theCore(ctx: Ctx, W: number, H: number) {
  // A thought the Collective is having in physical space, fed by fractures in the dimension around it.
  const S = Math.min(W, H), r = seeded('core'), cx = W * 0.8, cy = H * 0.6
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 6; i++) {
    let x = cx, y = cy, a = r() * TAU; ctx.strokeStyle = `rgba(200,140,255,${0.25 + r() * 0.3})`; ctx.lineWidth = 1 + r() * 1.5; ctx.beginPath(); ctx.moveTo(x, y)
    for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * S * 0.07; y += Math.sin(a) * S * 0.06; ctx.lineTo(x, y) } ctx.stroke()
  }
  ctx.restore()
  voidbornStation(ctx, W, H)
}
function materialHarvesters(ctx: Ctx, W: number, H: number) {
  // Automated rigs crawl the belt in tidy ranks; a thin seam of energy crystal glows through the rock.
  drawBelt(ctx, W, H, false, 'material_harvesters')
  const S = Math.min(W, H), r = seeded('harv'), seam = []
  for (let i = 0; i < 60; i++) { const u = r(); seam.push([u * W, beltY(H, u) + (r() - 0.5) * S * 0.03]) }
  lights(ctx, seam, [0, 230, 255], 0.6)
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const u = 0.2 + i * 0.12, x = u * W, y = beltY(H, u) - S * 0.06 + row * S * 0.05, L = S * 0.018
    ctx.fillStyle = metal(ctx, x - L, y - L, x + L, y + L, [70, 64, 90]); ctx.fillRect(x - L, y - L * 0.5, L * 2, L)
    lights(ctx, [[x, y]], [155, 89, 182], 0.6)
  }
}
function stellarSiphon(ctx: Ctx, W: number, H: number) {
  // Collectors orbit the red giant and draw its outer atmosphere off in long streams.
  const S = Math.min(W, H), cx = W * 1.05, cy = H * 1.1, R = S * 0.55
  const g = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 1.8); g.addColorStop(0, 'rgba(255,110,70,0.5)'); g.addColorStop(1, 'rgba(255,110,70,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const d = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx, cy, R); d.addColorStop(0, 'rgb(255,170,110)'); d.addColorStop(0.8, 'rgb(220,80,50)'); d.addColorStop(1, 'rgb(150,40,30)')
  ctx.fillStyle = d; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill()
  drawCloud(ctx, W, H, 'gas_cloud', 'siphon', 'stellar_siphon')
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 4; i++) {
    const a = Math.PI + 0.35 + i * 0.28, sx = cx + Math.cos(a) * R, sy = cy + Math.sin(a) * R, ex = cx + Math.cos(a) * R * 1.7, ey = cy + Math.sin(a) * R * 1.7
    const s = ctx.createLinearGradient(sx, sy, ex, ey); s.addColorStop(0, 'rgba(255,150,90,0.6)'); s.addColorStop(1, 'rgba(255,200,150,0.1)')
    ctx.strokeStyle = s; ctx.lineWidth = S * 0.012; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + S * 0.05, (sy + ey) / 2, ex, ey); ctx.stroke()
  }
  ctx.restore()
  for (let i = 0; i < 4; i++) { const a = Math.PI + 0.35 + i * 0.28, x = cx + Math.cos(a) * R * 1.72, y = cy + Math.sin(a) * R * 1.72, z = S * 0.025; ctx.fillStyle = metal(ctx, x - z, y - z, x + z, y + z, [70, 64, 90]); ctx.beginPath(); ctx.arc(x, y, z, 0, TAU); ctx.fill(); lights(ctx, [[x, y]], [155, 89, 182], 1) }
}
function nullMatter(ctx: Ctx, W: number, H: number) {
  // Reality thins here: lumps of null matter swallow the light, and the stars around them smear.
  drawBelt(ctx, W, H, false, 'null_matter_anomaly')
  const S = Math.min(W, H), r = seeded('null')
  for (let i = 0; i < 7; i++) {
    const u = 0.15 + r() * 0.75, x = u * W, y = beltY(H, u) + (r() - 0.5) * S * 0.12, R = S * (0.02 + r() * 0.05)
    const g = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.2); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 2.2, 0, TAU); ctx.fill()
    rockPath(ctx, x, y, R, r, 9); ctx.fillStyle = '#000'; ctx.fill(); ctx.strokeStyle = 'rgba(155,89,182,0.6)'; ctx.lineWidth = 1; ctx.stroke()
    ctx.strokeStyle = 'rgba(200,190,255,0.15)'; ctx.beginPath(); ctx.ellipse(x, y, R * 1.6, R * 1.3, r(), 0, TAU); ctx.stroke()
  }
}
function cryogenicReserve(ctx: Ctx, W: number, H: number) {
  // Volatiles kept near absolute zero, held in a faint containment lattice.
  drawBelt(ctx, W, H, true, 'cryogenic_reserve')
  ctx.strokeStyle = 'rgba(150,200,255,0.12)'; ctx.lineWidth = 1
  for (let i = 0; i < 10; i++) { const u = i / 9; ctx.beginPath(); ctx.moveTo(u * W, beltY(H, u) - H * 0.12); ctx.lineTo(u * W, beltY(H, u) + H * 0.12); ctx.stroke() }
  for (const off of [-0.12, 0.12]) { ctx.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30; ctx.lineTo(u * W, beltY(H, u) + H * off) } ctx.stroke() }
  lights(ctx, Array.from({ length: 10 }, (_, i) => { const u = i / 9; return [u * W, beltY(H, u) - H * 0.12] }), [155, 89, 182], 0.7)
}
// Crimson: Krynn
function krynnsFury(ctx: Ctx, W: number, H: number) {
  // A swollen red giant that lays dull furnace red over everything.
  drawStar(ctx, W, H, 'M0III', 'krynns_fury')
  ctx.fillStyle = 'rgba(120,20,10,0.18)'; ctx.fillRect(0, 0, W, H)
}
function krynnPrime(ctx: Ctx, W: number, H: number) {
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'krynn_prime', 'krynn_prime'), r = seeded('kp')
  // Defence platforms on station over the batteries.
  lights(ctx, Array.from({ length: 10 }, (_, i) => { const a = Math.PI + 0.1 + i * 0.16; return [cx + Math.cos(a) * R * 1.15, cy + Math.sin(a) * R * 1.15] }), [230, 57, 70], 0.8)
  ctx.strokeStyle = 'rgba(255,120,100,0.5)'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { const a = Math.PI + 0.4 + r() * 1.2, x = cx + Math.cos(a) * R * 0.95, y = cy + Math.sin(a) * R * 0.95; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6); ctx.stroke() }
}
function warCitadel(ctx: Ctx, W: number, H: number) {
  // High Command in the shadow of Krynn Prime's batteries.
  limb(ctx, W, H, 'krynn_prime', 17); crimsonStation(ctx, W, H)
}
function warMaterials(ctx: Ctx, W: number, H: number) {
  // The weapons plants' belt: some rocks still glow where a test round went through.
  drawBelt(ctx, W, H, false, 'war_materials')
  const S = Math.min(W, H), r = seeded('wm')
  for (let i = 0; i < 18; i++) { const u = r(), x = u * W, y = beltY(H, u) + (r() - 0.5) * S * 0.1, g = ctx.createRadialGradient(x, y, 0, x, y, S * 0.02); g.addColorStop(0, 'rgba(255,200,120,0.9)'); g.addColorStop(0.3, 'rgba(255,80,40,0.6)'); g.addColorStop(1, 'rgba(255,60,30,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, S * 0.02, 0, TAU); ctx.fill() }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; const t = ctx.createLinearGradient(W * 0.1, H * 0.2, W * 0.9, H * 0.55); t.addColorStop(0, 'rgba(255,90,60,0)'); t.addColorStop(1, 'rgba(255,200,150,0.7)'); ctx.strokeStyle = t; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W * 0.1, H * 0.2); ctx.lineTo(W * 0.9, H * 0.55); ctx.stroke(); ctx.restore()
}
function furnaceVents(ctx: Ctx, W: number, H: number) {
  // Gas boiling off a volcanic moon, glowing at the edges, worked by harvesters in shifts.
  const S = Math.min(W, H)
  drawCloud(ctx, W, H, 'gas_cloud', 'furnace', 'furnace_vents')
  sphere(ctx, W * 0.8, H * 0.8, S * 0.18, 23, PLANETS.lava_world.shade, PLANETS.lava_world.atm, false)
  ship(ctx, W * 0.45, H * 0.4, S * 0.04, 0.3, [255, 200, 120]); ship(ctx, W * 0.55, H * 0.32, S * 0.03, 0.3, [255, 200, 120])
}
function cometGraves(ctx: Ctx, W: number, H: number) {
  // A fleet of comets torn apart by the red giant: shards trailing what is left of their tails.
  drawBelt(ctx, W, H, true, 'shattered_comet_graves')
  const S = Math.min(W, H), r = seeded('graves')
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 6; i++) { const x = W * (0.2 + r() * 0.7), y = H * (0.15 + r() * 0.4), L = S * (0.12 + r() * 0.15), g = ctx.createLinearGradient(x, y, x + L, y - L * 0.4); g.addColorStop(0, 'rgba(200,230,255,0.5)'); g.addColorStop(1, 'rgba(200,230,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = S * 0.01; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y - L * 0.4); ctx.stroke() }
  ctx.restore()
  ctx.fillStyle = 'rgba(120,20,10,0.12)'; ctx.fillRect(0, 0, W, H)
}
// Nebula: Haven
function havenStar(ctx: Ctx, W: number, H: number) {
  // A steady golden star, the promise on every bond certificate; merchant traffic streams past it.
  drawStar(ctx, W, H, 'G5V', 'haven_star')
  const S = Math.min(W, H)
  for (let i = 0; i < 7; i++) ship(ctx, W * (0.1 + i * 0.09), H * (0.3 + i * 0.03), S * 0.02, 0.33, [77, 171, 247])
}
function havenPrime(ctx: Ctx, W: number, H: number) {
  const [cx, cy, R] = drawPlanet(ctx, W, H, 'haven_prime', 'haven_prime')
  lights(ctx, Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return [cx + Math.cos(a) * R * 1.2, cy + Math.sin(a) * R * 0.3 - R * 0.2] }), [255, 220, 150], 0.5)
}
function grandExchange(ctx: Ctx, W: number, H: number) {
  // The largest market in the galaxy, with ships queued for berths.
  limb(ctx, W, H, 'haven_prime', 19); nebulaStation(ctx, W, H)
  const S = Math.min(W, H)
  for (let i = 0; i < 6; i++) ship(ctx, W * (0.45 + i * 0.045), H * (0.3 + i * 0.035), S * 0.022, 0.6, [77, 171, 247])
}
function commerceFields(ctx: Ctx, W: number, H: number) {
  // Metal rock worked around the clock; facet-druse crusted in gem-cut planes flash in the starlight.
  drawBelt(ctx, W, H, false, 'commerce_fields')
  const S = Math.min(W, H), r = seeded('druse')
  for (let i = 0; i < 12; i++) {
    const u = r(), x = u * W, y = beltY(H, u) + (r() - 0.5) * S * 0.08, z = S * (0.008 + r() * 0.01)
    ctx.fillStyle = `rgba(${180 + r() * 70 | 0},220,255,0.9)`; ctx.beginPath(); ctx.moveTo(x, y - z); ctx.lineTo(x + z * 0.8, y); ctx.lineTo(x, y + z); ctx.lineTo(x - z * 0.8, y); ctx.fill()
    lights(ctx, [[x, y]], [200, 240, 255], 0.5)
  }
  lights(ctx, Array.from({ length: 8 }, (_, i) => { const u = 0.1 + i * 0.11; return [u * W, beltY(H, u) - S * 0.1] }), [77, 171, 247], 0.8)
}
function tradeWinds(ctx: Ctx, W: number, H: number) {
  // A drifting gas cloud cut into extraction claims, each marked by a buoy line.
  drawCloud(ctx, W, H, 'gas_cloud', 'molecular_cloud', 'trade_winds')
  ctx.strokeStyle = 'rgba(77,171,247,0.3)'; ctx.setLineDash([3, 8]); ctx.lineWidth = 1
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(W * i / 4, 0); ctx.lineTo(W * i / 4 - W * 0.1, H); ctx.stroke() }
  ctx.setLineDash([])
  lights(ctx, Array.from({ length: 12 }, (_, i) => { const k = (i % 3) + 1, t = Math.floor(i / 3) / 3.2 + 0.1; return [W * k / 4 - W * 0.1 * t, H * t] }), [77, 171, 247], 0.8)
}
function frostmarket(ctx: Ctx, W: number, H: number) {
  // Ice sheets cut into numbered lots, every tonne sold forward before the drill bites.
  const S = Math.min(W, H), r = seeded('lots')
  for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
    const x = W * (0.42 + col * 0.12 + row * 0.03), y = H * (0.45 + row * 0.17), w = W * 0.11, h = H * 0.13
    if (r() < 0.15) continue
    ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.35, 1, 0, 0)
    ctx.fillStyle = metal(ctx, 0, 0, w, h, [196, 220, 236], 1); ctx.fillRect(0, 0, w * 0.94, h * 0.9)
    ctx.strokeStyle = 'rgba(80,120,160,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(0, 0, w * 0.94, h * 0.9)
    ctx.fillStyle = 'rgba(40,70,110,0.8)'; ctx.font = `600 ${Math.round(h * 0.22)}px Rajdhani, Inter, sans-serif`; ctx.fillText(`${row + 1}${String.fromCharCode(65 + col)}-${(r() * 90 + 10) | 0}`, w * 0.08, h * 0.3)
    ctx.restore()
  }
  lights(ctx, [[W * 0.5, H * 0.4], [W * 0.75, H * 0.58], [W * 0.62, H * 0.75]], [77, 171, 247], 1)
}
// Outer Rim: Frontier
function frontierStar(ctx: Ctx, W: number, H: number) {
  // A K dwarf that brightens and sags without warning: here caught mid-flare.
  drawStar(ctx, W, H, 'K5V', 'frontier_star')
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  const S = Math.min(W, H), cx = W * 0.9, cy = H * 0.92, g = ctx.createRadialGradient(cx, cy, S * 0.3, cx, cy, S * 1.2); g.addColorStop(0, 'rgba(255,200,140,0.35)'); g.addColorStop(1, 'rgba(255,200,140,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  for (const [t, s] of [[0.55, 0.05], [0.35, 0.03], [0.2, 0.06]]) { const x = cx + (W * 0.1 - cx) * t, y = cy + (H * 0.1 - cy) * t, f = ctx.createRadialGradient(x, y, 0, x, y, S * s); f.addColorStop(0, 'rgba(255,210,160,0.25)'); f.addColorStop(1, 'rgba(255,210,160,0)'); ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, S * s, 0, TAU); ctx.fill() }
  ctx.restore()
}
function veilNebula(ctx: Ctx, W: number, H: number) {
  // A stellar nursery, its folds threaded with crystal that catches the young stars' light.
  drawCloud(ctx, W, H, 'nebula', 'stellar_nursery', 'veil_nebula')
  const r = seeded('veil'); lights(ctx, Array.from({ length: 24 }, () => [W * r(), H * (0.4 + r() * 0.5)]), [140, 240, 255], 0.5)
}
function driftersHaze(ctx: Ctx, W: number, H: number) {
  // Gas too thin to feel and thick enough to fill a tank; one last outbound crew tops off.
  drawCloud(ctx, W, H, 'gas_cloud', 'thin', 'drifters_haze')
  const S = Math.min(W, H); ship(ctx, W * 0.7, H * 0.5, S * 0.12, -0.2, [255, 107, 53])
  ctx.strokeStyle = 'rgba(160,220,240,0.4)'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(W * 0.7, H * 0.5); ctx.lineTo(W * 0.62, H * 0.58); ctx.stroke(); ctx.setLineDash([])
}
function icecapDrift(ctx: Ctx, W: number, H: number) {
  // Frozen debris on the cold margin, where Hollow pilgrims pick across the ridges on stilted legs.
  drawBelt(ctx, W, H, true, 'icecap_drift')
  const S = Math.min(W, H), bx = W * 0.72, by = H * 0.7, R = S * 0.2, r = seeded('hollow')
  rockPath(ctx, bx, by, R, r, 14); ctx.fillStyle = metal(ctx, bx - R, by - R, bx + R, by + R, [196, 220, 236], 1); ctx.fill()
  for (let i = 0; i < 4; i++) {
    const x = bx - R * 0.5 + i * R * 0.3, y = by - R * 0.5 + Math.abs(i - 1.5) * R * 0.08, l = S * 0.08
    ctx.strokeStyle = 'rgba(40,36,50,0.95)'; ctx.lineWidth = Math.max(1.2, l * 0.04)
    for (const dx of [-1, -0.3, 0.4, 1]) { ctx.beginPath(); ctx.moveTo(x, y - l); ctx.lineTo(x + dx * l * 0.35, y); ctx.stroke() }
    ctx.fillStyle = 'rgba(70,64,80,1)'; ctx.beginPath(); ctx.ellipse(x, y - l, l * 0.25, l * 0.14, 0, 0, TAU); ctx.fill()
    ctx.fillStyle = 'rgba(30,40,60,0.8)'; ctx.beginPath(); ctx.arc(x + l * 0.5, y + 2, 1.5, 0, TAU); ctx.fill()
  }
}
function pioneerFields(ctx: Ctx, W: number, H: number) {
  // Where new Explorers learn to mine, close enough to home that a bad day ends in a short tow.
  drawBelt(ctx, W, H, false, 'pioneer_fields')
  const S = Math.min(W, H)
  for (const [u, dy] of [[0.35, -0.08], [0.6, -0.1]]) {
    const x = u * W, y = beltY(H, u) + dy * H; ship(ctx, x, y, S * 0.06, 0.8, [255, 107, 53])
    ctx.strokeStyle = 'rgba(255,140,80,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + S * 0.03, beltY(H, u + 0.03)); ctx.stroke()
  }
  ship(ctx, W * 0.82, H * 0.3, S * 0.08, -0.6, [0, 212, 255]); ship(ctx, W * 0.72, H * 0.38, S * 0.06, -0.6, [255, 107, 53])
  ctx.strokeStyle = 'rgba(200,210,220,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(W * 0.79, H * 0.32); ctx.lineTo(W * 0.74, H * 0.37); ctx.stroke()
}
Object.assign<Record<string, Scene>, Record<string, Scene>>(LORE, {
  nexus_star: nexusStar, the_core: theCore, material_harvesters: materialHarvesters, stellar_siphon: stellarSiphon, null_matter_anomaly: nullMatter, cryogenic_reserve: cryogenicReserve,
  krynns_fury: krynnsFury, krynn_prime: krynnPrime, war_citadel: warCitadel, war_materials: warMaterials, furnace_vents: furnaceVents, shattered_comet_graves: cometGraves,
  haven_star: havenStar, haven_prime: havenPrime, grand_exchange: grandExchange, commerce_fields: commerceFields, trade_winds: tradeWinds, frostmarket_flats: frostmarket,
  frontier_star: frontierStar, mobile_capital: (ctx, W, H) => patchwork(ctx, W, H, 'mobile_capital'), veil_nebula: veilNebula, drifters_haze: driftersHaze, icecap_drift: icecapDrift, pioneer_fields: pioneerFields,
})

// ---------- Solarian stations: one family, refined per station ----------
// A wheel habitat in Confederacy gold and blue: a plated ring on spokes round a hub with a docking spire
// and solar arrays. Options add the pieces each station's description names.
function solarianWheel(ctx: Ctx, cx: number, cy: number, R: number, o: WheelOpts = {}) {
  const gold = o.gold ?? [214, 176, 92], blue = [74, 144, 217], k = 0.44, tilt = -0.12, r = seeded(o.seed ?? 'sol')
  const at = (a: number, rr = R, dz = 0) => [cx + Math.cos(a) * rr * Math.cos(tilt) - (Math.sin(a) * rr * k + dz) * Math.sin(tilt), cy + Math.cos(a) * rr * Math.sin(tilt) + (Math.sin(a) * rr * k + dz) * Math.cos(tilt)]
  const arc = (a0: number, a1: number, rr: number, w: number, style: string | CanvasGradient) => { ctx.lineWidth = w; ctx.strokeStyle = style; ctx.beginPath(); for (let i = 0; i <= 48; i++) { const p = at(a0 + (a1 - a0) * i / 48, rr); ctx.lineTo(p[0], p[1]) } ctx.stroke() }
  const tube = R * (o.tube ?? 0.24)
  // Axis: solar arrays at both ends, then the spire through the hub.
  const top = at(0, 0, -R * 0.95), bot = at(0, 0, R * 0.75)
  ctx.lineCap = 'round'
  ctx.strokeStyle = metal(ctx, top[0] - 5, 0, top[0] + 5, 0, [170, 176, 186]); ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(bot[0], bot[1]); ctx.stroke()
  if (!o.noWings) for (const [p, s] of [[top, -1], [top, 1], [bot, -1], [bot, 1]] as [number[], number][]) solarWing(ctx, p[0] + s * R * 0.05, p[1], R * 0.5, R * 0.15, s < 0 ? Math.PI + tilt : tilt)
  // Far half of the ring, dimmer, then spokes and hub, then the near half over them.
  const shade = (base: Rgb, f: number) => metal(ctx, cx, cy - R * k - tube, cx, cy + R * k + tube, mix(base, [10, 12, 20], f))
  arc(Math.PI, TAU, R, tube, shade(gold, 0.35))
  arc(Math.PI, TAU, R, tube * 0.25, rgba(mix(blue, [0, 0, 0], 0.3), 0.8))
  const spokes = o.spokes ?? 6
  for (let i = 0; i < spokes; i++) { const p = at(i / spokes * TAU + 0.3, R * 0.95); ctx.strokeStyle = 'rgba(190,186,170,0.8)'; ctx.lineWidth = R * 0.025; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); ctx.stroke() }
  const hub = R * 0.26
  ctx.fillStyle = metal(ctx, cx - hub, cy - hub, cx + hub, cy + hub, mix(gold, [255, 255, 255], 0.15)); ctx.beginPath(); ctx.ellipse(cx, cy, hub, hub * 0.75, tilt, 0, TAU); ctx.fill()
  ctx.strokeStyle = rgba(blue, 0.9); ctx.lineWidth = R * 0.02; ctx.beginPath(); ctx.ellipse(cx, cy, hub * 0.7, hub * 0.5, tilt, 0, TAU); ctx.stroke()
  arc(0, Math.PI, R, tube, shade(gold, 0))
  arc(0, Math.PI, R - tube * 0.3, tube * 0.18, 'rgba(255,240,190,0.55)')
  arc(0, Math.PI, R + tube * 0.25, tube * 0.22, rgba(blue, 0.85))
  // Hull plate seams.
  ctx.strokeStyle = 'rgba(40,32,20,0.5)'; ctx.lineWidth = 1
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI, p0 = at(a, R - tube / 2), p1 = at(a, R + tube / 2); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke() }
  // Biosphere decks: glass bands lit green from inside.
  if (o.biosphere) for (let d = 0; d < 3; d++) arc(0.2, Math.PI - 0.2, R - tube * 0.3 + d * tube * 0.3, tube * 0.2, `rgba(${110 + d * 30},235,150,0.85)`)
  // Windows: rows of warm lights on the near half; dark ones where the budget ran out.
  const win = []
  for (let i = 0; i < (o.windows ?? 60); i++) { const a = 0.05 + i / (o.windows ?? 60) * (Math.PI - 0.1); if (r() > (o.dark ?? 0)) win.push(at(a, R + tube * (r() < 0.5 ? -0.05 : 0.08))) }
  lights(ctx, win, [255, 228, 170], 0.55)
  const far = Array.from({ length: 20 }, (_, i) => at(Math.PI + 0.1 + i / 20 * (Math.PI - 0.2)))
  lights(ctx, far.filter(() => r() > (o.dark ?? 0)), [255, 220, 160], 0.35)
  lights(ctx, [top, bot, [cx, cy]], [255, 217, 61], 1.4)
  return at
}
function solarianStation(ctx: Ctx, W: number, H: number) {
  // A gold wheel habitat on spokes, solar arrays on its axis: orderly, well-lit, built to last.
  const S = Math.min(W, H); solarianWheel(ctx, W * 0.74, H * 0.58, S * 0.34)
}
function drydock(ctx: Ctx, x: number, y: number, L: number, ang: number) {
  // An open frame with a hull inside it, lit by work lamps.
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang)
  ctx.fillStyle = metal(ctx, 0, -L * 0.1, 0, L * 0.1, [130, 138, 150]); ctx.beginPath(); ctx.moveTo(L * 0.45, 0); ctx.lineTo(L * 0.2, -L * 0.09); ctx.lineTo(-L * 0.4, -L * 0.09); ctx.lineTo(-L * 0.4, L * 0.09); ctx.lineTo(L * 0.2, L * 0.09); ctx.fill()
  ctx.strokeStyle = 'rgba(214,190,130,0.85)'; ctx.lineWidth = Math.max(1, L * 0.012)
  ctx.strokeRect(-L / 2, -L * 0.16, L, L * 0.32)
  for (let i = 0; i <= 8; i++) { const xx = -L / 2 + i * L / 8; ctx.beginPath(); ctx.moveTo(xx, -L * 0.16); ctx.lineTo(xx, L * 0.16); ctx.stroke() }
  ctx.restore()
  const pts: number[][] = []; for (let i = 0; i <= 8; i += 2) for (const s of [-1, 1]) { const xx = -L / 2 + i * L / 8, yy = s * L * 0.16; pts.push([x + xx * Math.cos(ang) - yy * Math.sin(ang), y + xx * Math.sin(ang) + yy * Math.cos(ang)]) }
  lights(ctx, pts, [255, 240, 210], 0.8)
}
function trafficLane(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, n: number, col: Rgb) {
  // Marker buoys and a queue of ships along a lane.
  ctx.strokeStyle = rgba(col, 0.18); ctx.setLineDash([2, 6]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([])
  lights(ctx, Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1)]), col, 0.6)
}
function solCentral(ctx: Ctx, W: number, H: number) {
  // Confederacy Central Command at its measured distance from Earth: precision drydocks, a three-deck
  // biosphere glowing green through the ring, and traffic queued in exact lanes for its permits.
  const S = Math.min(W, H)
  limb(ctx, W, H, 'earth', 31)
  trafficLane(ctx, W * 0.36, H * 0.16, W * 0.7, H * 0.44, 9, [74, 144, 217])
  for (let i = 0; i < 4; i++) ship(ctx, W * (0.42 + i * 0.07), H * (0.21 + i * 0.058), S * 0.022, 0.68, [255, 217, 61])
  drydock(ctx, W * 0.52, H * 0.86, S * 0.42, -0.12)
  solarianWheel(ctx, W * 0.76, H * 0.5, S * 0.34, { biosphere: true, windows: 90, seed: 'central' })
}
function siriusObservatory(ctx: Ctx, W: number, H: number) {
  // The Confederacy's research hub: a wheel bristling with dishes and one great telescope, in Sirius's white glare.
  const S = Math.min(W, H), g = ctx.createRadialGradient(W, 0, 0, W, 0, S * 1.1); g.addColorStop(0, 'rgba(225,235,255,0.5)'); g.addColorStop(1, 'rgba(225,235,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  limb(ctx, W, H, 'terran', 47)
  const cx = W * 0.74, cy = H * 0.62, R = S * 0.26
  // The telescope: a long tube off the hub, aimed at the stars.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-2.3)
  ctx.fillStyle = metal(ctx, 0, -R * 0.09, 0, R * 0.09, [200, 204, 212]); ctx.fillRect(R * 0.1, -R * 0.08, R * 1.3, R * 0.16)
  ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.ellipse(R * 1.4, 0, R * 0.03, R * 0.09, 0, 0, TAU); ctx.fill()
  ctx.strokeStyle = 'rgba(74,144,217,0.9)'; ctx.lineWidth = R * 0.02; for (const x of [0.4, 0.8, 1.2]) { ctx.beginPath(); ctx.moveTo(R * x, -R * 0.08); ctx.lineTo(R * x, R * 0.08); ctx.stroke() }
  ctx.restore()
  const at = solarianWheel(ctx, cx, cy, R, { seed: 'sirius', noWings: true })
  // Dishes on the rim, all pointed the same way, all arguing about it.
  for (const a of [0.5, 1.3, 2.1, 2.9]) {
    const [x, y] = at(a, R * 1.2), d = R * 0.22
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6)
    ctx.fillStyle = metal(ctx, -d, -d, d, d, [210, 214, 222]); ctx.beginPath(); ctx.ellipse(0, 0, d, d * 0.4, 0, Math.PI, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(200,204,212,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -d * 0.6); ctx.stroke()
    ctx.restore()
  }
}
function novaTerraCentral(ctx: Ctx, W: number, H: number) {
  // The economic capital nobody in Sol will name: two modern wheels stacked on one spine, and more traffic than Sol.
  const S = Math.min(W, H)
  limb(ctx, W, H, 'terran', 59)
  trafficLane(ctx, W * 0.3, H * 0.12, W * 0.66, H * 0.36, 11, [74, 144, 217])
  trafficLane(ctx, W * 0.98, H * 0.1, W * 0.84, H * 0.3, 6, [74, 144, 217])
  for (let i = 0; i < 6; i++) ship(ctx, W * (0.34 + i * 0.055), H * (0.15 + i * 0.037), S * 0.02, 0.58, [255, 217, 61])
  solarianWheel(ctx, W * 0.77, H * 0.76, S * 0.27, { seed: 'nt2', windows: 80, noWings: true })
  solarianWheel(ctx, W * 0.77, H * 0.5, S * 0.32, { seed: 'nt1', windows: 100, gold: [226, 196, 120] })
}
function alphaCentauriColonial(ctx: Ctx, W: number, H: number) {
  // The oldest station outside Sol, every part a monument: bronzed hull, the first berth kept lit, the new
  // sections bolted on in brighter metal.
  const S = Math.min(W, H)
  limb(ctx, W, H, 'terran', 71)
  const cx = W * 0.76, cy = H * 0.6, R = S * 0.28
  const at = solarianWheel(ctx, cx, cy, R, { seed: 'alpha', gold: [176, 128, 78], spokes: 4, tube: 0.2, windows: 44 })
  // The first docking berth: a small old arm, ringed by memorial lights.
  const [bx, by] = at(2.4, R * 1.2)
  ctx.fillStyle = metal(ctx, bx - 8, by - 8, bx + 8, by + 8, [150, 116, 80]); ctx.fillRect(bx - R * 0.1, by - R * 0.04, R * 0.2, R * 0.08)
  lights(ctx, Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [bx + Math.cos(a) * R * 0.16, by + Math.sin(a) * R * 0.08] }), [255, 217, 61], 0.6)
  // Newer modules in brighter alloy.
  for (const a of [0.6, 1.5]) { const [x, y] = at(a, R * 1.15); ctx.fillStyle = metal(ctx, x - 8, y - 8, x + 8, y + 8, [200, 204, 212]); ctx.fillRect(x - R * 0.07, y - R * 0.05, R * 0.14, R * 0.1) }
}
function procyonColonial(ctx: Ctx, W: number, H: number) {
  // Temporarily underfunded for longer than most pilots have been alive: half the windows dark, a ring
  // section in scaffolding, and repairs done in salvaged parts that do not match.
  const S = Math.min(W, H)
  limb(ctx, W, H, 'arid', 83)
  const cx = W * 0.76, cy = H * 0.6, R = S * 0.28
  const at = solarianWheel(ctx, cx, cy, R, { seed: 'procyon', gold: [160, 140, 100], dark: 0.55, windows: 50 })
  // A ring section under scaffolding that never comes down.
  ctx.strokeStyle = 'rgba(220,200,160,0.85)'; ctx.lineWidth = 1.5
  for (let i = 0; i < 7; i++) { const [x0, y0] = at(1.9 + i * 0.07, R * 0.85), [x1, y1] = at(1.9 + i * 0.07, R * 1.18); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke() }
  { const [x0, y0] = at(1.9, R * 1.18), [x1, y1] = at(2.32, R * 1.18); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke() }
  // Salvaged patches in other hulls' colours.
  const r = seeded('patch'); for (let i = 0; i < 5; i++) { const [x, y] = at(0.3 + r() * 1.4, R); ctx.fillStyle = rgba([[110, 120, 130], [150, 110, 80], [90, 100, 96]][i % 3], 1); ctx.fillRect(x - R * 0.04, y - R * 0.03, R * 0.08, R * 0.06) }
  // The fuel tender, arriving eventually.
  ship(ctx, W * 0.3, H * 0.2, S * 0.03, 0.5, [255, 140, 60])
}

Object.assign<Record<string, Scene>, Record<string, Scene>>(LORE, { sol_central: solCentral, sirius_observatory_station: siriusObservatory, nova_terra_central: novaTerraCentral,
  alpha_centauri_colonial_station: alphaCentauriColonial, procyon_colonial_station: procyonColonial })

const hexRgb = (hex = '') => /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : [45, 212, 191]
const SCENES: Record<string, Scene> = {
  ...LORE,
  planet: (ctx, W, H, id, p) => drawPlanet(ctx, W, H, p.class ?? '', id),
  sun: (ctx, W, H, id, p) => drawStar(ctx, W, H, p.class ?? '', id),
  asteroid_belt: (ctx, W, H, id) => drawBelt(ctx, W, H, false, id),
  ice_field: (ctx, W, H, id) => drawBelt(ctx, W, H, true, id),
  gas_cloud: (ctx, W, H, id, p) => drawCloud(ctx, W, H, p.type, p.class ?? '', id),
  nebula: (ctx, W, H, id, p) => drawCloud(ctx, W, H, p.type, p.class ?? '', id),
  relic: (ctx, W, H, id, p) => (p.class === 'megastructure' ? megastructure : p.class === 'alien_artifact' ? artifact : derelict)(ctx, W, H, id),
  moon: (ctx, W, H, id) => drawPlanet(ctx, W, H, 'moon', id),
  asteroid: (ctx, W, H, id, p) => asteroid(ctx, W, H, p.class ?? '', id),
  wormhole_entrance: (ctx, W, H, id, p) => wormhole(ctx, W, H, p.type, id),
  wormhole_exit: (ctx, W, H, id, p) => wormhole(ctx, W, H, p.type, id),
  wormhole_collapsed: (ctx, W, H, id, p) => wormhole(ctx, W, H, p.type, id),
  stronghold, frontier: patchwork, mobile: mobileBase, outpost,
  gate_online: (ctx, W, H, id) => jumpGate(ctx, W, H, true, id),
  gate_offline: (ctx, W, H, id) => jumpGate(ctx, W, H, false, id),
  faction: (ctx, W, H, id, p) => factionStation(ctx, W, H, p.station_faction_tag ?? '', hexRgb(p.station_faction_color)),
  solarian: solarianStation, voidborn: voidbornStation, crimson: crimsonStation, nebula_station: nebulaStation, outerrim: outerRimStation,
}

/** The scene drawn behind a battle at this POI. Undefined for a POI type with no scene. */
export function backdropScene(p: Poi): string | undefined {
  if (Object.hasOwn(LORE, p.id)) return p.id
  if (p.type !== 'station') return Object.hasOwn(SCENES, p.type) ? p.type : undefined
  if (p.stronghold) return 'stronghold'
  // The Outer Rim capital, pieced together from salvaged hulls.
  if (p.base_id === 'frontier_station') return 'frontier'
  if (p.gate_to_system) return p.gate_online ? 'gate_online' : 'gate_offline'
  if (p.base_type === 'mobile_base') return 'mobile'
  if (p.base_type === 'outpost') return 'outpost'
  if (p.station_faction_id) return 'faction'
  if (p.station_empire === 'nebula') return 'nebula_station'
  if (['solarian', 'voidborn', 'crimson', 'outerrim'].includes(p.station_empire ?? '')) return p.station_empire
  return 'outpost'
}

// Replay strength: how much of the scene shows through over the starfield.
const FAINT: Record<string, number> = { moon: 0.55, asteroid: 0.55, wormhole_entrance: 0.55, wormhole_exit: 0.55, wormhole_collapsed: 0.55, planet: 0.55, sun: 0.5, asteroid_belt: 0.6, ice_field: 0.6, gas_cloud: 0.5, nebula: 0.5, station: 0.5, relic: 0.55 }

// The last scene drawn. Shading is per pixel, so a resize to the same size or a replay restart reuses it.
let last: { key: string; layer: HTMLCanvasElement } | undefined

/** Draws the POI's scene, faded to replay strength. */
export function drawPoiScene(ctx: Ctx, p: Poi, width: number, height: number) {
  const scene = backdropScene(p)
  // Shading is per pixel, so a large stage draws the scene at up to 960 px wide and scales it up.
  const k = Math.min(1, 960 / width), W = Math.round(width * k), H = Math.round(height * k)
  if (!scene || W < 1 || H < 1) return
  const key = `${scene}|${p.id}|${p.class}|${p.station_faction_tag}|${p.station_faction_color}|${W}x${H}`
  if (last?.key !== key) {
    const layer = document.createElement('canvas')
    layer.width = W; layer.height = H
    SCENES[scene](layer.getContext('2d')!, W, H, p.id, p)
    last = { key, layer }
  }
  ctx.save(); ctx.globalAlpha = scene === p.id ? 0.55 : FAINT[p.type]; ctx.drawImage(last.layer, 0, 0, width, height); ctx.restore()
}
