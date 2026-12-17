import type { MapGate } from './gateLanes'
import type { FactionClaim } from './factionClaims'
import { visibleOnDarkMap } from './stationPresentation'

// Recompute world-space contours only when the chart, online gates or fog changes.
interface Point { x: number; y: number }
interface Star extends Point {
  id?: string
  connections?: string[]
  empire?: string
  empire_color?: string
  police_level?: number
  claims?: FactionClaim[]
}

const STEP = 40 // GU per sample
const REACH = 540 // don't extend an unopposed border indefinitely into empty space
const GATE_REACH = 1235 // GateMaxLengthGU in gameserver/internal/game/jump_gates.go
const PAD = REACH + 6 * STEP
const LANE_RADIUS = 240 // GU on either side of a shared lane
const STAR_CLEARANCE = 110 // GU reserved around unrelated stars before smoothing
const BORDER_INSET = 6 // GU on each side of a boundary between rival claims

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

function hasGate(a: Star, b: Star, gates: readonly MapGate[]) {
  return gates.some(g => g.online && (
    (g.from_system === a.id && g.to_system === b.id) ||
    (g.from_system === b.id && g.to_system === a.id)
  ))
}

function sampleTerritory(members: Star[], others: Star[], factionId?: string, gates: readonly MapGate[] = []) {
  const xs = members.map(s => s.x), ys = members.map(s => s.y)
  // Neighboring claims need samples at identical world coordinates.
  const start = (min: number) => Math.floor((min - PAD) / STEP) * STEP
  const left = start(Math.min(...xs)), top = start(Math.min(...ys))
  const width = Math.ceil((Math.max(...xs) + PAD - left) / STEP) + 1
  const height = Math.ceil((Math.max(...ys) + PAD - top) / STEP) + 1
  const nearby = others.filter(s =>
    s.x >= left - PAD && s.x <= left + width * STEP + PAD &&
    s.y >= top - PAD && s.y <= top + height * STEP + PAD,
  )
  // Bridge only visible members of the same claim. Gates can span a longer gap.
  const lanes = []
  if (factionId) {
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
      const a = members[i], b = members[j]
      if (!a.id || !b.id) continue
      const dx = b.x - a.x, dy = b.y - a.y
      const length2 = dx * dx + dy * dy
      if (!length2 || length2 > GATE_REACH ** 2) continue
      const gate = hasGate(a, b, gates)
      const regular = length2 <= (2 * REACH) ** 2 &&
        (a.connections?.includes(b.id) || b.connections?.includes(a.id))
      if (gate || regular) lanes.push({ a, dx, dy, length2, gate })
    }
  }
  const field = new Float32Array(width * height)
  const bridges = lanes.length ? new Float32Array(field.length).fill(-Infinity) : null
  const clearances = new Float32Array(field.length)
  const alpha = new Uint8ClampedArray(field.length)
  const labelSpace = new Float32Array(field.length)
  // Each system shades only its own faction's part of a continuous region.
  // Even at zero control a claim stays visible until it lapses.
  const opacity = factionId && members.map(s => {
    const control = s.claims?.find(c => c.faction_id === factionId)?.control
    return 255 * (control === undefined ? 0.35 : 0.14 + 0.42 * control / 100)
  })
  for (let i = 0; i < field.length; i++) {
    const x = left + i % width * STEP, y = top + Math.floor(i / width) * STEP
    let closest = Infinity, outside = Infinity, strength = 0, weight = 0
    let canLabel = true
    for (let j = 0; j < members.length; j++) {
      const s = members[j]
      const d = (x - s.x) ** 2 + (y - s.y) ** 2
      if (d < closest) {
        closest = d
        // Keep tags out of the shared area, where two names can collide.
        canLabel = !opacity || s.claims?.length === 1
        if (opacity) alpha[i] = opacity[j]
      }
      if (opacity) continue
      const w = 1 / (d + 10000) ** 2
      strength += w * (s.police_level ?? 30)
      weight += w
    }
    for (const s of nearby) outside = Math.min(outside, (x - s.x) ** 2 + (y - s.y) ** 2)
    const distance = Math.sqrt(closest), clearance = Math.sqrt(outside)
    field[i] = Math.min(REACH - distance, (clearance - distance) / 2)
    clearances[i] = clearance
    if (canLabel) labelSpace[i] = distance
    // Bridge gaps along the lane, leaving room around nonmember stars.
    if (bridges) for (const { a, dx, dy, length2, gate } of lanes) {
      const t = ((x - a.x) * dx + (y - a.y) * dy) / length2
      if (t <= 0 || t >= 1) continue
      const d = Math.sqrt((x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2)
      if (gate) labelSpace[i] = Math.min(labelSpace[i], d)
      bridges[i] = Math.max(bridges[i], Math.min(LANE_RADIUS - d, clearance - STAR_CLEARANCE))
    }
    if (factionId) continue
    // Interpolate each system's police strength, tapering into empty space.
    const level = strength / weight * (1 - Math.max(0, distance - 130) / 1100)
    alpha[i] = 16 + level + (level >= 42.5 ? 15 : 0) + (level >= 67.5 ? 15 : 0) + (level >= 90 ? 15 : 0)
  }

  // Round the merged nearest-system cells.
  const scratch = new Float32Array(field.length)
  const smooth = (src: Float32Array, dst: Float32Array, stride: number) => {
    for (let i = width; i < src.length - width; i++) {
      dst[i] = (src[i - stride] + 2 * src[i] + src[i + stride]) / 4
    }
  }
  for (let i = 0; i < 12; i++) {
    // Add lanes halfway through. Full smoothing erases narrow links and the
    // gaps around nearby stars. Other borders still get all twelve passes.
    if (i === 6 && bridges) {
      for (let j = 0; j < field.length; j++) field[j] = Math.max(field[j], bridges[j])
    }
    smooth(field, scratch, 1)
    smooth(scratch, field, width)
  }
  // Smoothing can close narrow holes around neutral or hidden stars.
  // Use just over a cell diagonal so all four corners stay outside the claim.
  if (factionId) {
    for (let i = 0; i < field.length; i++) field[i] = Math.min(field[i], clearances[i] - 1.5 * STEP)
  }
  return { left, top, width, height, alpha, field, clearances, labelSpace }
}

