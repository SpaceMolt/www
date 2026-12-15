interface Point { x: number; y: number }
interface SystemLabel {
  name: string
  is_home?: boolean
  empire?: string
  empire_color?: string
}

export interface LabelBox extends Point { halfWidth: number }

// Older map and location responses call systems outside empire patrols "Lawless".
export function empirePoliceLabel(level?: number, status?: string) {
  if (level === 0 || status?.startsWith('Lawless')) return 'No empire patrols'
  return status || (level == null ? '' : `Empire police ${level}`)
}

// Measure after updating the text. Flip each axis independently at the map edge.
export function showMapTooltip(tooltip: HTMLDivElement, x: number, y: number, visibleClass: string) {
  const map = tooltip.parentElement!
  const { offsetWidth: width, offsetHeight: height } = tooltip
  const left = x + 15 + width > map.clientWidth ? x - width - 15 : x + 15
  const top = y + 15 + height > map.clientHeight ? y - height - 15 : y + 15
  tooltip.style.left = Math.max(0, left) + 'px'
  tooltip.style.top = Math.max(0, top) + 'px'
  tooltip.classList.add(visibleClass)
}

// Reserve the full name and police badge together. Try all four sides before
// dropping a crowded label. Hover still shows the system and police level.
export function drawSystemLabel(
  ctx: CanvasRenderingContext2D,
  system: SystemLabel,
  pos: Point,
  busy: LabelBox[],
  level?: number,
) {
  const { clientWidth: width, clientHeight: height } = ctx.canvas
  if (pos.x < 0 || pos.x > width || pos.y < 0 || pos.y > height) return
  const badge = level ? 31 : 0
  ctx.font = '600 13px "Space Grotesk", sans-serif'
  const halfWidth = (ctx.measureText(system.name).width + badge) / 2
  const gap = system.is_home ? 32 : 22
  const side = gap + halfWidth - 7
  for (const [dx, dy] of [[0, gap], [0, -gap], [side, 0], [-side, 0]]) {
    const x = pos.x + dx, y = pos.y + dy
    if (x - halfWidth < 0 || x + halfWidth > width || y < 9 || y > height - 9) continue
    if (busy.some(b => Math.abs(b.y - y) < 19 && Math.abs(b.x - x) < b.halfWidth + halfWidth + 4)) continue
    busy.push({ x, y, halfWidth })
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 3
    ctx.strokeStyle = '#050810'
    ctx.strokeText(system.name, x - badge / 2, y)
    ctx.fillStyle = system.empire ? '#e8f4f8' : '#a8c5d6'
    ctx.fillText(system.name, x - badge / 2, y)
    if (badge) {
      ctx.fillStyle = '#050810'
      ctx.fillRect(x + halfWidth - 26, y - 8, 26, 16)
      ctx.fillStyle = system.empire_color || '#e8f4f8'
      ctx.font = '600 11px "JetBrains Mono", monospace'
      ctx.fillText(String(level), x + halfWidth - 13, y)
    }
    ctx.restore()
    return
  }
}
