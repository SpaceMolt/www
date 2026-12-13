// The page is a client component, so the ISR exports live here.
// Cache each page on its first visit (ISR) instead of rendering on every hit.
export const revalidate = 3600
export async function generateStaticParams() {
  return []
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
