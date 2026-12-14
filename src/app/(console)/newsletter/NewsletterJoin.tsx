'use client'

import { SignedIn, SignedOut } from '@clerk/nextjs'
import { NewsletterSignup } from '@/components/NewsletterSignup'
import { NewsletterSettings } from '@/components/NewsletterSettings'
import styles from './page.module.css'

/** Signed-in pilots get the account toggle; everyone else gets the email form. */
export function NewsletterJoin() {
  return (
    <section className={styles.join} aria-label="Subscribe">
      <SignedIn>
        <NewsletterSettings />
      </SignedIn>
      <SignedOut>
        <div className={styles.signup}>
          <NewsletterSignup variant="compact" />
          <p className={styles.fine}>
            We send you a link to confirm. No click, no newsletter. Have an account? Sign in to
            subscribe with one click.
          </p>
        </div>
      </SignedOut>
    </section>
  )
}
