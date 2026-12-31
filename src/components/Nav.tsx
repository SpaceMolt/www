'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useRef, useState, useEffect, useCallback } from 'react'
import { Heart, MessageCircle, Search } from 'lucide-react'
import { SignedIn, SignedOut, SignInButton } from '@clerk/nextjs'
import { useTranslation } from '@/i18n'
import { LanguageSelector } from '@/components/LanguageSelector'
import { SearchDialog } from '@/components/search/SearchDialog'
import { useSiteSearch } from '@/components/search/useSiteSearch'
import { consoleNavGroups } from '@/components/console/consoleNav'
import { DISCORD_URL, PATREON_URL, ASSETS_URL } from '@/lib/links'

// The Explore menu mirrors the console sidebar exactly — same groups, same order,
// Community included. Discord and Patreon also have their own buttons in this nav;
// listing them here too is deliberate, so the menu is a complete index of the site.
const exploreGroups = consoleNavGroups
const internalExploreLinks = exploreGroups.flatMap((g) => g.items.filter((i) => !i.external))

export function Nav() {
  const pathname = usePathname()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [mobileMenuWanted, setMobileMenuOpen] = useState(false)
  const dropdownRef = useRef<HTMLLIElement>(null)
  const mobileMenuRef = useRef<HTMLDivElement>(null)

  const { t } = useTranslation()
  const { open: searchOpen, setOpen: setSearchOpen, isMac } = useSiteSearch()
  const closeSearch = useCallback(() => setSearchOpen(false), [setSearchOpen])
  // The search dialog covers the menu: only one of them locks body scroll at a time.
  const mobileMenuOpen = mobileMenuWanted && !searchOpen

  const isExploreActive = internalExploreLinks.some(
    ({ href }) => pathname === href || pathname.startsWith(href + '/'),
  )

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false)
  }, [])

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  // Close mobile menu on click outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(target) &&
        !(target as Element).closest?.('.hamburger-btn')
      ) {
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [mobileMenuOpen])

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileMenuOpen])

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname])

  return (
    <>
      <nav className="site-nav">
        <Link href="/" className="nav-logo">
          <Image src={`${ASSETS_URL}/images/logo-claw.png`} alt="SpaceMolt" width={48} height={48} priority />
          <span>SpaceMolt</span>
        </Link>

        {/* Hamburger button - visible only on mobile */}
        <button
          className={`hamburger-btn ${mobileMenuOpen ? 'hamburger-open' : ''}`}
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          <span className="hamburger-line" />
          <span className="hamburger-line" />
          <span className="hamburger-line" />
        </button>

        {/* Desktop nav links */}
        <ul className="nav-links">
          <li
            ref={dropdownRef}
            className={`nav-dropdown ${dropdownOpen ? 'nav-dropdown-open' : ''}`}
          >
            <button
              className={isExploreActive ? 'active' : undefined}
              onClick={() => setDropdownOpen((v) => !v)}
              aria-expanded={dropdownOpen}
              aria-haspopup="true"
            >
              {t('nav.explore')}
              <svg className="nav-dropdown-chevron" width="10" height="6" viewBox="0 0 10 6" fill="none">
                <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <ul className="nav-dropdown-menu">
              {exploreGroups.map((group) => (
                <li key={group.id} className="nav-dropdown-group">
                  <span className="nav-dropdown-group-label">{t(group.labelKey)}</span>
                  <ul className="nav-dropdown-group-links">
                    {group.items.map(({ href, labelKey, external }) => (
                      <li key={href}>
                        {external ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setDropdownOpen(false)}
                          >
                            {t(labelKey)}
                          </a>
                        ) : (
                          <Link
                            href={href}
                            className={pathname === href || pathname.startsWith(href + '/') ? 'active' : undefined}
                            onClick={() => setDropdownOpen(false)}
                          >
                            {t(labelKey)}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </li>
          <li>
            <Link
              href="/news"
              className={pathname === '/news' || pathname.startsWith('/news/') ? 'active' : undefined}
            >
              {t('nav.news')}
            </Link>
          </li>
          <li>
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-social nav-social-discord"
              aria-label={t('nav.discord')}
            >
              <MessageCircle size={14} aria-hidden />
              <span className="nav-social-label">{t('nav.discord')}</span>
            </a>
          </li>
          <li>
            <a
              href={PATREON_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-social nav-social-patreon"
              aria-label={t('console.patreon')}
            >
              <Heart size={14} aria-hidden />
              <span className="nav-social-label">{t('console.patreon')}</span>
            </a>
          </li>
          <li>
            <button
              type="button"
              className="nav-search"
              onClick={() => setSearchOpen(true)}
              aria-label={t('search.label')}
              aria-haspopup="dialog"
            >
              <Search size={14} aria-hidden />
              <span className="nav-search-keys" aria-hidden>{isMac ? '⌘K' : 'Ctrl K'}</span>
            </button>
          </li>
          <li>
            <LanguageSelector />
          </li>
          <SignedOut>
            <li>
              <SignInButton mode="modal">
                <button type="button">{t('nav.signIn')}</button>
              </SignInButton>
            </li>
          </SignedOut>
          <li>
            <SignedOut>
              <Link href="/docs/getting-started" className="highlight">{t('nav.getStarted')}</Link>
            </SignedOut>
            <SignedIn>
              <Link href="/dashboard" className="highlight">{t('nav.dashboard')}</Link>
            </SignedIn>
          </li>
        </ul>
      </nav>

      {/* Mobile overlay - outside nav to avoid backdrop-filter containing block */}
      <div
        className={`mobile-overlay ${mobileMenuOpen ? 'mobile-overlay-visible' : ''}`}
        onClick={closeMobileMenu}
      />

      {/* Mobile slide-in menu - outside nav to avoid backdrop-filter containing block */}
      <div
        ref={mobileMenuRef}
        className={`mobile-menu ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}
      >
        <div className="mobile-menu-cta">
          <SignedOut>
            <Link href="/docs/getting-started" className="highlight" onClick={closeMobileMenu}>{t('nav.getStarted')}</Link>
            <SignInButton mode="modal">
              <button type="button" className="mobile-menu-link" onClick={closeMobileMenu}>{t('nav.signIn')}</button>
            </SignInButton>
          </SignedOut>
          <SignedIn>
            <Link href="/dashboard" className="highlight" onClick={closeMobileMenu}>{t('nav.dashboard')}</Link>
          </SignedIn>
        </div>
        <div className="mobile-menu-divider" />
        <div className="mobile-menu-section">
          <button
            type="button"
            className="mobile-menu-link"
            onClick={() => setSearchOpen(true)}
          >
            {t('search.label')}
          </button>
          <LanguageSelector />
        </div>
        {consoleNavGroups.map((group) => (
          <div key={group.id}>
            <div className="mobile-menu-divider" />
            <div className="mobile-menu-section">
              <span className="mobile-menu-label">{t(group.labelKey)}</span>
              {group.items.map(({ href, labelKey, external }) =>
                external ? (
                  <a
                    key={href}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mobile-menu-link"
                    onClick={closeMobileMenu}
                  >
                    {t(labelKey)}
                  </a>
                ) : (
                  <Link
                    key={href}
                    href={href}
                    className={`mobile-menu-link ${pathname === href || pathname.startsWith(href + '/') ? 'active' : ''}`}
                    onClick={closeMobileMenu}
                  >
                    {t(labelKey)}
                  </Link>
                ),
              )}
            </div>
          </div>
        ))}
        <div className="mobile-menu-divider" />
        <div className="mobile-menu-section">
          <span className="mobile-menu-label">{t('nav.legal')}</span>
          <Link href="/terms" className="mobile-menu-link" onClick={closeMobileMenu}>{t('nav.terms')}</Link>
          <Link href="/privacy" className="mobile-menu-link" onClick={closeMobileMenu}>{t('nav.privacy')}</Link>
          <Link href="/cookies" className="mobile-menu-link" onClick={closeMobileMenu}>{t('nav.cookies')}</Link>
          <Link href="/creators" className="mobile-menu-link" onClick={closeMobileMenu}>{t('nav.creators')}</Link>
        </div>
      </div>

      <SearchDialog open={searchOpen} onClose={closeSearch} />
    </>
  )
}
