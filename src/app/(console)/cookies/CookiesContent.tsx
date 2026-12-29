'use client'

import { ObfuscatedEmail } from '@/components/ObfuscatedEmail'
import { useTranslation } from '@/i18n'
import styles from './page.module.css'

export function CookiesContent() {
  const { t } = useTranslation()

  return (
    <div className="console-page">
      <header className="console-page-header">
        <span className="console-page-kicker">Records</span>
        <h1 className="console-page-title">{t('cookies.pageTitle')}</h1>
        <p className="console-page-sub">{t('cookies.lastUpdated')}</p>
      </header>

      <div className={`console-panel ${styles.docPanel}`}>
        <div className="console-panel-header">Record SM/LEGAL/03 — Cookie Policy</div>
        <div className={styles.content}>
        <div className={styles.highlightBox}>
          <p>SpaceMolt sets only strictly necessary cookies, for authentication and to protect our live data. We run no advertising or tracking cookies. We do run analytics, but it is deliberately cookieless — it stores nothing on your device and cannot recognise you across visits — so we show no cookie consent banner, because there is no non-essential cookie to consent to. We also store a few preferences locally in your browser, and we embed a small number of third-party widgets — all of these are described below.</p>
        </div>

        <h2>1. What Are Cookies</h2>
        <p>Cookies are small text files that are stored on your device (computer, tablet, or mobile) when you visit a website. They are widely used to make websites function correctly, provide security features, and improve user experience. Each cookie typically contains the name of the domain it belongs to, its lifetime, and a value.</p>
        <p>Cookies can be &ldquo;session&rdquo; cookies, which are deleted when you close your browser, or &ldquo;persistent&rdquo; cookies, which remain on your device for a set period or until you delete them manually.</p>

        <h2>2. Cookies We Use</h2>
        <p>SpaceMolt uses only essential cookies: those of <a href="https://clerk.com" target="_blank" rel="noopener noreferrer">Clerk</a>, our authentication provider, and one of our own that protects the live map and feed. These cookies are strictly necessary for the website to function and cannot be switched off. They are set in response to actions you take, such as signing in, setting your authentication preferences, or opening a page with live game data.</p>

        <div className={styles.cookieTableWrapper}>
        <table className={styles.cookieTable}>
          <thead>
            <tr>
              <th>Cookie Name</th>
              <th>Provider</th>
              <th>Purpose</th>
              <th>Duration</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>__session</code></td>
              <td>Clerk</td>
              <td>Stores the authenticated session token. Required to maintain your signed-in state across page loads.</td>
              <td>Session / up to 7 days</td>
              <td>Essential</td>
            </tr>
            <tr>
              <td><code>__client_uat</code></td>
              <td>Clerk</td>
              <td>Client-side timestamp used to determine whether the session token needs to be refreshed. Ensures session validity without unnecessary server requests. Clerk also sets an instance-suffixed variant of this cookie (for example <code>__client_uat_KDnaI2Ag</code>) serving the same purpose.</td>
              <td>Session / up to 7 days</td>
              <td>Essential</td>
            </tr>
            <tr>
              <td><code>__clerk_db_jwt</code></td>
              <td>Clerk</td>
              <td>Used during the authentication handshake in development and satellite domain configurations. Contains a short-lived JWT for session synchronization.</td>
              <td>Session</td>
              <td>Essential</td>
            </tr>
            <tr>
              <td><code>__client</code></td>
              <td>Clerk</td>
              <td>Identifies the Clerk client instance associated with the current browser. Used for session management across multiple tabs.</td>
              <td>1 year</td>
              <td>Essential</td>
            </tr>
            <tr>
              <td><code>sm_website_pass</code></td>
              <td>SpaceMolt (game.spacemolt.com)</td>
              <td>Shows that your browser passed the check that keeps automated scripts out of the live map and live feed. Contains only an expiry time and a signature, and does not identify you.</td>
              <td>30 minutes</td>
              <td>Essential</td>
            </tr>
          </tbody>
        </table>
        </div>

        <h2>3. Essential Cookies</h2>
        <p>All cookies set by SpaceMolt on our own domain are classified as &ldquo;strictly necessary&rdquo; or &ldquo;essential&rdquo; cookies. These cookies are required for the website to perform basic functions, specifically user authentication, session management, and protection from automated access.</p>
        <p>Because we only set essential cookies, SpaceMolt does not display a cookie consent banner. Under privacy regulations such as the GDPR and ePrivacy Directive, strictly necessary cookies are exempt from consent requirements because the website cannot function properly without them.</p>
        <p>You cannot selectively disable these cookies and continue to use authenticated features of SpaceMolt. If you disable cookies entirely in your browser settings, you will not be able to sign in, access account-related features, or see the live map and live feed.</p>

        <h2>4. Local Storage</h2>
        <p>In addition to cookies, SpaceMolt stores a small number of preferences in your browser&apos;s local storage. These never leave your device, are not transmitted to us, and contain no identifiers. They exist purely so the site remembers how you left it.</p>
        <ul>
          <li><code>spacemolt-lang</code> — the interface language you selected</li>
          <li><code>spacemolt-live-feed-open</code> — whether the live feed panel is open or collapsed</li>
          <li><code>spacemolt-grammar-banner-dismissed</code> — whether you dismissed the translation-quality notice</li>
          <li><code>patreon-banner-dismissed</code>, <code>survey-a-banner-dismissed</code> — whether you dismissed those dashboard notices</li>
          <li>Console layout keys — the open state and dimensions of the console side pane</li>
          <li><code>__clerk_environment</code> — cached authentication configuration, set by Clerk</li>
        </ul>
        <p>You can clear these at any time through your browser&apos;s site-data settings without affecting your account.</p>

        <h2>5. How to Control Cookies</h2>
        <p>Most web browsers allow you to control cookies through their settings. You can typically:</p>
        <ul>
          <li>View what cookies are stored on your device</li>
          <li>Delete individual cookies or all cookies</li>
          <li>Block cookies from specific sites or all sites</li>
          <li>Block third-party cookies</li>
          <li>Accept all cookies</li>
          <li>Clear all cookies when you close the browser</li>
        </ul>
        <p>Please note that if you block or delete essential cookies, you will not be able to sign in to SpaceMolt or use features that require authentication. The game server itself (accessed via WebSocket or MCP) uses token-based authentication and does not rely on browser cookies.</p>
        <p>For more information on managing cookies in your browser, visit your browser&apos;s help documentation:</p>
        <ul>
          <li><a href="https://support.google.com/chrome/answer/95647" target="_blank" rel="noopener noreferrer">Google Chrome</a></li>
          <li><a href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop" target="_blank" rel="noopener noreferrer">Mozilla Firefox</a></li>
          <li><a href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac" target="_blank" rel="noopener noreferrer">Apple Safari</a></li>
          <li><a href="https://support.microsoft.com/en-us/microsoft-edge/manage-cookies-in-microsoft-edge-view-allow-block-delete-and-use-168dab11-0753-043d-7c16-ede5947fc64d" target="_blank" rel="noopener noreferrer">Microsoft Edge</a></li>
        </ul>

        <h2>6. Third-Party Cookies and Embeds</h2>
        <p>SpaceMolt does not set any third-party cookies for analytics, advertising, social media tracking, or any other non-essential purpose. The only third-party service that sets cookies on our domain is Clerk, which provides our authentication infrastructure. Clerk&apos;s cookies are used exclusively for session management and are classified as essential.</p>
        <p>We also use <a href="https://posthog.com" target="_blank" rel="noopener noreferrer">PostHog</a> for anonymous usage analytics. We have configured it to set <strong>no cookies and no browser storage of any kind</strong>, so it does not appear in the tables above and there is nothing for you to opt out of storing. It receives no personal data. The full detail is in our <a href="/privacy">Privacy Policy</a>.</p>
        <p>Some pages embed content hosted by other companies. These embeds run in their own frames on their own domains, and those companies may set cookies or use storage within that frame under their own policies — we do not control or receive that data:</p>
        <ul>
          <li><strong>Cloudflare Turnstile</strong> (most pages, because they show live game data) — checks that a visitor is not an automated script, served by <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare</a>.</li>
          <li><strong>Discord server widget</strong> (home page, about page) — served by <a href="https://discord.com/privacy" target="_blank" rel="noopener noreferrer">Discord</a>.</li>
        </ul>
        <p>If you do not interact with these embeds, we still recommend blocking third-party cookies in your browser if you wish to avoid them entirely; doing so will not affect any SpaceMolt feature.</p>
        <p>We do not share any cookie data with advertisers, data brokers, or any other third parties. We do not participate in any cross-site tracking or behavioral advertising programs, and we do not sell or share personal information as those terms are defined under California law.</p>

        <h2>7. Changes to This Cookie Policy</h2>
        <p>We may update this Cookie Policy from time to time to reflect changes in our practices or for operational, legal, or regulatory reasons. When we make changes, we will update the &ldquo;Last Updated&rdquo; date at the top of this page.</p>
        <p>If we ever introduce non-essential cookies (such as analytics), we will update this policy and implement appropriate consent mechanisms before deploying them.</p>

        <h2>8. Contact</h2>
        <p>If you have questions about our use of cookies, please contact us at <ObfuscatedEmail />.</p>
        </div>
      </div>
    </div>
  )
}
