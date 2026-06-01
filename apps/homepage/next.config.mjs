import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@playkit/ui"],

  // The dashboard is a separate app deployed at its own origin. The homepage no
  // longer serves a `/dashboard` route, so capture the legacy path (and any
  // sub-path) and redirect to the dashboard origin. Mirrors the localhost
  // fallback used in the rewrites below and lib/dashboard-url.ts.
  async redirects() {
    const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:15601'

    return [
      { source: '/dashboard', destination: dashboardUrl, permanent: false },
      { source: '/dashboard/:path*', destination: `${dashboardUrl}/:path*`, permanent: false },
    ]
  },

  // Backward compatibility: forward API requests to appropriate services
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:15603'
    const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:15601'
    const authenticatorUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL

    // IMPORTANT: previously device-auth / auth/device / auth/refresh / oauth paths were
    // rewritten directly to `${NEXT_PUBLIC_AUTHENTICATOR_URL}` with a hard-coded
    // `https://authenticator.playkit.ai` fallback. When that host had no Vercel alias,
    // requests 502'd with DNS_HOSTNAME_NOT_FOUND before any lambda ran.
    //
    // Fix: device-auth/auth/auth-refresh are served locally by the api app, so forward
    // them through apiUrl (guaranteed to exist locally). Only /api/oauth/* must go to
    // the authenticator — register it only when the env var is explicitly set so we
    // never silently fall back to a ghost domain.

    const rules = [
      // Forward local-auth paths through the API service (handled by apps/api route handlers).
      { source: '/api/device-auth/:path*', destination: `${apiUrl}/api/device-auth/:path*` },
      { source: '/api/auth/device/:path*', destination: `${apiUrl}/api/auth/device/:path*` },
      { source: '/api/auth/refresh', destination: `${apiUrl}/api/auth/refresh` },
      // Forward /ai/* to API service (AI functionality)
      { source: '/ai/:path*', destination: `${apiUrl}/ai/:path*` },
      // Forward /api/games/* to Dashboard service (game management, used by SDK editors)
      { source: '/api/games/:path*', destination: `${dashboardUrl}/api/games/:path*` },
      // Forward /api/docs/* to Dashboard service (vibe-coding game picker on docs.playkit.ai).
      // Must be same-origin as playkit.ai so Clerk's per-subdomain __session cookie is carried.
      { source: '/api/docs/:path*', destination: `${dashboardUrl}/api/docs/:path*` },
      // User role lives in the Dashboard service (session-based). Same-origin so
      // Clerk's __session cookie is carried; drives the developer/player button order.
      { source: '/api/user/role', destination: `${dashboardUrl}/api/user/role` },
    ]

    if (authenticatorUrl) {
      rules.push({ source: '/api/oauth/:path*', destination: `${authenticatorUrl}/api/oauth/:path*` })
    } else {
      console.warn(
        '[homepage next.config] NEXT_PUBLIC_AUTHENTICATOR_URL is not set — /api/oauth/* will NOT be proxied. ' +
        'Set this env var to the authenticator (account app) origin.'
      )
    }

    // Catch-all for remaining /api/*: forward to API service.
    rules.push({ source: '/api/:path*', destination: `${apiUrl}/api/:path*` })

    return rules
  },
}

export default withNextIntl(nextConfig)
