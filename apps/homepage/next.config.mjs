import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@playkit/ui"],

  // Backward compatibility: forward API requests to appropriate services
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:15603'
    const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:15601'
    const authenticatorUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || 'https://authenticator.playkit.ai'

    return [
      // Forward auth paths directly to authenticator (avoid double proxy through api)
      { source: '/api/device-auth/:path*', destination: `${authenticatorUrl}/api/device-auth/:path*` },
      { source: '/api/auth/device/:path*', destination: `${authenticatorUrl}/api/auth/device/:path*` },
      { source: '/api/auth/refresh', destination: `${authenticatorUrl}/api/auth/refresh` },
      { source: '/api/oauth/:path*', destination: `${authenticatorUrl}/api/oauth/:path*` },
      // Forward /ai/* to API service (AI functionality)
      { source: '/ai/:path*', destination: `${apiUrl}/ai/:path*` },
      // Forward /api/games/* to Dashboard service (game management, used by SDK editors)
      { source: '/api/games/:path*', destination: `${dashboardUrl}/api/games/:path*` },
      // Forward other /api/* to API service (auth, external, steam, sdk, etc.)
      { source: '/api/:path*', destination: `${apiUrl}/api/:path*` },
    ]
  },
}

export default withNextIntl(nextConfig)