function traceTerritory(sample: ReturnType<typeof sampleTerritory>, field = sample.field) {
  const { left, top, width, height, alpha, labelSpace } = sample
  let center = { x: left, y: top, space: 0 }
  for (let i = 0; i < field.length; i++) {
    const space = Math.min(labelSpace[i], field[i])
    if (space > center.space) center = { x: left + i % width * STEP, y: top + Math.floor(i / width) * STEP, space }
  }
  return { left, top, width, height, alpha, center, rings: contours(field, width, left, top) }
}

export function territoryField(members: Star[], others: Star[], factionId?: string) {
  return traceTerritory(sampleTerritory(members, others, factionId))
}

// A shared star belongs to every claimant's outline. Split distant holdings
// so two outposts never require a galaxy-sized sampling grid.
export function claimGroups<T extends Star>(
  systems: readonly T[], visible?: (s: T) => boolean, gates: readonly MapGate[] = [],
) {
  const factions = new Map<string, { claim: FactionClaim; remaining: Set<T> }>()
  for (const s of systems) {
    if (!s.claims?.length || (visible && !visible(s))) continue
    for (const claim of s.claims) {
      const id = claim.faction_id
      if (!factions.has(id)) factions.set(id, { claim, remaining: new Set() })
      factions.get(id)!.remaining.add(s)
    }
  }
  const groups: { claim: FactionClaim; members: T[] }[] = []
  const shared = new Map<T, number[]>()
  for (const id of [...factions.keys()].sort()) {
    const { claim, remaining } = factions.get(id)!
    for (const first of remaining) {
      const members = [first]
      remaining.delete(first)
      for (const member of members) {
        if (member.claims!.length > 1) {
          if (!shared.has(member)) shared.set(member, [])
          shared.get(member)!.push(groups.length)
        }
        for (const s of remaining) {
          const distance = Math.hypot(member.x - s.x, member.y - s.y)
          if (distance > REACH * 2 && (distance > GATE_REACH || !hasGate(member, s, gates))) continue
          remaining.delete(s)
          members.push(s)
        }
      }
      groups.push({ claim, members })
    }
  }
  // Clip each intersection once, even when several stars share it.
  const unique = new Map<string, number[]>()
  for (const ids of shared.values()) unique.set(ids.join(','), ids)
  const overlaps = [...unique.values()].sort((a, b) => a.length - b.length)
  return { groups, overlaps }
}

