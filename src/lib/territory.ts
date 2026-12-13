// World-space contours. Compute them once per chart or fog change, never per frame.
interface Point { x: number; y: number }
interface Star extends Point {
  empire?: string
  empire_color?: string
  police_level?: number
}

const STEP = 40 // GU per sample
const REACH = 540 // don't extend an unopposed border indefinitely into empty space
const PAD = REACH + 6 * STEP

// Join the zero crossings of adjacent grid cells into closed, independent rings.
// Even-odd fill keeps enclosed neutral systems clear.
function contours(field: Float32Array, width: number, left: number, top: number) {
  const points = new Map<number, Point>()
  const neighbors = new Map<number, number[]>()
  for (let i = width + 1; i < field.length; i++) {
    if (i % width === 0) continue
    const cuts: number[] = []
    const corners = [i - width - 1, i - width, i, i - 1]
    for (let j = 0; j < 4; j++) {
      const a = corners[j], b = corners[(j + 1) % 4]
      if ((field[a] > 0) === (field[b] > 0)) continue
      const first = Math.min(a, b)
      const vertical = Math.abs(a - b) === width
      const edge = first * 2 + Number(vertical)
      const t = field[first] / (field[first] - field[Math.max(a, b)])
      points.set(edge, {
        x: left + (first % width + (vertical ? 0 : t)) * STEP,
        y: top + (Math.floor(first / width) + (vertical ? t : 0)) * STEP,
      })
      cuts.push(edge)
    }
    for (let j = 0; j < cuts.length; j += 2) {
      const a = cuts[j], b = cuts[j + 1]
      neighbors.set(a, [...neighbors.get(a) ?? [], b])
      neighbors.set(b, [...neighbors.get(b) ?? [], a])
    }
  }

  const rings: Point[][] = []
  for (const edge of neighbors.keys()) {
    const ring: Point[] = []
    let next: number | undefined = edge
    while (next !== undefined) {
      ring.push(points.get(next)!)
      const links: number[] = neighbors.get(next)!
      neighbors.delete(next)
      next = links.find(n => neighbors.has(n))
    }
    rings.push(ring)
  }
  return rings
}

export function territoryField(members: Star[], others: Star[]) {
  const xs = members.map(s => s.x), ys = members.map(s => s.y)
  const left = Math.min(...xs) - PAD, top = Math.min(...ys) - PAD
  const width = Math.ceil((Math.max(...xs) + PAD - left) / STEP) + 1
  const height = Math.ceil((Math.max(...ys) + PAD - top) / STEP) + 1
  const nearby = others.filter(s =>
    s.x >= left - PAD && s.x <= left + width * STEP + PAD &&
    s.y >= top - PAD && s.y <= top + height * STEP + PAD,
  )
  const field = new Float32Array(width * height)
  const alpha = new Uint8ClampedArray(field.length)
  let center = { x: left, y: top, space: 0 }
  for (let i = 0; i < field.length; i++) {
    const x = left + i % width * STEP, y = top + Math.floor(i / width) * STEP
    let closest = Infinity, outside = Infinity, strength = 0, weight = 0
    for (const s of members) {
      const d = (x - s.x) ** 2 + (y - s.y) ** 2
      closest = Math.min(closest, d)
      const w = 1 / (d + 10000) ** 2
      strength += w * (s.police_level ?? 30)
      weight += w
    }
    for (const s of nearby) outside = Math.min(outside, (x - s.x) ** 2 + (y - s.y) ** 2)
    const distance = Math.sqrt(closest)
    field[i] = Math.min(REACH - distance, (Math.sqrt(outside) - distance) / 2)
    const space = Math.min(distance, field[i])
    if (space > center.space) center = { x, y, space }
    // Interpolate each system's police strength, tapering into empty space.
    const level = strength / weight * (1 - Math.max(0, distance - 130) / 1100)
    alpha[i] = 16 + level + (level >= 42.5 ? 15 : 0) + (level >= 67.5 ? 15 : 0) + (level >= 90 ? 15 : 0)
  }

  // Round the merged nearest-system cells without moving a border over a star.
  const scratch = new Float32Array(field.length)
  const smooth = (src: Float32Array, dst: Float32Array, stride: number) => {
    for (let i = width; i < src.length - width; i++) {
      dst[i] = (src[i - stride] + 2 * src[i] + src[i + stride]) / 4
    }
  }
  for (let i = 0; i < 12; i++) {
    smooth(field, scratch, 1)
    smooth(scratch, field, width)
  }
  return { left, top, width, height, alpha, center, rings: contours(field, width, left, top) }
}

