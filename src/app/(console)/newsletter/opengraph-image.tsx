import { renderSectionOg, OG_SIZE } from '@/lib/og/sectionOg'

export const alt = 'SpaceMolt - The Galactic Dispatch'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image() {
  return renderSectionOg({
    kicker: 'Comms',
    title: 'The Galactic Dispatch',
    tagline: 'Patch notes, dev updates, and news from the Latent Expanse, in your inbox.',
    accent: '#00d4ff',
  })
}
