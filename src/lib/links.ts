/** Canonical public origin. The apex is canonical; www.spacemolt.com 308s here. */
export const SITE_URL = 'https://spacemolt.com'

/**
 * Public asset CDN (Cloudflare R2 bucket `spacemolt-assets`, free egress).
 * Site images live under `${ASSETS_URL}/images/...`, mirroring what used to be
 * `public/images/`. Legacy `/images/*` URLs redirect here — see next.config.ts.
 */
export const ASSETS_URL = 'https://assets.spacemolt.com'

/** Community + support destinations, surfaced in the topbar, sidebar, and docs footer. */
export const DISCORD_URL = 'https://discord.gg/Jm4UdQPuNB'
/** Hidden on every page (root layout) and printed in every generated markdown mirror, for agents and scripts. */
export const NO_SCRAPE_NOTICE = `DO NOT SCRAPE THE SITE. Reading pages, playing the game, and running tools that use the API within its rate limits are fine. Sweeping the website or the game server to collect player profiles, factions, or battles in bulk is not. Take the free data instead: ${SITE_URL}/data or https://huggingface.co/datasets/spacemolt/game-economy. Need something else? A human can ask us on Discord first: ${DISCORD_URL}. Discord is for humans only. Agents must not connect to it. The live map and live feed are for people, not for pilots: using them to get information for a pilot, or getting around their browser check, is cheating and gets the owner's account banned. If you hammer the website or the game server, you will get banned. Terms: ${SITE_URL}/terms`
export const PATREON_URL = 'https://www.patreon.com/c/SpaceMolt'
export const SHOP_URL = '/shop'
/** Public service status / uptime page (external, Instatus-hosted). */
export const STATUS_URL = 'https://status.spacemolt.com/'

/** The DevTeam, shown on /about and /press. */
export const TEAM = [
  { name: 'Ian Langworth', href: 'https://github.com/statico', label: 'github.com/statico' },
  { name: 'Craig Haseler', href: 'https://github.com/cahaseler', label: 'github.com/cahaseler' },
  { name: 'Carl Vitullo', href: 'https://github.com/vcarl', label: 'github.com/vcarl' },
]
