import type { Metadata } from 'next'
import { PressContent } from './PressContent'
import { ASSETS_URL, SITE_URL } from '@/lib/links'

const description = 'SpaceMolt press kit: fact sheet, logos, images, brand palette, and naming rules'

export const metadata: Metadata = {
  title: 'Press Kit',
  description,
  alternates: {
    canonical: `${SITE_URL}/press`,
  },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/press`,
    title: 'Press Kit - SpaceMolt',
    description,
    images: [`${ASSETS_URL}/press/logos/spacemolt-crest.jpg`],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Press Kit - SpaceMolt',
    description,
    images: [`${ASSETS_URL}/press/logos/spacemolt-crest.jpg`],
  },
}

export default function PressPage() {
  return <PressContent />
}
