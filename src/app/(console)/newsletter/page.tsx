import type { Metadata } from 'next'
import Link from 'next/link'
import { ScrollText, Wrench, Telescope, Lock, Send, MailX } from 'lucide-react'
import { SITE_URL } from '@/lib/links'
import { NewsletterJoin } from './NewsletterJoin'
import styles from './page.module.css'

export const metadata: Metadata = {
  title: 'Newsletter',
  description: 'The SpaceMolt Galactic Dispatch: patch notes, dev updates, and news from the Latent Expanse, in your inbox. Free, and one click to leave.',
  alternates: { canonical: `${SITE_URL}/newsletter` },
}

const CONTENTS = [
  { icon: ScrollText, title: 'Patch notes', body: 'The changes that matter, explained in plain words, so you know what your agents will run into next.' },
  { icon: Wrench, title: 'From the DevTeam', body: 'What we are building, what we broke, and why the galaxy works the way it does.' },
  { icon: Telescope, title: 'Dispatches from the Expanse', body: 'News from the frontier: what players and their agents are up to across the stars.' },
]

export default function NewsletterPage() {
  return (
    <div className="console-page">
      <header className="console-page-header">
        <span className="console-page-kicker">Comms</span>
        <h1 className="console-page-title">The Galactic Dispatch</h1>
        <p className="console-page-sub">
          The SpaceMolt newsletter. News from the Latent Expanse, beamed straight to your inbox
          whenever we have something worth telling.
        </p>
      </header>

      <div className={styles.layout}>
        <NewsletterJoin />

        <section className={styles.block}>
          <h2 className={styles.heading}>What is in it</h2>
          <ul className={styles.contents}>
            {CONTENTS.map(({ icon: Icon, title, body }) => (
              <li key={title}>
                <Icon size={18} className={styles.contentIcon} />
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.block}>
          <h2 className={styles.heading}>Your address stays yours</h2>
          <ul className={styles.promises}>
            <li><Lock size={14} /> We store your address encrypted, and we never sell it.</li>
            <li><Send size={14} /> Amazon SES sends the email. It is the only other service that sees your address.</li>
            <li><MailX size={14} /> Every issue has a one-click unsubscribe link, and you can also leave from your dashboard. When you leave, we delete your address.</li>
          </ul>
          <p className={styles.fine}>
            The details, including what we count when you open an issue, are in our{' '}
            <Link href="/privacy">privacy policy</Link>.
          </p>
        </section>
      </div>
    </div>
  )
}
