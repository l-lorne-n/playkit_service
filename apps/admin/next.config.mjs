import { withSentryConfig } from '@sentry/nextjs';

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
    remotePatterns: [
      // Clerk 用户头像 CDN（含默认 initials 头像）
      { protocol: "https", hostname: "img.clerk.com" },
      // Clerk 开发环境头像
      { protocol: "https", hostname: "images.clerk.dev" },
    ],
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

export default withSentryConfig(nextConfig, {
  org: "playkit-ai",
  project: "playkit-admin",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  hideSourceMaps: true,
  disableLogger: true,
});