export function territoryFields<T extends Star>(
  systems: readonly T[], visible?: (s: T) => boolean, gates: readonly MapGate[] = [],
) {
  const empires = new Map<string, T[]>()
  for (const s of systems) {
    if (!s.empire || !s.empire_color || (visible && !visible(s))) continue
    if (!empires.has(s.empire)) empires.set(s.empire, [])
    empires.get(s.empire)!.push(s)
  }
  const factions = claimGroups(systems, visible, gates)
  const groups = [
    ...Array.from(empires.values(), members => ({ members, claim: undefined })),
    ...factions.groups,
  ]
  const samples = groups.map(({ members, claim }) =>
    sampleTerritory(members, systems.filter(s => !members.includes(s)), claim?.faction_id, gates))
  // Compare the original fields so a third owner sees the same boundary
  // regardless of which pair we visit first. Only visit intersecting grids.
  const clipped = samples.map(s => s.field.slice())
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    const a = samples[i], b = samples[j]
    const dx = (a.left - b.left) / STEP, dy = (a.top - b.top) / STEP
    const x0 = Math.max(0, -dx), x1 = Math.min(a.width, b.width - dx)
    const y0 = Math.max(0, -dy), y1 = Math.min(a.height, b.height - dy)
    if (x0 >= x1 || y0 >= y1) continue
    const shared = groups[i].members.filter(s => groups[j].members.includes(s))
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const p = y * a.width + x, q = (y + dy) * b.width + x + dx
      // Leave wider gaps untouched. Split closer edges at equal influence.
      if (a.field[p] + b.field[q] <= -2 * BORDER_INSET) continue
      const boundary = (a.field[p] - b.field[q]) / 2
      // Keep both fills only where a shared star beats every nonshared star.
      let joint = -Infinity
      for (const s of shared) {
        const distance = Math.hypot(a.left + x * STEP - s.x, a.top + y * STEP - s.y)
        const outside = Math.min(a.clearances[p], b.clearances[q])
        joint = Math.max(joint, (outside - distance) / 2)
      }
      clipped[i][p] = Math.min(clipped[i][p], Math.max(joint, boundary - BORDER_INSET))
      clipped[j][q] = Math.min(clipped[j][q], Math.max(joint, -boundary - BORDER_INSET))
    }
  }
  return {
    groups: groups.map((group, i) => ({ ...group, field: traceTerritory(samples[i], clipped[i]) })),
    overlaps: factions.overlaps.map(ids => ids.map(i => i + empires.size)),
  }
}

function buildRegion(members: Star[], field: ReturnType<typeof territoryField>, claim?: FactionClaim) {
  const { left, top, width, height, alpha, rings, center } = field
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

  const color = claim ? visibleOnDarkMap(claim.faction_color) : members[0].empire_color!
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
  const empire = members[0].empire
  const label = claim ? claim.faction_tag || claim.faction_name :
    empire === 'outerrim' ? 'OUTER RIM' : empire!.toUpperCase()
  return { path, image, claim, left, top, width, height, color, anchor, label, side, center }
}

type Region = ReturnType<typeof buildRegion>

function shade(ctx: CanvasRenderingContext2D, { image, left, top, width, height }: Region) {
  ctx.drawImage(image, left - STEP / 2, top - STEP / 2, width * STEP, height * STEP)
}

