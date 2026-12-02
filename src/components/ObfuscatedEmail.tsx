'use client'

import { useEffect, useState } from 'react'

// ponytail: stops scrapers that read the static HTML only; a scraper that runs JS still sees the address.
export function ObfuscatedEmail({ user = 'devteam', domain = 'spacemolt.com' }: { user?: string; domain?: string }) {
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => setEmail(`${user}@${domain}`), [user, domain])
  if (!email) return <span>{user} [at] {domain.replace('.', ' [dot] ')}</span>
  return <a href={`mailto:${email}`}>{email}</a>
}
