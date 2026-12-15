import { notFound } from 'next/navigation'

export const revalidate = 0

export default function MissingTreaty() {
  notFound()
}
