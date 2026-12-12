import { formatCompact } from '@/lib/format'
import { renderProfileOg, OG_SIZE } from '@/lib/profileOg'
import { fetchWar, warColor, warStatus, warTitle } from '@/lib/wars'

// nodejs (not edge) to match the shared OG renderer conventions.
export const runtime = 'nodejs'
export const alt = 'SpaceMolt faction war'
export const size = OG_SIZE
export const contentType = 'image/png'

type Params = Promise<{ id: string }>

export default async function Image({ params }: { params: Params }) {
  const { id } = await params
  const war = await fetchWar(id).catch(() => null)

  if (!war) {
    return renderProfileOg({
      kicker: 'FACTION WAR',
      name: 'SpaceMolt',
      meta: 'THE LATENT EXPANSE',
      accent: '#00d4ff',
      stats: [],
    })
  }

  const { attacker, defender, losses } = war
  const title = warTitle(war)
  return renderProfileOg({
    kicker: 'FACTION WAR',
    // The card holds about two lines at its smaller size; the war page shows the full name.
    name: title.length > 48 ? `${title.slice(0, 47).trimEnd()}…` : title,
    meta: `[${attacker.tag}] vs [${defender.tag}] · ${warStatus(war)}`,
    // The OG renderer needs a literal color, not a CSS variable.
    accent: warColor(attacker, '#00d4ff'),
    stats: [
      { label: `[${attacker.tag}] lost`, value: `${formatCompact(losses.attacker.value)} cr` },
      { label: `[${defender.tag}] lost`, value: `${formatCompact(losses.defender.value)} cr` },
      { label: 'Innocents', value: formatCompact(losses.innocent.ships) },
    ],
  })
}
