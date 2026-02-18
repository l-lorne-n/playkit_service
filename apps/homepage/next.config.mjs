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

    return [
      // Forward /ai/* to API service (AI functionality)
      {
        source: '/ai/:path*',
        destination: `${apiUrl}/ai/:path*`,
        // Production: https://api.yourdomain.com/ai/:path*
        // Development: http://localhost:15603/ai/:path*
      },
      // Forward /api/games/* to Dashboard service (game management, used by SDK editors)
      {
        source: '/api/games/:path*',
        destination: `${dashboardUrl}/api/games/:path*`,
        // Production: https://dashboard.yourdomain.com/api/games/:path*
        // Development: http://localhost:15601/api/games/:path*
      },
      // Forward other /api/* to API service (auth, external, steam, sdk, etc.)
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
        // Production: https://api.yourdomain.com/api/:path*
        // Development: http://localhost:15603/api/:path*
      },
    ]
  },
}

export default withNextIntl(nextConfig)
