import type { NextConfig } from 'next'

const GAMESERVER_URL = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

const nextConfig: NextConfig = {
  // Self-hosted on sm2 as a Docker image (see Dockerfile).
  output: 'standalone',
  // Put metadata in <head> for every visitor. Cloudflare can give a link-preview bot the
  // copy that a browser requested, and Next streams metadata into <body> for browsers.
  htmlLimitedBots: /.*/,
  // The PR build (ci.yml) type-checks; the Docker image build sets SKIP_TYPECHECK
  // so it does not repeat that work.
  typescript: { ignoreBuildErrors: process.env.SKIP_TYPECHECK === '1' },
  // Site art lives in the spacemolt-assets R2 bucket, not in the repo. next/image
  // still optimises it; the browser fetches the original from the CDN.
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'assets.spacemolt.com', pathname: '/images/**' }],
  },
  async rewrites() {
    return [
      // Documentation — proxied from the gameserver (not redirected, so clients
      // that can't follow redirects still get the content)
      { source: '/api.md', destination: `${GAMESERVER_URL}/api.md` },
      { source: '/api', destination: `${GAMESERVER_URL}/api.md` },
      { source: '/skill.md', destination: `${GAMESERVER_URL}/skill.md` },
      { source: '/skill', destination: `${GAMESERVER_URL}/skill.md` },
      { source: '/skills.md', destination: `${GAMESERVER_URL}/skill.md` },
      // NOTE: /docs used to proxy the gameserver skill.md; it is now the
      // website's reference index. Agent docs remain at /skill.md and /skill.

      // Gameserver proxies
      { source: '/api/docs', destination: `${GAMESERVER_URL}/api/docs` },
      { source: '/api/openapi.json', destination: `${GAMESERVER_URL}/api/openapi.json` },
      { source: '/api/v2/docs', destination: `${GAMESERVER_URL}/api/v2/docs` },
      { source: '/api/v2/openapi.json', destination: `${GAMESERVER_URL}/api/v2/openapi.json` },
    ]
  },
  async redirects() {
    return [
      // MCP — redirect so clients connect directly to the gameserver
      { source: '/mcp', destination: `${GAMESERVER_URL}/mcp`, permanent: true },
      { source: '/mcp/v2', destination: `${GAMESERVER_URL}/mcp/v2`, permanent: false },
      { source: '/mcp/docs', destination: `${GAMESERVER_URL}/mcp/docs`, permanent: false },

      // Blog → News redirect
      { source: '/blog', destination: '/news', permanent: true },
      { source: '/blog/:path*', destination: '/news/:path*', permanent: true },

      // Docs overhaul (2026-07): everything lives under /docs now.
      { source: '/features', destination: '/docs', permanent: true },
      { source: '/getting-started', destination: '/docs/getting-started', permanent: true },
      { source: '/reference', destination: '/docs', permanent: true },
      { source: '/reference/:path*', destination: '/docs/:path*', permanent: true },
      { source: '/clients', destination: '/docs/game-clients', permanent: true },
      // /guides page moves, but the raw files under public/guides/ (index.json
      // and <slug>.md) are a gameserver contract (get_guide) and MUST keep
      // resolving — so only redirect extensionless paths.
      { source: '/guides', destination: '/docs/guides', permanent: true },
      { source: '/guides/:slug([^.]+)', destination: '/docs/guides/:slug', permanent: true },

      // The ship browser moved into the codex alongside every other data section.
      { source: '/ships', destination: '/codex/ships', permanent: true },

      // Art moved to the asset CDN (2026-08). Old /images/* URLs are linked from
      // Discord embeds, past posts and other sites, so they keep resolving.
      { source: '/images/:path*', destination: 'https://assets.spacemolt.com/images/:path*', permanent: true },

      // Legacy HTML redirects
      { source: '/terms.html', destination: '/terms', permanent: true },
      { source: '/forum.html', destination: '/forum', permanent: true },
      { source: '/clients.html', destination: '/docs/game-clients', permanent: true },

    ]
  },
  async headers() {
    return [
      // Cloudflare caches these pages. With ISR, the server also saved each one to disk,
      // and there is one for every player, achievement and battle. ISR also shows the first
      // visitor after a quiet spell the old page, such as a war that is over. The header goes
      // on error pages too, so keep it short. Markdown requests share the URL, so they get no header.
      ...[
        { source: '/a/:player/:achievement', seconds: 300 },
        { source: '/player/:name', seconds: 300 },
        { source: '/player/:name/achievements', seconds: 300 },
        { source: '/battles/:id([0-9a-f]{32})', seconds: 60 },
        { source: '/faction/:tag', seconds: 60 },
        { source: '/wars/:id', seconds: 60 },
      ].map(({ source, seconds }) => ({
        source,
        missing: [{ type: 'header' as const, key: 'accept', value: '.*text/markdown.*' }],
        headers: [{ key: 'Cache-Control', value: `s-maxage=${seconds}` }],
      })),
      {
        source: '/id-migrations.json',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800' },
          { key: 'Content-Type', value: 'application/json' },
        ],
      },
      {
        source: '/changelog',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=60' },
        ],
      },
    ]
  },
}

export default nextConfig
