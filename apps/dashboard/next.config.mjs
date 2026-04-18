import { withSentryConfig } from '@sentry/nextjs';
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  transpilePackages: [
    "@playkit/ui",
    "@playkit/auth",
    "@playkit/common",
    "@playkit/console"
  ],
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'registry.npmmirror.com',
        pathname: '/@lobehub/icons-static-svg/**',
      },
      {
        protocol: 'https',
        hostname: 'unpkg.com',
        pathname: '/@lobehub/icons-static-svg/**',
      },
      // Clerk 用户头像 CDN（含默认 initials 头像）
      { protocol: 'https', hostname: 'img.clerk.com' },
      { protocol: 'https', hostname: 'images.clerk.dev' },
    ],
  },
  async redirects() {
    return [
      {
        source: '/dashboard/:path*',
        destination: '/:path*',
        permanent: true,
      },
      {
        source: '/old/dashboard/:path*',
        destination: '/',
        permanent: true,
      },
      {
        source: '/playerPortal/recharge',
        destination: '/recharge',
        permanent: true,
      },
      {
        source: '/playerPortal',
        destination: '/recharge',
        permanent: true,
      },
    ]
  },
  async rewrites() {
    const microbackendUrl = process.env.NEXT_PUBLIC_MICROBACKEND_URL
    return [
      // Proxy microbackend API calls through dashboard's own domain
      // so Clerk's __session cookie (scoped per-subdomain) is sent automatically.
      ...(microbackendUrl ? [{
        source: '/mb-api/:path*',
        destination: `${microbackendUrl}/api/:path*`,
      }] : []),
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
        ],
      },
    ]
  },
}

export default withSentryConfig(withNextIntl(nextConfig), {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "playkit-ai",

  project: "playkit-dashboard",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
