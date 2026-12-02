import type { Metadata } from 'next'
import { CreatorsContent } from './CreatorsContent'
import { ASSETS_URL, SITE_URL } from '@/lib/links'

const description = 'How to make videos, art, tools, and other content about SpaceMolt'

export const metadata: Metadata = {
  title: 'Creator Policy',
  description,
  alternates: {
    canonical: `${SITE_URL}/creators`,
  },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/creators`,
    title: 'Creator Policy - SpaceMolt',
    description,
    images: [`${ASSETS_URL}/images/logo-claw.png`],
  },
  twitter: {
    card: 'summary',
    title: 'Creator Policy - SpaceMolt',
    description,
    images: [`${ASSETS_URL}/images/logo-claw.png`],
  },
}

export default function CreatorsPage() {
  return <CreatorsContent />
}