export function createTerritoryLayer() {
  let previous: readonly Star[] | undefined
  let previousMask = ''
  let regions: Region[] = []
  let overlaps: { areas: Region[]; period: number; width: number; key: string }[] = []
  const stripes = new Map<string, Path2D>()
  let extent = 0
  return function draw<T extends Star>(
    ctx: CanvasRenderingContext2D,
    systems: readonly T[],
    project: (x: number, y: number) => Point,
    zoom: number,
    gates?: readonly MapGate[],
    visible?: (s: T) => boolean,
  ) {
    let mask = ''
    if (gates) for (const g of gates) if (g.online) mask += `${g.from_system}:${g.to_system};`
    if (visible) for (const s of systems) if (s.empire || s.claims?.length) mask += visible(s) ? '1' : '0'
    if (systems !== previous || mask !== previousMask) {
      const territories = territoryFields(systems, visible, gates)
      regions = territories.groups.map(({ members, field, claim }) => buildRegion(members, field, claim))
      overlaps = territories.overlaps.map(ids => {
        const areas = ids.map(i => regions[i])
        const period = areas.length * 8
        // Leave a gap between equal colors, keeping all stripes equally wide.
        const width = new Set(areas.map(a => a.color)).size < areas.length ? 6 : 8
        return { areas, period, width, key: `${period}:${width}` }
      })
      previous = systems
      previousMask = mask
    }

    const origin = project(0, 0)
    const w = ctx.canvas.clientWidth, h = ctx.canvas.clientHeight
    const onScreen = ({ left, top, width, height }: Region) => {
      const corner = project(left, top)
      return corner.x <= w && corner.y <= h &&
        corner.x + width * STEP * zoom >= 0 && corner.y + height * STEP * zoom >= 0
    }
    const shown = regions.filter(onScreen)
    ctx.save()
    ctx.translate(origin.x, origin.y)
    ctx.scale(zoom, zoom)
    for (const area of shown) {
      ctx.save()
      ctx.clip(area.path, 'evenodd')
      shade(ctx, area)
      ctx.restore()
    }
    // Diagonal stripes span screen x + y. Cache one repeated clip per stripe
    // layout, then shift it by one stripe for each successive claimant.
    if (w + h > extent) {
      extent = w + h
      stripes.clear()
    }
    for (const { areas, period, width, key } of overlaps) {
      if (!areas.every(onScreen)) continue
      let bands = stripes.get(key)
      if (!bands) {
        bands = new Path2D()
        for (let x = -period; x < extent + period; x += period) bands.rect(x, 0, width, extent)
        stripes.set(key, bands)
      }
      ctx.save()
      for (const area of areas) ctx.clip(area.path, 'evenodd')
      const world = ctx.getTransform()
      ctx.scale(1 / zoom, 1 / zoom)
      // Hide the underlying fills so no rival's score tints this stripe.
      ctx.fillStyle = '#050810'
      ctx.fillRect(-origin.x, -origin.y, w, h)
      for (let i = 0; i < areas.length; i++) {
        ctx.save()
        const shift = (origin.x + origin.y + i * 8) % period
        ctx.transform(1, 0, -1, 1, shift - origin.x, -origin.y)
        ctx.clip(bands)
        ctx.setTransform(world)
        shade(ctx, areas[i])
        ctx.restore()
      }
      ctx.restore()
    }
    // Keep neighboring dashes distinct even when two factions use the same color.
    ctx.lineWidth = 3 / zoom
    ctx.strokeStyle = '#050810'
    for (const { path, claim } of shown) if (claim) ctx.stroke(path)
    for (const { path, claim, color } of shown) {
      ctx.lineWidth = (claim ? 1.25 : 1.6) / zoom
      if (claim) ctx.setLineDash([5 / zoom, 3 / zoom])
      ctx.strokeStyle = color
      ctx.stroke(path)
    }
    ctx.restore()
    for (const { claim, color, label, anchor, side, center } of shown) {
      if (!anchor || zoom < 0.02) continue
      ctx.save()
      ctx.font = 'bold 12px "Orbitron", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.strokeStyle = ctx.fillStyle = color
      const half = ctx.measureText(label).width / 2 + 6
      let position: Point | undefined
      if (center.space * zoom > half + (claim ? 16 : 22)) {
        const { x, y } = project(center.x, center.y)
        // Leave the row below each star free for its name.
        for (const dy of [0, -16, 16]) {
          if (claim && systems.some(s => Math.abs(origin.y + s.y * zoom + 22 - y - dy) < 18 &&
            Math.abs(origin.x + s.x * zoom - x) < half + 45)) continue
          position = { x, y: y + dy }
          break
        }
      } else if (!claim) {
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