function buildRegion(empire: string, members: Star[], others: Star[]) {
  const color = members[0].empire_color!
  const { left, top, width, height, alpha, rings, center } = territoryField(members, others)
  const path = new Path2D()
  for (const ring of rings) {
    const last = ring[ring.length - 1]
    path.moveTo((last.x + ring[0].x) / 2, (last.y + ring[0].y) / 2)
    ring.forEach(({ x, y }, i) => {
      const next = ring[(i + 1) % ring.length]
      path.quadraticCurveTo(x, y, (x + next.x) / 2, (y + next.y) / 2)
    })
    path.closePath()
  }

  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  const ctx = image.getContext('2d')!
  const mask = ctx.createImageData(width, height)
  alpha.forEach((v, i) => { mask.data[i * 4 + 3] = v })
  ctx.putImageData(mask, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, width, height)
  const middle = left + width * STEP / 2
  const side = middle > 0 ? 1 : -1
  const anchor = rings.flat().reduce<Point | undefined>((best, p) =>
    !best || p.x * side > best.x * side ? p : best, undefined)
  const label = empire === 'outerrim' ? 'OUTER RIM' : empire.toUpperCase()
  return { path, image, left, top, color, anchor, label, side, center }
}

export function createTerritoryLayer() {
  let previous: readonly Star[] | undefined
  let visibility = ''
  let regions: ReturnType<typeof buildRegion>[] = []
  return function draw<T extends Star>(
    ctx: CanvasRenderingContext2D,
    systems: readonly T[],
    project: (x: number, y: number) => Point,
    zoom: number,
    visible?: (s: T) => boolean,
  ) {
    let mask = ''
    if (visible) for (const s of systems) if (s.empire) mask += visible(s) ? '1' : '0'
    if (systems !== previous || mask !== visibility) {
      const groups = new Map<string, T[]>()
      for (const s of systems) {
        if (!s.empire || !s.empire_color || (visible && !visible(s))) continue
        if (!groups.has(s.empire)) groups.set(s.empire, [])
        groups.get(s.empire)!.push(s)
      }
      regions = Array.from(groups, ([empire, stars]) =>
        buildRegion(empire, stars, systems.filter(s => s.empire !== empire || (visible && !visible(s)))),
      )
      previous = systems
      visibility = mask
    }

    const origin = project(0, 0)
    const w = ctx.canvas.clientWidth, h = ctx.canvas.clientHeight
    for (const { path, image, left, top, color, label, anchor, side, center } of regions) {
      const corner = project(left, top)
      if (corner.x > w || corner.y > h ||
          corner.x + image.width * STEP * zoom < 0 || corner.y + image.height * STEP * zoom < 0) continue
      ctx.save()
      ctx.translate(origin.x, origin.y)
      ctx.scale(zoom, zoom)
      ctx.save()
      ctx.clip(path, 'evenodd')
      ctx.drawImage(image, left - STEP / 2, top - STEP / 2, image.width * STEP, image.height * STEP)
      ctx.restore()
      ctx.lineWidth = 1.6 / zoom
      ctx.strokeStyle = color
      ctx.stroke(path)
      ctx.restore()

      if (!anchor || zoom < 0.02) continue
      ctx.save()
      ctx.font = 'bold 12px "Orbitron", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.strokeStyle = ctx.fillStyle = color
      const half = ctx.measureText(label).width / 2 + 6
      let position: Point | undefined
      if (center.space * zoom > half + 22) {
        position = project(center.x, center.y)
      } else {
        // Route the leader out to a free strip between neighboring stars.
        const { x, y } = project(anchor.x, anchor.y)
        const clearance = zoom < 0.1 ? 11 : 16
        for (const dy of [-18, 18, -36, 36, -54, 54, -72, 72]) {
          for (const distance of [50, 85, 125, 165]) {
            if (distance < Math.abs(dy)) continue
            const tx = x + (distance + half) * side, ty = y + dy
            if (tx < half || tx > w - half || ty < 10 || ty > h - 10) continue
            if (systems.some(s => Math.abs(origin.y + s.y * zoom - ty) < clearance &&
              Math.abs(origin.x + s.x * zoom - tx) < half + 8)) continue
            position = { x: tx, y: ty }
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x + Math.abs(dy) * side, ty)
            ctx.lineTo(tx - half * side, ty)
            ctx.stroke()
            break
          }
          if (position) break
        }
      }
      if (position) {
        ctx.strokeStyle = '#050810'
        ctx.lineWidth = 4
        ctx.strokeText(label, position.x, position.y)
        ctx.fillText(label, position.x, position.y)
      }
      ctx.restore()
    }
  }
}
