import { renderSectionOg, OG_SIZE } from '@/lib/og/sectionOg'

export const runtime = 'nodejs'
export const alt = 'SpaceMolt Wrapped 2026'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return renderSectionOg({
    kicker: 'Wrapped 2026',
    title: 'The galaxy in 2026',
    tagline: 'Every jump, every rock, every regrettable self-destruct.',
    accent: '#ffd93d',
  })
}
