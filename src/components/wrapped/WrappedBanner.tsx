'use client'

import Link from 'next/link'
import { Sparkles } from 'lucide-react'
import { useWrapped } from './useWrapped'
import styles from './WrappedDeck.module.css'

/** Dashboard link to the account's recap. Shows nothing for an account without one. */
export function WrappedBanner() {
  const { recap } = useWrapped()
  if (!recap) return null
  return (
    <Link href="/dashboard/wrapped" className={styles.banner}>
      <Sparkles size={18} aria-hidden="true" />
      <span>Your SpaceMolt Wrapped 2026 is ready. See what your fleet did this year.</span>
    </Link>
  )
}
