import Link from 'next/link'
import styles from '../../../(site)/player/[name]/not-found.module.css'

// Themed 404 for /treaties/[id]: unknown and private treaties land here.
export default function TreatyNotFound() {
  return (
    <main className={styles.page}>
      <p className={styles.kicker}>Treaty Archive</p>
      <h1 className={styles.title}>No public treaty on record</h1>
      <p className={styles.body}>
        This treaty does not exist, or its signatories keep its terms private.
      </p>
      <div className={styles.actions}>
        <Link href="/treaties" className={styles.link}>
          Browse public treaties →
        </Link>
        <Link href="/" className={styles.link}>
          Return home →
        </Link>
      </div>
    </main>
  )
}
